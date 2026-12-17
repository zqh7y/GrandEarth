  const globe = new T3.Group();       // everything the player spins
  scene.add(globe);
  scene.add(sun.target);
  const playerCar = makeCar(mat.player, 'rotary'), aiCar = makeCar(mat.rival, 'saloon');   // yours the rotary coupe (till the dice give you a car), the AI's the saloon
  const rivalCars = [aiCar, makeCar(mat.rival, 'saloon'), makeCar(mat.rival, 'saloon')];
  // Your car as the dice have made it (the rarest car rolled): its colour, how rough and how metal its paint is, the
  // light it gives off (`glow` of its colour); with none rolled, the paint you chose. With no light round it to mirror,
  // a metal paint keeps some colour of its own.
  const STOCK = { rough: 0.4, metal: 0 };
  let paintHex = paint.hex, look = null;
  function dressPlayer() {
    const f = look || STOCK, m = mat.player;
    m.roughness = f.rough; m.metalness = f.metal;
    m.color.copy(col(f.hex || paintHex));
    m.emissive.copy(m.color).multiplyScalar(f.glow || 0);
  }
  const head = new T3.Mesh(geo.head, new T3.MeshBasicMaterial({ color: col(SCENE.builder) }));
  head.scale.setScalar(R);                     // the AI's builder, sized for the whole planet in view
  head.visible = rivalCars[1].visible = rivalCars[2].visible = false;
  globe.add(playerCar, rivalCars[0], rivalCars[1], rivalCars[2], head, fx.pts);

  let world = null, movers = [], floaters = [], flock = [], cur = null, road = null, gate = null, sets = [], cells = [], ground = null;
  const dents = [];                           // the holes disasters left in the land (shapeGround adds them in)
  let scenery = null, props = [], rockers = [];   // the plants, remade along with the far side; the planes' propellers, and the little planes themselves
  const worldGeos = new Set();
  const mine = (g) => { worldGeos.add(g); return g; };
  const drop = (g) => { g.dispose(); worldGeos.delete(g); };
  const qStart = new T3.Quaternion(), poleLocal = new T3.Vector3(0, 1, 0);
  const wrap = (i) => ((i % M) + M) % M;
  const ONE = new T3.Vector3(1, 1, 1), tm = new T3.Matrix4(), ts = new T3.Vector3(), tq = new T3.Quaternion();

  // A strip of road surface between sample indices, hugging the sphere and climbing over the bridges.
  // While the sea comes in or goes (OCEAN), how far each sample of the road rises from where it was: the road is laid
  // where it will be and held down by this until the front passes it.
  let roadRise = null;
  const risen = (g, rise) => { if (roadRise) g.setAttribute('aRise', new T3.Float32BufferAttribute(rise, 1)); return g; };
  function strips(data, hw, lift, ranges) {
    const pos = [], nor = [], idx = [], rise = [];
    for (const [from, to] of ranges) {
      const base = pos.length / 3;
      for (let j = 0; j <= to - from; j++) {
        const i = wrap(from + j), p = data.P[i], b = data.B[i];
        const l = norm(add(p, scale(b, hw))), r = norm(sub(p, scale(b, hw))), rr = R + lift + data.E[i];
        pos.push(l[0] * rr, l[1] * rr, l[2] * rr, r[0] * rr, r[1] * rr, r[2] * rr);
        nor.push(l[0], l[1], l[2], r[0], r[1], r[2]);
        if (roadRise) rise.push(roadRise[i], roadRise[i]);
        if (j < to - from) { const a = base + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    return risen(finish(pos, nor, idx), rise);
  }
  function finish(pos, nor, idx) {
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return mine(g);
  }
  function checker(data) {
    const pos = [], nor = [], idx = [], p0 = data.P[0], b0 = data.B[0], t0 = data.T[0];
    const cols = 6, rows = 2, cell = HW * 2 / cols, rr = R + 0.0075;
    const at = (lat, along) => norm(add(add(p0, scale(b0, lat)), scale(t0, along)));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if ((r + c) % 2) continue;
      const lat0 = -HW + c * cell, lat1 = lat0 + cell, s0 = (r - 1) * cell, s1 = s0 + cell, base = pos.length / 3;
      [at(lat1, s0), at(lat0, s0), at(lat1, s1), at(lat0, s1)].forEach((q) => { pos.push(q[0] * rr, q[1] * rr, q[2] * rr); nor.push(q[0], q[1], q[2]); });
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    return finish(pos, nor, idx);
  }
  // A ribbon swept along the road: at each sample from a, for n steps, the points of `shape`, each [sideways, height].
  // Points listed from the driver's right to the left face up and out; listed the other way they face in.
  function sweep(st, a, n, shape, hard) {
    const pos = [], idx = [];
    for (let j = 0; j <= n; j++) {
      const i = wrap(a + j), p = st.P[i], b = st.B[i], pts = shape(j, i), k = pts.length;
      for (const [x, y] of pts) { const q = norm(add(p, scale(b, x))), rr = R + y; pos.push(q[0] * rr, q[1] * rr, q[2] * rr); }
      if (j < n) for (let s = 0; s < k - 1; s++) { const v0 = j * k + s; idx.push(v0, v0 + k, v0 + 1, v0 + 1, v0 + k, v0 + k + 1); }
    }
    let g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    if (hard) g = g.toNonIndexed();
    g.computeVertexNormals();
    return mine(g);
  }

  // A ball of triangles that share their corners, so the land shades smoothly: 40,962 corners, 81,920 triangles.
  const BALL = (() => {
    const t = (1 + Math.sqrt(5)) / 2;
    const verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
    let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let level = 0; level < 6; level++) {
      const mid = new Map(), next = [];
      const half = (a, b) => {
        const key = a < b ? a * 65536 + b : b * 65536 + a;
        let i = mid.get(key);
        if (i === undefined) { i = verts.length; verts.push(norm(add(verts[a], verts[b]))); mid.set(key, i); }
        return i;
      };
      for (const [a, b, c] of faces) {
        const ab = half(a, b), bc = half(b, c), ca = half(c, a);
        next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      faces = next;
    }
    return { verts, index: new Uint16Array(faces.flat()) };
  })();
  function ballNormals(pos, out) {             // smooth shading for the ball, worked out from its corners
    out.fill(0);
    const ix = BALL.index;
    for (let f = 0; f < ix.length; f += 3) {
      const a = ix[f] * 3, b = ix[f + 1] * 3, c = ix[f + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      out[a] += nx; out[a + 1] += ny; out[a + 2] += nz;
      out[b] += nx; out[b + 1] += ny; out[b + 2] += nz;
      out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
    }
    for (let i = 0; i < out.length; i += 3) {
      const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
      out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
    }
  }

  // The ground and the sea over it, from the same corners, so the shoreline and its foam agree.
  // Colours are worked out per pixel from the fields stored at each corner.
  function shapeGround(st, from, to, only, aside) {    // heights and fields for some of the corners, from a state of the planet
    const { land } = ground, field = (aside && aside.field) || ground.field, area = (aside && aside.area) || ground.area;   // `aside`: arrays to
    const sea = (aside && aside.sea) || ground.sea, depth = (aside && aside.depth) || ground.depth;                          // keep some in till later
    for (let i = from; i < to; i++) {
      if (only && !only[i]) continue;
      const p = BALL.verts[i], t = cur.terrainOf(st, p), j = i * 3, h = t.h + (dents.length && !t.water ? dentAt(p) : 0), rr = R + h;   // with the holes disasters left
      land[j] = p[0] * rr; land[j + 1] = p[1] * rr; land[j + 2] = p[2] * rr;
      field[i * 4] = clamp(t.v, -0.5, 0.5); field[i * 4 + 1] = t.water ? t.h : t.tint; area[i] = t.jp;
      // where a tunnel's cutting takes the road below the sea's level, the sea drops away under the land
      const low = !t.water && h < SEA + 0.006, sr = low ? R + h - 0.012 : R + SEA;   // (a hole left by a meteor stays dry too)
      sea[j] = p[0] * sr; sea[j + 1] = p[1] * sr; sea[j + 2] = p[2] * sr;
      depth[i] = low ? Math.min(SEA - h, -0.02) : SEA - h;        // how far the seabed is under the surface
    }
  }
  // the patches of the two greens: the darker one under the woods, the lighter over the open meadows, with some of each in both
  const patchAt = (data, p) => data.noise(p, 10.6) * 0.5 + smooth(LIFE.woods - 0.08, LIFE.woods + 0.04, data.zoneOf(p).woods) * 0.6 - 0.15;
  function makeGround(data) {
    const n = BALL.verts.length, b = data.biome;
    ground = { land: new Float32Array(n * 3), normal: new Float32Array(n * 3), field: new Float32Array(n * 4), depth: new Float32Array(n), sea: new Float32Array(n * 3), area: new Float32Array(n) };
    const sea = ground.sea, up = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = BALL.verts[i], j = i * 3;
      up[j] = p[0]; up[j + 1] = p[1]; up[j + 2] = p[2];
      ground.field[i * 4 + 2] = patchAt(data, p);
      ground.field[i * 4 + 3] = 0.96 + 0.08 * data.noise(p, 23.4);
    }
    shapeGround(data.st, 0, n);
    ballNormals(ground.land, ground.normal);
    const shape = (pos, nor) => {
      const g = new T3.BufferGeometry();
      g.setAttribute('position', new T3.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T3.BufferAttribute(nor, 3));
      g.setIndex(new T3.BufferAttribute(BALL.index, 1));
      return mine(g);
    };
    ground.landG = shape(ground.land, ground.normal);
    ground.seaG = shape(sea, up);
    ground.landG.setAttribute('aField', new T3.BufferAttribute(ground.field, 4));
    ground.landG.setAttribute('aArea', new T3.BufferAttribute(ground.area, 1));
    ground.scar = new Float32Array(n);                 // char a disaster left on each corner
    ground.landG.setAttribute('aScar', new T3.BufferAttribute(ground.scar, 1));
    ground.seaG.setAttribute('aDepth', new T3.BufferAttribute(ground.depth, 1));
    tones.uSand.value.copy(col(b.sand)); tones.uLandA.value.copy(col(b.land[0])); tones.uLandB.value.copy(col(b.land[1]));
    tones.uJLandA.value.copy(col(b.japan.land[0])); tones.uJLandB.value.copy(col(b.japan.land[1]));
    tones.uRock.value.copy(col(b.rock)); tones.uSnow.value.copy(col(b.snow)).multiplyScalar(0.9);      // a touch under white, so snow keeps its shading in the sun
    tones.uShallow.value.copy(col(b.water).lerp(col(b.sand), 0.25)); tones.uDeep.value.copy(col(b.deep));
    tones.uRockAt.value = data.peak * 0.22; tones.uSnowAt.value = data.peak * 0.5;
  }
  function sendGround() {
    for (const key of ['position', 'normal', 'aField', 'aArea']) ground.landG.attributes[key].needsUpdate = true;
    ground.seaG.attributes.aDepth.needsUpdate = ground.seaG.attributes.position.needsUpdate = true;
  }

  // Kerbs along the road, in the colours of the road's look (TRACKS), striped in the corners. One block of four corners
  // per step of road.
  let trackKind = 'road';                      // the road's look: the car you drive says which (setTrack)
  function kerbs(data) {
    const pos = [], nor = [], colours = [], idx = [], hw = HW + 0.008, T = TRACKS[trackKind];
    const plain = col(T.kerb), bend = blur(data.K.map(Math.abs), 6, 1), stripes = (T.stripe || [T.kerb]).map((h) => col(h));
    const stripeAt = (i) => stripes[Math.floor(i / T.every) % stripes.length];
    const edges = (i) => {
      const p = data.P[i % M], side = data.B[i % M], rr = R + 0.003 + data.E[i % M];
      return [norm(add(p, scale(side, hw))), norm(sub(p, scale(side, hw)))].map((q) => [q, rr]);
    };
    const rise = [];
    for (let i = 0; i < M; i++) {
      const [l0, r0] = edges(i), [l1, r1] = edges(i + 1), base = pos.length / 3;
      const c = T.stripe && bend[i] > T.bend ? stripeAt(i) : plain;
      for (const [q, rr] of [l0, r0, l1, r1]) { pos.push(q[0] * rr, q[1] * rr, q[2] * rr); nor.push(q[0], q[1], q[2]); colours.push(c.r, c.g, c.b); }
      if (roadRise) rise.push(roadRise[i], roadRise[i], roadRise[(i + 1) % M], roadRise[(i + 1) % M]);
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const g = risen(finish(pos, nor, idx), rise);
    g.setAttribute('color', new T3.Float32BufferAttribute(colours, 3));
    return g;
  }

  // The road's dressing in its look (TRACKS): `dress`, what is painted beside it and stands along it (in the kerbs'
  // material, a colour on each corner), and `marks`, the white lines on it (the lines' material). Every piece is filed by
  // the sample it is at, and both are made in the road's order, so they are laid with it (setRoad: `upto[i]`, how many
  // corners come before sample i). Nothing stands where something else does (`blocked`), nor where the land beside the
  // road is not at its height.
  function dressRoad(data) {
    const T = TRACKS[trackKind], E = data.E, P = data.P, B = data.B, TT = data.T;
    const bins = Array.from({ length: M }, () => null), marks = Array.from({ length: M }, () => null);
    const binOf = (list, i) => list[i] || (list[i] = { pos: [], hue: [] });
    const at = (i, x, y) => { const q = norm(add(P[i], scale(B[i], x))), rr = R + y; return [q[0] * rr, q[1] * rr, q[2] * rr]; };
    const up = (i) => P[i];
    // a face of four corners as one sees it from `face` (a direction): its winding is turned to suit
    const quad = (bin, a, b, c, d, hue, face) => {
      const n = cross(sub(b, a), sub(c, a));
      const [p0, p1, p2, p3] = dot(n, face) >= 0 ? [a, b, c, d] : [a, d, c, b];
      bin.pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      for (let v = 0; v < 6; v++) bin.hue.push(hue.r, hue.g, hue.b);
    };
    const shape = (bin, g, m, hue) => {        // a model part (a box, a cylinder) put in place, in one colour
      const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(m), p = flat.attributes.position;
      for (let v = 0; v < p.count; v++) { bin.pos.push(p.getX(v), p.getY(v), p.getZ(v)); bin.hue.push(hue.r, hue.g, hue.b); }
      flat.dispose(); g.dispose();
    };
    const frame = (i, x, y) => tm.compose(v3(at(i, x, y)), basisQuat(norm(add(P[i], scale(B[i], x))), TT[i], tq), ONE).clone();   // local y up, z along the road, x to its left
    // what already stands beside the road: the planet's things, its lanes, cities and fields, the corner signs and the
    // road's own lamps
    const CELL = 0.04, small = new Map(), wide = [], key = (p) => (Math.floor(p[0] / CELL) + 64) * 16384 + (Math.floor(p[1] / CELL) + 64) * 128 + (Math.floor(p[2] / CELL) + 64);
    // (lamp: one of the road's lamps; at: the road's own sample, for the road itself; plant: a plant or a rock, which a
    // grandstand may stand over: it is hidden under it, `under`)
    const hold = (p, c, lamp = false, at = -1, plant = false) => {
      if (c > CELL * 0.5) { wide.push({ p, c }); return; }
      const k = key(p), l = small.get(k), o = { p, c, lamp, at, plant };
      if (l) l.push(o); else small.set(k, [o]);
    };
    for (let i = 0; i < M; i += 2) hold(P[i], HW + 0.01, false, i);   // the road, where it comes by again
    for (const d of data.decor || []) hold(d.p, d.rad || 0.004, false, -1, !!PLANTS[d.type]);
    for (const w of data.ways || []) for (const q of w.pts) hold(q, w.w + (w.walk || 0));
    for (const cy of (data.cities || []).concat(data.airports || [])) for (const q of cy.cover) hold(q, cy.cr);
    for (const f of data.fields || []) for (const q of f.cover) hold(q, f.cr);
    for (const cl of data.cells || []) if (cl) for (const sg of cl.signs) hold(sg.p, 0.008);
    { const K = AFTER_DARK.kerb; let s = 1; for (let i = K.every >> 1; i < M; i += K.every) { s = -s; hold(norm(add(P[i], scale(B[i], s * (HW + K.out)))), 0.004, true); } }
    // (near: the sample it stands by, whose own stretch of road does not count; lamps, plants: whether those count, as a
    // grandstand stands behind the lamps and over the plants)
    const blocked = (q, rad, near = -1, lamps = true, plants = true) => {
      for (const o of wide) if (dot(q, o.p) > Math.cos(rad + o.c)) return true;
      const x = Math.floor(q[0] / CELL), y = Math.floor(q[1] / CELL), z = Math.floor(q[2] / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const l = small.get(((x + a) + 64) * 16384 + ((y + b) + 64) * 128 + ((z + c) + 64));
        if (l) for (const o of l) {
          if ((o.lamp && !lamps) || (o.plant && !plants)) continue;
          if (o.at >= 0 && (near < 0 || Math.abs(((o.at - near + M + M / 2) % M) - M / 2) < 40)) continue;
          if (dot(q, o.p) > Math.cos(rad + o.c)) return true;
        }
      }
      return false;
    };
    const kerbOut = HW + 0.008;
    // the land beside the road, out to x: at the road's height, dry, and no tunnel or cutting here
    const level = (i, x) => {
      if (data.tun[i] > 0.5 || data.hill[i] > 0) return null;
      const g = ground ? groundAt(norm(add(P[i], scale(B[i], x)))) : E[i];
      return g < SEA + 0.002 || Math.abs(g - E[i]) > 0.007 ? null : g;
    };
    // the bends: how sharp (smoothed), and which side is the outside
    const bend = blur(data.K.map(Math.abs), 6, 1), turn = blur(data.K, 6, 1), outside = (i) => (turn[i] > 0 ? -1 : 1);
    const inBend = (i) => bend[i] > T.bend;
    // painted bands outside the bends, on the land
    for (const band of T.bands || []) {
      const hues = band.colours.map((h) => col(h));
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M;
        if (!inBend(i) || !inBend(j) || outside(i) !== outside(j)) continue;
        const s = outside(i), x0 = s * (kerbOut + band.from), x1 = s * (kerbOut + band.to);
        const g0 = level(i, x1), g1 = level(j, x1);
        if (g0 == null || g1 == null) continue;
        const lift = 0.0026 + band.from * 0.02;
        quad(binOf(bins, i), at(i, x0, Math.max(g0, E[i]) + lift), at(i, x1, g0 + lift), at(j, x1, g1 + lift), at(j, x0, Math.max(g1, E[j]) + lift), hues[Math.floor(i / band.every) % hues.length], up(i));
      }
    }
    // the wall behind them: a piece from each sample to the next where both are clear
    if (T.wall) {
      const W = T.wall, hues = (W.colours || ['#c9ccd2']).map((h) => col(h)), grey = col('#b9bec6'), dark = col('#4a4f58'), steel = col('#d3d8de');
      const th = W.kind === 'rail' ? 0.0009 : W.kind === 'tyres' ? 0.0035 : 0.0028, xo = kerbOut + W.at;
      const ok = new Int8Array(M);             // the side its piece stands on there, or 0
      for (let i = 0; i < M; i++) {
        if (!inBend(i)) continue;
        const s = outside(i), q = norm(add(P[i], scale(B[i], s * xo)));
        if (level(i, s * (xo + th)) == null || blocked(q, th + 0.002, i)) continue;
        ok[i] = s;
      }
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M, s = ok[i];
        if (!s || ok[j] !== s) continue;
        const bin = binOf(bins, i), xi = s * (xo - th / 2), xe = s * (xo + th / 2), road = scale(B[i], -s);
        const g0 = level(i, s * xo) ?? E[i], g1 = level(j, s * xo) ?? E[j];
        const face = (y0a, y0b, y1a, y1b, hue) => {
          quad(bin, at(i, xi, y0a), at(j, xi, y0b), at(j, xi, y1b), at(i, xi, y1a), hue, road);   // toward the road
          quad(bin, at(i, xe, y0a), at(j, xe, y0b), at(j, xe, y1b), at(i, xe, y1a), hue, scale(road, -1));
        };
        const lid = (y0, y1, hue) => quad(bin, at(i, xi, y0), at(i, xe, y0), at(j, xe, y1), at(j, xi, y1), hue, up(i));
        if (W.kind === 'banner') {             // concrete, and a banner along its top half, in turn by colour
          const mid0 = E[i] + W.high * 0.45, mid1 = E[j] + W.high * 0.45, top0 = E[i] + W.high, top1 = E[j] + W.high;
          face(g0 - 0.004, g1 - 0.004, mid0, mid1, grey);
          face(mid0, mid1, top0, top1, hues[Math.floor(i / W.every) % hues.length]);
          lid(top0, top1, grey);
        } else if (W.kind === 'tyres') {       // a wall of tyres under a band of colour, in turn
          const mid0 = E[i] + W.high * 0.7, mid1 = E[j] + W.high * 0.7, top0 = E[i] + W.high, top1 = E[j] + W.high;
          face(g0 - 0.003, g1 - 0.003, mid0, mid1, dark);
          face(mid0, mid1, top0, top1, hues[Math.floor(i / W.every) % hues.length]);
          lid(top0, top1, hues[Math.floor(i / W.every) % hues.length]);
        } else {                               // a steel rail on posts
          const a0 = E[i] + W.high * 0.5, a1 = E[j] + W.high * 0.5, b0 = E[i] + W.high, b1 = E[j] + W.high;
          face(a0, a1, b0, b1, steel);
          lid(b0, b1, steel);
          if (i % 3 === 0) shape(bin, box(0.0018, W.high + 0.004, 0.0018, 0, (W.high + 0.004) / 2, 0), frame(i, s * (xo + th * 2), g0 - 0.004), dark);
        }
      }
    }
    // stacks of tyres on the inside of the tightest bends, at the apex
    if (T.stack) {
      const black = col('#2b2d31'), white = col('#f4f1ea');
      for (let i = 0; i < M; i++) {
        if (bend[i] < T.stack || bend[i] < bend[wrap(i - 1)] || bend[i] < bend[(i + 1) % M]) continue;   // the sharpest of its bend
        const s = -outside(i), x = s * (kerbOut + 0.006), q = norm(add(P[i], scale(B[i], x)));
        const g = level(i, x);
        if (g == null || blocked(q, 0.008, i)) continue;
        for (const dz of [-0.007, 0, 0.007]) for (let k = 0; k < 3; k++) {
          const m = frame(i, x, g - 0.001);
          shape(binOf(bins, i), new T3.CylinderGeometry(0.0055, 0.0055, 0.0034, 10).translate(0, 0.0017 + k * 0.0036, dz), m, k === 2 ? white : black);
        }
      }
    }
    // grandstands near the start, facing the road: tiers of seats full of people under a roof, on whichever side is
    // clear. Made of short pieces, each square to the road where it stands, so a stand follows the bend it is in.
    const made = [], under = [];
    if (T.stands && !space) {                    // (none on the Moon: no one sits out in the open there)
      const conc = col('#d9dce1'), roofC = col('#ffffff'), seatC = [col('#2f6fd6'), col('#e5483a')], people = (SCENE.cloth || []).map((h) => col(h));
      const rnd = mulberry32(data.seed * 17 + 3), HALF = 8, STEP = 2;          // samples each side of its middle; samples a piece covers
      const tries = [];
      for (let d = 16; d <= M / 2; d += 6) tries.push(d, -d);                  // nearest the start first, ahead of it or behind
      for (const i0 of tries) {
        if (made.length >= T.stands) break;
        const i = wrap(i0);
        if (made.some((m) => Math.abs(((i - m + M + M / 2) % M) - M / 2) < HALF * 4)) continue;
        if (Math.abs(((i + M / 2) % M) - M / 2) < HALF + 4) continue;           // clear of the line and its gantry
        for (const s of [1, -1]) {
          let fits = true;
          for (let k = -HALF; k <= HALF && fits; k += 2) for (const d of [0.02, 0.035, 0.05, 0.065]) {
            const ii = wrap(i + k), q = norm(add(P[ii], scale(B[ii], s * (HW + d))));
            // inside a bend its pieces close up behind; only a gentle one there
            if (bend[ii] > (s === outside(ii) ? 6 : 2.5) || level(ii, s * (HW + d)) == null || blocked(q, 0.005, i, false, false)) { fits = false; break; }
          }
          if (!fits) continue;
          const out = (x) => s * x;                                              // across: + away from the road
          for (let k = -HALF; k < HALF; k += STEP) {
            const j = wrap(i + k), bin = binOf(bins, j), m = frame(j, s * (HW + 0.036), E[j] - 0.002);
            let len = 0;
            for (let t = 0; t < STEP; t++) len += data.ds[wrap(j + t)] * R;          // (in the scene's units, as the parts are)
            const L = len * Math.min(1.7, 1.1 + bend[j] * 0.09), zc = len / 2;   // longer in a bend, or its back would gape
            const part = (w, h, x, y, hue) => shape(bin, box(w, h, L, out(x), y + h / 2, zc), m, hue);
            part(0.05, 0.004, 0.0, 0, conc);                                            // its floor
            for (let t = 0; t < 4; t++) {                                              // the tiers, each a step up and back
              const x = -0.016 + t * 0.011, h = 0.006 + t * 0.0065;
              part(0.011, h, x, 0.004, conc);
              part(0.0085, 0.0016, x - 0.001, 0.004 + h, seatC[t % 2]);
              for (let z = 0.003; z < len - 0.002; z += 0.0075) if (rnd() < 0.75) {     // the crowd
                shape(bin, box(0.0035, 0.005, 0.0035, out(x + 0.001), 0.0056 + h + 0.0025, z), m, people[Math.floor(rnd() * people.length)] || roofC);
              }
            }
            part(0.003, 0.045, 0.03, 0.004, roofC);                                     // its back
            if (k % 4 === 0) shape(bin, box(0.0025, 0.05, 0.0025, out(0.03), 0.025, 0), m, conc);   // posts for the roof
            shape(bin, box(0.024, 0.003, L, out(0.022), 0.052, zc), m, roofC);          // its roof, over the top rows only
            shape(bin, box(0.003, 0.006, L, out(0.0105), 0.0505, zc), m, seatC[0]);     // and the roof's painted edge
          }
          for (const k of [-HALF, HALF]) {                                             // a wall at each end
            const j = wrap(i + k), m = frame(j, s * (HW + 0.036), E[j] - 0.002);
            shape(binOf(bins, j), box(0.05, 0.05, 0.003, out(0.005), 0.027, 0), m, conc);
          }
          for (let k = -HALF - 1; k <= HALF + 1; k++) for (const d of [0.018, 0.03, 0.042, 0.054]) {   // the ground it covers
            const ii = wrap(i + k);
            under.push(norm(add(P[ii], scale(B[ii], s * (HW + d)))));
          }
          made.push(i);
          break;
        }
      }
    }
    // the white lines: one along each edge, and the start grid's boxes behind the line
    if (T.edge) {
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M, bin = binOf(marks, i), y0 = E[i] + 0.0056, y1 = E[j] + 0.0056;
        for (const s of [1, -1]) quad(bin, at(i, s * (HW - 0.0025), y0), at(i, s * (HW - 0.0055), y0), at(j, s * (HW - 0.0055), y1), at(j, s * (HW - 0.0025), y1), { r: 1, g: 1, b: 1 }, up(i));
      }
    }
    if (T.grid) {
      for (let k = 1; k <= 6; k++) {
        const i = wrap(-k * 5 - 2), j = (i + 1) % M, s = k % 2 ? 1 : -1, bin = binOf(marks, i), y = E[i] + 0.0057;
        const x0 = s * HW * 0.12, x1 = s * HW * 0.78, x2 = s * HW * 0.72;
        quad(bin, at(i, x0, y), at(i, x1, y), at(j, x1, y), at(j, x0, y), { r: 1, g: 1, b: 1 }, up(i));             // the slot's front
        const k2 = wrap(i - 3);
        quad(bin, at(k2, x2, y), at(k2, x1, y), at(i, x1, y), at(i, x2, y), { r: 1, g: 1, b: 1 }, up(i));          // its outer side
      }
    }
    // each list joined in the road's order
    const joined = (list, hues) => {
      const upto = new Uint32Array(M + 1), pos = [], hue = [], rise = [];
      for (let i = 0; i < M; i++) {
        upto[i] = pos.length / 3;
        const b = list[i];
        if (!b) continue;
        for (let v = 0; v < b.pos.length; v++) pos.push(b.pos[v]);
        if (hues) for (let v = 0; v < b.hue.length; v++) hue.push(b.hue[v]);
        if (roadRise) for (let v = 0; v < b.pos.length / 3; v++) rise.push(roadRise[i]);
      }
      upto[M] = pos.length / 3;
      const g = new T3.BufferGeometry();
      g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
      if (hues) g.setAttribute('color', new T3.Float32BufferAttribute(hue, 3));
      g.computeVertexNormals();
      return { g: risen(mine(g), rise), upto };
    };
    return { dress: joined(bins, true), marks: joined(marks, false), stands: made, under };
  }

  const bx3 = new T3.Vector3(), by3 = new T3.Vector3(), bz3 = new T3.Vector3(), bm = new T3.Matrix4();
  function basisQuat(up, fwd, out) {           // local Y to `up`, local Z to `fwd`
    by3.set(up[0], up[1], up[2]); bz3.set(fwd[0], fwd[1], fwd[2]);
    bx3.crossVectors(by3, bz3).normalize(); bz3.crossVectors(bx3, by3);
    return out.setFromRotationMatrix(bm.makeBasis(bx3, by3, bz3));
  }
  function surfaceQuat(p, yaw, out) {
    const ref = Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const t = norm(cross(ref, p)), s = cross(p, t);
    return basisQuat(p, add(scale(t, Math.cos(yaw)), scale(s, Math.sin(yaw))), out);
  }

  /* what stands on one piece of the road: bridges, a tunnel, corner signs */
  const TUBE = { wi: HW + 0.007, hi: 0.05, seg: 10 };            // the inside of a tunnel: half its width, its height, its steps round
  const CUTTING = { wi: HW + 0.01, wo: HW + 0.0375, roof: HW + 0.0425 };   // a cutting's walls, inner and outer face; how wide the roof over a tunnel is
  const arch = (w, h, dir) => () => Array.from({ length: TUBE.seg + 1 }, (_, s) => {
    const ang = Math.PI * s / TUBE.seg;
    return [dir * w * Math.cos(ang), h * Math.sin(ang)];
  });
  // A bridge is built in one piece, each part of it in its own tone. Lengths along it and heights are in scene units,
  // widths across it in planet radii, as the road's own are.
  // What the cars meet stays as the road was laid: the floor under the road between two parapets, their inner faces
  // `wall` in from the deck's edge `w`. A cornice runs under each edge, `out` proud of the faces below it, which stand
  // `back` in from the edge. Everything stands on feet that go down to `foot`, under the ground and the seabed.
  // Over water a bridge is of stone arches (`arch`): as many equal ones as fit, an odd count, about `span` long each,
  // on piers `pier` thick with pointed noses. One `long` or longer hangs from cables (`hung`) where it runs straight
  // enough: its two towers stand at the ends of its longest stretch that turns no more than `turn` (radians), at least
  // `least` long and at most half the bridge, so on a straight one a quarter of the way in from each shore; the cables
  // come down half as far again on each side, or to the shore; what is left of the deck stands on piers every `pier`.
  // Where the road crosses itself (`over`) a slim deck runs from the walled ramps at each end on pairs of columns, none
  // of them near the road below, with lamps over the pairs nearest it. It has a rail on posts over each parapet
  // (`rail`), as an arched bridge in Japan has.
  const BRIDGE = {
    w: HW + 0.012, wall: 0.0035, out: 0.0025, back: 0.001, foot: -0.06,
    parapet: 0.011, stone: 0.014, cornice: 0.006, deep: 0.013, long: 0.6,
    arch: { span: 0.125, pier: 0.024, seg: 8, crown: 0.014, ring: 0.0032, nose: 0.011 },
    hung: { turn: 0.3, least: 0.3, side: 0.1, tower: [0.42, 0.14, 0.24], leg: 0.0035, thick: [0.015, 0.009], cable: [0.0011, 0.003], hanger: 0.034, mid: 0.012, pier: 0.13 },
    over: { abut: 0.03, span: 0.13, slim: 0.011, haunch: 0.009, pier: [0.027, 0.0055, 0.035], keep: HW + 0.035, lamp: 0.052 },
    rail: { from: 0.012, high: 0.009, thick: 0.003, wide: 0.0011, post: 0.001, every: 0.04 }
  };
  let bridgeTint = null;                         // the tones of a bridge's parts: plain stone and steel, or Japan's paint
  function bridgeTones() {
    const c = (hex, k = 1) => col(hex).multiplyScalar(k), lamp = c(SCENE.lamp);
    return {
      plain: { deck: c(SCENE.bridge), top: c(SCENE.bridgeTop), wall: c(SCENE.bridge, 0.9), girder: c(SCENE.bridge, 0.92), spandrel: c(SCENE.bridge, 0.86), ring: c(SCENE.bridgeTop), pier: c(SCENE.pier),
        under: c(SCENE.bridgeUnder), rail: c(SCENE.bridgeSteel), cable: c(SCENE.bridgeSteel), cap: c(SCENE.bridgeTop), mast: c(SCENE.bridge), lamp },
      japan: { deck: c(SCENE.vermilion), top: c(SCENE.tile), wall: c(SCENE.stone), girder: c(SCENE.vermilion, 0.85), spandrel: c(SCENE.vermilion, 0.8), ring: c(SCENE.vermilion), pier: c(SCENE.stone),
        under: c(SCENE.darkWood), rail: c(SCENE.vermilion), cable: c(SCENE.tile), cap: c(SCENE.tile), mast: c(SCENE.vermilion), lamp }
    };
  }
  function makeBridge(st, br, own) {
    const G = BRIDGE, ramp = br.ramp || BRIDGE_RAMP, a = br.a - ramp, n = br.n + ramp * 2, w = G.w;
    const japan = cur.areaOf(st, st.P[wrap(br.a + (br.n >> 1))]) > AREA.japan;        // in Japan, painted vermilion
    const C = (bridgeTint = bridgeTint || bridgeTones())[japan ? 'japan' : 'plain'];
    const pos = [], hue = [], glow = [], beads = [], bead = col(AFTER_DARK.colours.bead);
    // a place on the bridge, `u` samples along from its start (between two samples as well); from it, a point x to the
    // driver's left and y up from the planet's radius
    const spot = (u) => {
      const j = Math.floor(u), f = u - j, i = wrap(a + j), k = wrap(i + 1);
      if (f < 1e-6) return { u, p: st.P[i], b: st.B[i], e: st.E[i] };
      return { u, p: norm(lerp(st.P[i], st.P[k], f)), b: norm(lerp(st.B[i], st.B[k], f)), e: st.E[i] + (st.E[k] - st.E[i]) * f };
    };
    const at = (s, x, y) => { const q = norm(add(s.p, scale(s.b, x))), rr = R + y; return [q[0] * rr, q[1] * rr, q[2] * rr]; };
    // how far along the bridge each sample is, and the place that far along: the samples lie closer in a bend
    const far = [0];
    for (let j = 0; j < n; j++) far.push(far[j] + R * st.ds[wrap(a + j)]);
    const where = (d) => { let j = 0; while (j < n - 1 && far[j + 1] <= d) j++; return j + clamp((d - far[j]) / (far[j + 1] - far[j]), 0, 1); };
    const place = (d) => spot(where(d));
    // a face of four corners, anticlockwise as seen from outside; `lit`: it glows after dark
    const quad = (p0, p1, p2, p3, c, lit = 0) => {
      pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
      for (let v = 0; v < 6; v++) { hue.push(c.r, c.g, c.b); glow.push(lit); }
    };
    const tri = (p0, p1, p2, c, lit = 0) => {
      pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      for (let v = 0; v < 3; v++) { hue.push(c.r, c.g, c.b); glow.push(lit); }
    };
    // a ribbon along the bridge, as `sweep` makes: at each place of `rows` the points of `shape`, and each stretch from
    // one point to the next in its own tone (none: left open). `shape` is told which step of the ribbon it is for.
    const strip = (rows, shape, tones) => {
      for (let k = 0; k + 1 < rows.length; k++) {
        const o0 = shape(rows[k], k).map(([x, y]) => at(rows[k], x, y)), o1 = shape(rows[k + 1], k).map(([x, y]) => at(rows[k + 1], x, y)), t = tones(k);
        for (let m = 0; m + 1 < o0.length; m++) if (t[m]) quad(o0[m], o1[m], o1[m + 1], o0[m + 1], t[m]);
      }
    };
    // a block: its foot and its top, each a ring of corners [how far along, x, y], anticlockwise as seen from above;
    // `lid`: the tone of its top (none: left open). A spire comes to a point instead.
    const corner = ([d, x, y]) => at(place(d), x, y);
    const block = (low, high, c, lid, lit = 0) => {
      const lo = low.map(corner), hi = high.map(corner), k = lo.length;
      for (let m = 0; m < k; m++) { const q = (m + 1) % k; quad(lo[m], lo[q], hi[q], hi[m], c, lit); }
      if (lid) for (let m = 1; m + 1 < k; m++) tri(hi[0], hi[m], hi[m + 1], lid, lit);
    };
    const spire = (low, tip, c) => { const lo = low.map(corner), top = corner(tip); lo.forEach((p, m) => tri(p, lo[(m + 1) % lo.length], top, c)); };
    const ring = (d, half, x0, x1, y) => [[d - half, x0, y], [d + half, x0, y], [d + half, x1, y], [d - half, x1, y]];
    const sides = (f) => { f(-1); f(1); };
    const span = (sd, x0, x1) => (sd < 0 ? [-x1, -x0] : [x0, x1]);          // from x0 out to x1 on one side of the road
    // a lantern: a lit box under a dark cap, and its light after dark
    const lantern = (d, x, y, size = 1) => {
      const hd = 0.003 * size, hx = hd / R, tall = 0.0055 * size;
      block(ring(d, hd, x - hx, x + hx, y), ring(d, hd, x - hx, x + hx, y + tall), C.lamp, null, 1);
      spire(ring(d, hd * 1.6, x - hx * 1.6, x + hx * 1.6, y + tall), [d, x, y + tall + 0.004 * size], C.cap);
      beads.push({ at: at(place(d), x, y + tall * 0.5), c: bead, size: 0.032 * size, phase: 0, kind: 0 });
    };

    const rows = Array.from({ length: n + 1 }, (_, j) => spot(j));
    // Where the bridge stands on walls (the ramps at its ends, up to jA and from jB on) and where it is open below.
    let jA = ramp - 2, jB = ramp + br.n + 2, depthOf = (s) => G.deep * smooth(0, 0.01, s.e);
    // A long bridge over water: the straightest stretch of it for the cables, if there is one long enough. Its towers
    // (t1, t2) and where the cables come down on each side (a1, a2).
    // (none where another stretch of the road crosses over this bridge: nothing may stand up into its way)
    let hang = null;
    const crossed = st.cells.some((cell) => cell && cell.bridges.some((b) => b.over && wrap(b.under - a) <= n));
    if (!br.over && !crossed && far[jB] - far[jA] >= G.long) {
      const H = G.hung, bend = [0];
      for (let j = 0; j < n; j++) { const i = wrap(a + j); bend.push(bend[j] + Math.abs(st.K[i]) * st.ds[i]); }
      let best = null;
      for (let p = jA + 1; p < jB; p++) {
        if (far[p] - far[jA] < H.side) continue;
        let q = p;
        while (q + 1 < jB && far[jB] - far[q + 1] >= H.side && bend[q + 1] - bend[p] <= H.turn) q++;
        if (!best || far[q] - far[p] > best.len) best = { p, q, len: far[q] - far[p] };
      }
      if (best && best.len >= H.least) {
        const most = Math.max(H.least, (far[jB] - far[jA]) / 2), mid = (far[best.p] + far[best.q]) / 2;
        const t1 = best.len > most ? Math.round(where(mid - most / 2)) : best.p, t2 = best.len > most ? Math.round(where(mid + most / 2)) : best.q, main = far[t2] - far[t1];
        const down = (t, dir) => {                   // from a tower toward its shore, while the road stays straight enough
          const end = dir < 0 ? jA : jB;
          let j = t;
          while (j !== end && (Math.abs(far[j + dir] - far[t]) <= H.side || (Math.abs(far[j + dir] - far[t]) <= main / 2 && Math.abs(bend[j + dir] - bend[t]) <= H.turn))) j += dir;
          return Math.abs(far[end] - far[j]) < H.side ? end : j;
        };
        hang = { t1, t2, main, a1: down(t1, -1), a2: down(t2, 1) };
      }
    }
    const kind = br.over ? 'over' : hang ? 'hung' : 'arch';
    const railed = kind === 'over' || (japan && kind === 'arch'), tallWall = kind === 'arch' && !japan ? G.stone : G.parapet;
    const xi = w - G.wall, xb = w + G.out, xg = w - G.back;
    const floorOf = (e) => e + 0.001, wallOf = (e) => e + 0.001 + tallWall * smooth(0, 0.008, e), corniceOf = (e) => e - G.cornice * smooth(0, 0.01, e);
    const piers = [];                              // an overpass's piers: how far along each stands
    // how near the road below a point of an overpass is
    const lowGap = (s, x) => {
      const q = norm(add(s.p, scale(s.b, x)));
      let best = 9;
      for (let d = -60; d <= 60; d++) { const p = st.P[wrap(br.under + d)]; best = Math.min(best, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); }
      return best;
    };
    if (kind === 'over') {
      const O = G.over, clear = (s, half) => [-half, 0, half].every((x) => lowGap(s, x) > O.keep), mid = ramp + (br.n >> 1);
      jA = 0; while (jA < ramp && rows[jA + 1].e <= O.abut && clear(rows[jA + 1], w)) jA++;
      jB = n; while (jB > n - ramp && rows[jB - 1].e <= O.abut && clear(rows[jB - 1], w)) jB--;
      // a pier each side of the road below, as near it as leaves it clear; then more, evenly, out to the ramps
      for (const dir of [-1, 1]) {
        const end = dir < 0 ? jA : jB;
        let j = mid + dir * 4;
        while (Math.abs(end - j) > 3 && !clear(rows[j], O.pier[2])) j += dir;
        if (Math.abs(end - j) <= 3) continue;
        const gap = Math.abs(far[end] - far[j]), more = Math.max(0, Math.round(gap / O.span) - 1);
        for (let k = 0; k <= more; k++) { const d = far[j] + (far[end] - far[j]) * k / (more + 1); if (clear(place(d), O.pier[2])) piers.push(d); }
      }
      piers.sort((x, y) => x - y);
      const stands = [far[jA], ...piers, far[jB]];
      // the deck is slim in the middle of each span and deeper over its piers
      depthOf = (s) => {
        const d = far[Math.min(n - 1, Math.floor(s.u))] + (s.u - Math.floor(s.u)) * R * st.ds[wrap(a + Math.floor(s.u))];
        let k = 0;
        while (k < stands.length - 2 && stands[k + 1] <= d) k++;
        const t = clamp((d - stands[k]) / (stands[k + 1] - stands[k]), 0, 1);
        return (O.slim + O.haunch * (2 * t - 1) * (2 * t - 1)) * smooth(0, 0.01, s.e);
      };
    }

    // The deck as one outline, as it was: the right face, its cornice, the right parapet, the floor under the road, the
    // left parapet, its cornice, the left face, the underside. On the ramps the faces are walls down to the ground.
    strip(rows, (s, k) => {
      const e = s.e, f = floorOf(e), top = wallOf(e), yb = corniceOf(e);
      const lo = k < jA || k >= jB ? G.foot : kind === 'arch' ? yb : Math.min(yb, e - depthOf(s));
      return [[-xg, lo], [-xg, yb], [-xb, yb], [-xb, top], [-xi, top], [-xi, f], [xi, f], [xi, top], [xb, top], [xb, yb], [xg, yb], [xg, lo], [-xg, lo]];
    }, (k) => {
      const walled = k < jA || k >= jB, face = walled ? C.wall : kind === 'arch' ? null : C.girder;
      return [face, C.under, C.deck, C.top, C.deck, C.deck, C.deck, C.top, C.deck, C.under, face, walled || kind === 'arch' ? null : C.under];
    });

    // where the walls end: a block across under the deck, and a pillar on each side of the road with a lantern on it
    const pillars = (j, half, up, from) => {
      const d = far[j], e = rows[j].e;
      sides((sd) => {
        const [x0, x1] = span(sd, xi + 0.0004, xb + 0.002), top = wallOf(e) + up;
        block(ring(d, half, x0, x1, e - from), ring(d, half, x0, x1, top), C.deck, C.top);
        lantern(d, (x0 + x1) / 2, top);
      });
    };
    const abutment = (j, half, up) => {
      const d = far[j], e = rows[j].e, X = xb + 0.002;
      block(ring(d, half, -X, X, G.foot), ring(d, half, -X, X, e - 0.004), C.wall, null);
      pillars(j, half, up, 0.004);
    };
    // a pier in the water, pointed up and down the stream
    const waterPier = (d, half, X, nose, top) => {
      const plan = (y, grow) => [[d - half - grow, -X, y], [d, -X - nose, y], [d + half + grow, -X, y], [d + half + grow, X, y], [d, X + nose, y], [d - half - grow, X, y]];
      block(plan(G.foot, 0.006), plan(top, 0), C.pier, C.cap);
    };

    if (kind === 'arch') {
      const A = G.arch, d0 = far[jA], each = (far[jB] - d0), N = Math.max(1, 2 * Math.round((each / A.span - 1) / 2) + 1), one = each / N, half = (one - A.pier) / 2;
      const frames = [], springs = [];
      for (let k = 0; k < N; k++) {                  // each arch half an ellipse, from its springing on one pier to the next
        const mid = d0 + (k + 0.5) * one, crown = place(mid).e - A.crown, spring = Math.max(SEA + 0.006, crown - half), rise = crown - spring;
        springs.push(spring);
        for (let q = 0; q <= A.seg; q++) {
          const ang = Math.PI * q / A.seg, s = place(mid - half * Math.cos(ang));
          s.y = s.e - A.crown - rise * (1 - Math.sin(ang)); s.band = A.ring * (1 + 1.6 * Math.abs(Math.cos(ang)));
          frames.push(s);
        }
      }
      // the faces over the arches, a ring of stone round each, and the vault under it
      strip(frames, (s) => { const top = corniceOf(s.e) + 0.003, r = Math.min(s.y + s.band, top); return [[xg, top], [xg, r], [xg, s.y], [-xg, s.y], [-xg, r], [-xg, top]]; },
        () => [C.spandrel, C.ring, C.under, C.ring, C.spandrel]);
      for (let k = 1; k < N; k++) {
        const d = d0 + k * one, e = place(d).e, top = Math.max(springs[k - 1], springs[k]) + 0.003, X = xg + 0.0012;
        waterPier(d, A.pier / 2, X, A.nose, top);
        sides((sd) => {                              // a strip of stone up the face over each pier, and a pillar on the parapet
          const [x0, x1] = span(sd, xg - 0.0005, X), [p0, p1] = span(sd, xi + 0.0004, xb + 0.0008);
          block(ring(d, 0.007, x0, x1, top), ring(d, 0.007, x0, x1, corniceOf(e) + 0.002), C.pier, null);
          block(ring(d, 0.008, p0, p1, wallOf(e) - 0.002), ring(d, 0.008, p0, p1, wallOf(e) + 0.004), C.deck, C.top);
          beads.push({ at: at(place(d), (p0 + p1) / 2, wallOf(e) + 0.005), c: bead, size: 0.017, phase: 0, kind: 0 });
        });
      }
      abutment(jA, A.pier / 2, 0.007); abutment(jB, A.pier / 2, 0.007);
    }

    if (kind === 'hung') {
      const H = G.hung, { t1, t2, a1, a2, main } = hang, tall = clamp(main * H.tower[0], H.tower[1], H.tower[2]), xc = w + 0.0015, [ct, ch] = H.cable;
      const hTop = tall - 0.006, hMid = tallWall + H.mid, hEnd = tallWall + 0.005;
      // how high over the road the cables hang: up from where they are made fast to each tower, and in a bow between the two
      const drape = (j) => {
        const d = far[j], side = (t) => hEnd + (hTop - hEnd) * (t - 0.3 * t * (1 - t));
        if (j <= t1) return side((d - far[a1]) / (far[t1] - far[a1]));
        if (j >= t2) return side((far[a2] - d) / (far[a2] - far[t2]));
        const x = (d - (far[t1] + far[t2]) / 2) / (main / 2);
        return hMid + (hTop - hMid) * x * x;
      };
      strip(rows.slice(a1, a2 + 1), (s) => { const y = s.e + drape(s.u); return [[-xc - ct, y - ch], [-xc, y], [-xc + ct, y - ch], [xc - ct, y - ch], [xc, y], [xc + ct, y - ch]]; },
        () => [C.cable, C.cable, null, C.cable, C.cable]);
      let last = -1;
      for (let j = a1 + 1; j < a2; j++) {            // the rods the deck hangs by, and a light on the cable over each
        const e = rows[j].e, y1 = e + drape(j) - ch, y0 = wallOf(e) - 0.001;
        if (far[j] - last < H.hanger || j === t1 || j === t2 || y1 - y0 < 0.006) continue;
        last = far[j];
        sides((sd) => {
          const x = sd * xc, rod = (y) => [[far[j] - 0.0013, x - 0.0006, y], [far[j] + 0.0013, x - 0.0006, y], [far[j], x + 0.0007, y]];
          block(rod(y0), rod(y1), C.cable, null);
          beads.push({ at: at(rows[j], x, y1 + ch), c: bead, size: 0.013, phase: 0, kind: 0 });
        });
      }
      for (const j of [t1, t2]) {                    // a tower: two legs through the deck's edges, tied across over the road and under it, on a pier
        const d = far[j], e = rows[j].e, top = e + tall, x0 = xc - H.leg, x1 = xc + H.leg;
        waterPier(d, 0.024, x1 + 0.003, 0.014, SEA + 0.017);
        sides((sd) => {
          const [l0, l1] = span(sd, x0, x1), [c0, c1] = span(sd, x0 - 0.0012, x1 + 0.0012);
          block(ring(d, H.thick[0], l0, l1, G.foot), ring(d, H.thick[1], l0, l1, top), C.mast, null);
          block(ring(d, H.thick[1] + 0.0024, c0, c1, top), ring(d, H.thick[1] + 0.0024, c0, c1, top + 0.004), C.cap, C.cap);
          lantern(d, (l0 + l1) / 2, top + 0.004, 1.2);
        });
        block(ring(d, 0.0065, -x0, x0, top - 0.024), ring(d, 0.0065, -x0, x0, top - 0.011), C.mast, C.mast);
        block(ring(d, 0.005, -x0, x0, e + tall * 0.52), ring(d, 0.005, -x0, x0, e + tall * 0.52 + 0.008), C.mast, C.mast);
        block(ring(d, 0.008, -x0, x0, e - 0.036), ring(d, 0.008, -x0, x0, e - 0.012), C.mast, null);
      }
      // each end of the cables: the shore's own wall, or a pier out in the water with the rest of the deck on piers behind it
      for (const [j, end] of [[a1, jA], [a2, jB]]) {
        if (j === end) { abutment(j, 0.016, 0.008); continue; }
        const under = (d) => { const s = place(d); return s.e - depthOf(s) + 0.002; };
        abutment(end, 0.012, 0.006);
        waterPier(far[j], 0.014, xg - 0.006, 0.009, under(far[j]));
        pillars(j, 0.012, 0.008, G.deep);
        const gap = far[j] - far[end], more = Math.max(0, Math.round(Math.abs(gap) / H.pier) - 1);
        for (let k = 1; k <= more; k++) { const d = far[end] + gap * k / (more + 1); waterPier(d, 0.009, xg - 0.009, 0.007, under(d)); }
      }
    }

    if (kind === 'over') {
      const O = G.over, X = xg + 0.0015;
      for (const d of piers) {                       // two columns under the deck, a little slimmer at the top, and a beam across their heads
        const s = place(d), top = s.e - depthOf(s) + 0.003, [out, thick, wide] = O.pier;
        const round = (x, r, y) => [0, 1, 2, 3, 4, 5].map((k) => [d + r * Math.cos(k * Math.PI / 3), x + r / R * Math.sin(k * Math.PI / 3), y]);
        sides((sd) => block(round(sd * out, thick * 1.25, -0.01), round(sd * out, thick, top - 0.006), C.pier, null));
        block(ring(d, thick * 1.15, -wide, wide, top - 0.008), ring(d, thick * 1.15, -wide, wide, top), C.pier, null);
      }
      for (const j of [jA, jB]) {                    // the walls' ends, a little proud of them
        const d = far[j], e = rows[j].e;
        block(ring(d, 0.009, -X, X, G.foot), ring(d, 0.009, -X, X, corniceOf(e) + 0.002), C.pier, null);
      }
      // a lamp on each parapet over the two piers nearest the road below: a post, its arm in over the road, the light under it
      const mid = far[ramp + (br.n >> 1)], near = piers.length ? [Math.max(...piers.filter((d) => d < mid), far[jA]), Math.min(...piers.filter((d) => d > mid), far[jB])] : [];
      for (const d of near) sides((sd) => {
        const e = place(d).e, y0 = wallOf(e) - 0.001, y1 = y0 + O.lamp, x = sd * (xi + xb) / 2, [p0, p1] = span(sd, (xi + xb) / 2 - 0.0007, (xi + xb) / 2 + 0.0007), [a0, a1] = span(sd, (xi + xb) / 2 - 0.0062, (xi + xb) / 2 + 0.0007);
        block(ring(d, 0.0014, p0, p1, y0), ring(d, 0.0014, p0, p1, y1), C.rail, null);
        block(ring(d, 0.0014, a0, a1, y1 - 0.0016), ring(d, 0.0014, a0, a1, y1), C.rail, C.rail);
        const [h0, h1] = span(sd, (xi + xb) / 2 - 0.0066, (xi + xb) / 2 - 0.0036);
        block(ring(d, 0.0034, h0, h1, y1 - 0.0044), ring(d, 0.0034, h0, h1, y1 - 0.0016), C.lamp, null, 1);
        beads.push({ at: at(place(d), x - sd * 0.0051, y1 - 0.004), c: bead, size: 0.032, phase: 0, kind: 0 });
      });
    }

    if (railed) {
      // a rail over each parapet on posts, from where the deck has left the ground to where it comes back to it
      const Q = G.rail, xr = (xi + xb) / 2, topOf = (e) => wallOf(e) + Q.high;
      let j0 = 0, j1 = n;
      while (j0 < j1 && rows[j0].e < Q.from) j0++;
      while (j1 > j0 && rows[j1].e < Q.from) j1--;
      strip(rows.slice(j0, j1 + 1), (s) => {             // the rail's two faces meet in a ridge along its top
        const y1 = topOf(s.e), y0 = y1 - Q.thick;
        return [[-xr - Q.wide, y0], [-xr, y1], [-xr + Q.wide, y0], [xr - Q.wide, y0], [xr, y1], [xr + Q.wide, y0]];
      }, () => [C.rail, C.rail, null, C.rail, C.rail]);
      const len = far[j1] - far[j0], count = Math.max(1, Math.round(len / Q.every));
      for (let k = 0; k <= count; k++) {
        const d = far[j0] + len * k / count, e = place(d).e, capped = japan && k % 3 === 0, top = topOf(e) + (capped ? 0.003 : -0.0004);
        sides((sd) => {
          const x0 = sd * xr - Q.post, x1 = sd * xr + Q.post;
          block(ring(d, 0.0022, x0, x1, wallOf(e) - 0.001), ring(d, 0.0022, x0, x1, top), C.rail, capped ? null : C.rail);
          if (capped) block(ring(d, 0.0032, x0 - 0.0005, x1 + 0.0005, top), ring(d, 0.0032, x0 - 0.0005, x1 + 0.0005, top + 0.0022), C.cap, C.cap);
        });
      }
    }

    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T3.Float32BufferAttribute(hue, 3));
    g.setAttribute('aGlow', new T3.Float32BufferAttribute(glow, 1));
    g.computeVertexNormals();
    const objs = [shadowed(new T3.Mesh(own(mine(g)), mat.bridge))];
    if (beads.length) { const pts = floats(beads); own(mine(pts.geometry)); objs.push(pts); }   // its lights, after dark
    return objs;
  }
  function makeCell(st, c) {
    const cell = st.cells[c], g = new T3.Group(), out = { group: g, bridges: [], late: [], tunnel: null, geos: [] };
    const own = (shape) => { out.geos.push(shape); return shape; };
    for (const br of cell.bridges) {
      const objs = makeBridge(st, br, own);
      objs.forEach((o) => g.add(o));
      out.bridges.push({ at: wrap(br.a - (br.ramp || BRIDGE_RAMP)), objs });
    }
    if (cell.tunnel) {
      // The road sinks between stone walls into a cutting, goes in at a stone mouth under the hill, and comes out the same way.
      const { a, n } = cell.tunnel, cut = TUNNEL.cut, K = TUBE.seg, { wi: xi, wo: xo, roof: wc } = CUTTING;
      const landAt = (i, x) => cur.terrainOf(st, norm(add(st.P[i], scale(st.B[i], x))));
      const roofY = (i, x) => Math.max(landAt(i, x).top, st.E[i] + TUBE.hi + 0.014) + 0.002;
      // the hill over the road: the land's own surface carried across, its edges tucked into the ground
      const roofG = own(sweep(st, a, n, (j, i) => Array.from({ length: K + 1 }, (_, k) => {
        const x = -wc + 2 * wc * k / K;
        return [x, roofY(i, x) - (k === 0 || k === K ? 0.022 : 0)];
      })));
      const pos = roofG.attributes.position, field = new Float32Array(pos.count * 4), area = new Float32Array(pos.count);
      for (let v = 0; v < pos.count; v++) {                                      // coloured as the land it continues
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v), l = Math.hypot(x, y, z), p = [x / l, y / l, z / l], t = cur.terrainOf(st, p);
        field.set([clamp(t.v, -0.5, 0.5), t.tint, patchAt(cur, p), 0.96 + 0.08 * cur.noise(p, 23.4)], v * 4);
        area[v] = t.jp;
      }
      roofG.setAttribute('aField', new T3.BufferAttribute(field, 4));
      roofG.setAttribute('aArea', new T3.BufferAttribute(area, 1));
      const roofMat = burning(lit(std(SCENE.base, { roughness: 0.9, transparent: true }), false), 'ground'), faceMat = mat.portal.clone();
      faceMat.transparent = true;
      const roof = shadowed(new T3.Mesh(roofG, roofMat));
      const tube = shadowed(new T3.Mesh(own(sweep(st, a, n, (j, i) => arch(TUBE.wi, TUBE.hi, 1)().map(([x, y]) => [x, y + st.E[i]]))), mat.tunnel), false, true);   // left to right: the walls face in
      // the stone faces round the two mouths, from the arch out to the hill's outline
      const face = [];
      for (const j of [0, n]) {
        const i = wrap(a + j), p = st.P[i], b = st.B[i], e = st.E[i];
        const at = ([x, y]) => { const q = norm(add(p, scale(b, x))), rr = R + y; return [q[0] * rr, q[1] * rr, q[2] * rr]; };
        const outer = [[-wc, e - 0.012], ...Array.from({ length: K + 1 }, (_, k) => { const x = -wc + 2 * wc * k / K; return [x, roofY(i, x)]; }), [wc, e - 0.012]];
        const inner = [[-TUBE.wi, e - 0.012], ...arch(TUBE.wi, TUBE.hi, -1)().map(([x, y]) => [x, y + e]), [TUBE.wi, e - 0.012]];
        for (let k = 0; k < outer.length - 1; k++) {
          const o0 = at(outer[k]), o1 = at(outer[k + 1]), i0 = at(inner[k]), i1 = at(inner[k + 1]);
          face.push(...o0, ...i0, ...o1, ...o1, ...i0, ...i1);
        }
      }
      const faceG = new T3.BufferGeometry();
      faceG.setAttribute('position', new T3.Float32BufferAttribute(face, 3));
      faceG.computeVertexNormals();
      const faces = shadowed(new T3.Mesh(own(mine(faceG)), faceMat));
      // the cuttings' walls: a stone face beside the road, a ledge on top that meets the hill
      const walls = [];
      for (const from of [a - cut, a + n]) for (const side of [-1, 1]) walls.push(sweep(st, from, cut, (j, i) => {
        const e = st.E[i], top = Math.max(e + 0.004, landAt(i, side * xo).top);
        return side < 0 ? [[-xo, top - 0.012], [-xo, top], [-xi, top], [-xi, e - 0.012]] : [[xi, e - 0.012], [xi, top], [xo, top], [xo, top - 0.012]];
      }, true));
      const wallG = own(mine(join(walls, ['position', 'normal'])));
      walls.forEach(drop);
      const sides = shadowed(new T3.Mesh(wallG, mat.portal));
      g.add(roof, tube, faces, sides);
      out.tunnel = { a, n, mats: [roofMat, faceMat] };
      out.late.push(roof, tube, faces, sides);
    }
    if (cell.canyon) {
      // A canyon: a rock wall each side of the road, its face jutting and receding, a ledge on top that meets the land;
      // banded like the rock it is cut in.
      const { a, n } = cell.canyon, ramp = CANYON.ramp;
      const landAt = (i, x) => cur.terrainOf(st, norm(add(st.P[i], scale(st.B[i], x))));
      const walls = [];
      for (const side of [-1, 1]) walls.push(sweep(st, a - ramp, n + ramp * 2, (j, i) => {
        const e = st.E[i], p = st.P[i], g = st.gorge[i], top = Math.max(e + 0.004, landAt(i, side * CANYON.wo).top || 0);
        // the face juts and recedes along the road and up it, in broken ledges; never into the road's shoulder
        const jut = (k) => (k ? (0.5 + 0.5 * cur.noise(p, 23 + side * 7.1)) * 0.016 * cur.noise(p, 61 + k * 17.3 + side * 5) * g : 0);
        const pts = [0, 0.18, 0.4, 0.62, 0.84, 1].map((f, k) => [CANYON.wi + Math.max(-0.004, jut(k)), e - 0.012 + (top - e + 0.012) * f * (k === 5 ? 1 : 1 + 0.05 * cur.noise(p, 77 + k))]);
        pts.push([CANYON.wo, top], [CANYON.wo, top - 0.02]);
        return side < 0 ? pts.reverse().map(([x, y]) => [-x, y]) : pts;
      }, true));
      const wallG = own(mine(join(walls, ['position', 'normal'])));
      walls.forEach(drop);
      const pos = wallG.attributes.position, colour = new Float32Array(pos.count * 3);
      const bands = [tone.rock, tone.rock.clone().multiplyScalar(0.8), tone.rock.clone().lerp(col(SCENE.canyonWarm), 0.45)];
      for (let v = 0; v < pos.count; v++) {
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v), l = Math.hypot(x, y, z), up = l - R;
        const c = bands[Math.floor(up * 70 + 2 * cur.noise([x / l, y / l, z / l], 9.3) + 30) % 3];
        colour[v * 3] = c.r; colour[v * 3 + 1] = c.g; colour[v * 3 + 2] = c.b;
      }
      wallG.setAttribute('color', new T3.BufferAttribute(colour, 3));
      const rock = shadowed(new T3.Mesh(wallG, mat.canyon));
      g.add(rock);
      out.late.push(rock);
    }
    if (cell.signs.length) {
      const parts = [], red = lin(SCENE.kerbStripe), white = lin(SCENE.kerb);
      for (const sg of cell.signs) {                                             // a striped board facing the cars that come round the bend
        tm.compose(v3(sg.p).multiplyScalar(R - 0.002), basisQuat(sg.p, scale(st.T[sg.i], -1), tq), ONE);
        for (let k = 0; k < 4; k++) parts.push(shade(box(0.0125, 0.024, 0.004, (k - 1.5) * 0.0125, 0.046, 0), 1, 1, k % 2 ? white : red).applyMatrix4(tm));
        for (const x of [-0.018, 0.018]) parts.push(shade(box(0.004, 0.036, 0.004, x, 0.018, -0.003), 0.8, 1, white).applyMatrix4(tm));
      }
      const signs = shadowed(new T3.Mesh(own(mine(join(parts))), mat.kerb));
      g.add(signs);
      out.late.push(signs);
    }
    out.o = cell.o;
    return out;
  }
  function dropCell(cl) {
    world.remove(cl.group);
    cl.geos.forEach(drop);
    if (cl.tunnel) cl.tunnel.mats.forEach((m) => m.dispose());
  }

  /* ---------- the living world: what stands on the land, what moves on it, on the sea and in the air ---------- */
  // Where the land's surface is drawn: the ball's triangles, filed by place, to find the one over a point.
  const FACE_CELL = 0.03, faceKey = (x, y, z) => ((x + 40) * 96 + (y + 40)) * 96 + (z + 40);
  const FACES = (() => {
    const ix = BALL.index, V = BALL.verts, map = new Map();
    for (let f = 0; f < ix.length; f += 3) {
      const a = V[ix[f]], b = V[ix[f + 1]], c = V[ix[f + 2]];
      const k = faceKey(Math.floor((a[0] + b[0] + c[0]) / 3 / FACE_CELL), Math.floor((a[1] + b[1] + c[1]) / 3 / FACE_CELL), Math.floor((a[2] + b[2] + c[2]) / 3 / FACE_CELL));
      const list = map.get(k);
      if (list) list.push(f); else map.set(k, [f]);
    }
    return map;
  })();
  const det3 = (a, b, p) => (a[1] * b[2] - a[2] * b[1]) * p[0] + (a[2] * b[0] - a[0] * b[2]) * p[1] + (a[0] * b[1] - a[1] * b[0]) * p[2];
  function groundAt(p) {                       // how high the land is drawn over the ball at p, between its corners
    const L = ground.land, ix = BALL.index, V = BALL.verts;
    const x = Math.floor(p[0] / FACE_CELL), y = Math.floor(p[1] / FACE_CELL), z = Math.floor(p[2] / FACE_CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const list = FACES.get(faceKey(x + i, y + j, z + k));
      if (!list) continue;
      for (const f of list) {
        const ia = ix[f], ib = ix[f + 1], ic = ix[f + 2], d1 = det3(V[ia], V[ib], p), d2 = det3(V[ib], V[ic], p), d3 = det3(V[ic], V[ia], p);
        if (!((d1 >= -1e-9 && d2 >= -1e-9 && d3 >= -1e-9) || (d1 <= 1e-9 && d2 <= 1e-9 && d3 <= 1e-9))) continue;
        const a = ia * 3, b = ib * 3, c = ic * 3;
        const ux = L[b] - L[a], uy = L[b + 1] - L[a + 1], uz = L[b + 2] - L[a + 2], vx = L[c] - L[a], vy = L[c + 1] - L[a + 1], vz = L[c + 2] - L[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        return (nx * L[a] + ny * L[a + 1] + nz * L[a + 2]) / (nx * p[0] + ny * p[1] + nz * p[2]) - R;
      }
    }
    return cur.terrainOf(cur.st, p).h;
  }

  // Colours of the planet's things, in the graphics card's terms.
  let tone = null;
  let space = false;                            // the planet shown is the Moon (MOON): a black sky, no sea, no weather
  function tonesOf(b) {
    const L = (hex) => lin(hex), Cc = (hex) => col(hex);
    tone = {
      wall: b.wall.map(L), roof: b.roof.map(L), canvas: SCENE.canvas.map(L), white: L(SCENE.base),
      tree: b.tree.map(Cc), bush: b.bush.map(Cc), grass: b.grass.map(Cc), flowers: b.flowers.map(Cc), rock: Cc(b.rock),
      crops: b.crops.map(L), cloth: SCENE.cloth.map(Cc), skin: SCENE.skin.map(L), hull: b.roof.map(Cc).concat([Cc(SCENE.motorBoat)]),
      street: L(SCENE.street), walk: L(b.id === 'moon' ? SCENE.moonPath : SCENE.walk), curb: L(b.id === 'moon' ? SCENE.moonCurb : SCENE.curb), runway: L(SCENE.runway), apron: L(SCENE.apron), taxiLine: L(SCENE.taxiLine), paint: L(SCENE.marking),
      blossom: b.japan.blossom.map(Cc), bamboo: b.japan.bamboo.map(Cc), jwall: b.japan.wall.map(L), jroof: b.japan.roof.map(L), paddy: b.japan.paddy.map(L)
    };
  }
  // Where a thing stands: its foot on the ground, turned to its yaw, at its size; and a point of it in the planet's frame.
  const foot3 = new T3.Vector3(), q3 = new T3.Quaternion(), s3 = new T3.Vector3(), m4 = new T3.Matrix4();
  function frameOf(d, up = 0, out = new T3.Matrix4(), sx = sizeOf(d), sy = sx, sz = sx) {
    return out.compose(foot3.set(d.p[0], d.p[1], d.p[2]).multiplyScalar(R + d.e - 0.002 + up), surfaceQuat(d.p, d.yaw, q3), s3.set(sx, sy, sz));
  }
  const spotOf = (d, x, y, z) => new T3.Vector3(x, y, z).applyMatrix4(frameOf(d, 0, m4));

  /* buildings and landmarks: baked into one model, so they draw at once; each grows in from its foot when the AI builds */
  const BUILT = {
    house: (d) => [[geo.house, d.w, d.hh, d.d, tone.wall[d.wc || 0], 0], [geo.roof, d.w, d.w * 0.7, d.d, tone.roof[d.c], d.hh]],
    mill: (d) => [[geo.mill, d.s, d.s, d.s, tone.wall[0], 0]],
    tent: (d) => [[geo.tent, d.s, d.s, d.s, tone.canvas[d.c], 0]],
    parasol: (d) => [[geo.parasol, d.s, d.s, d.s, tone.canvas[d.c], 0]],
    ferris: (d) => [[geo.ferrisBase, d.s, d.s, d.s, tone.white, 0]],
    jhouse: (d) => [[geo.house, d.w, d.hh, d.d, tone.jwall[d.wc || 0], 0], [geo.jroof, d.w, d.w * 0.7, d.d, tone.jroof[d.c], d.hh]],
    tower: (d) => [[geo.tower(d.fl, d.v), d.w, d.hh, d.d, tone.wall[d.c], 0], [geo.towerTop[d.v % 2], d.w, d.w, d.d, tone.wall[d.c], d.hh]],
    parkedPlane: (d) => { const k = SKY_CRAFT.prop * LIFE.airport.parked; return [[geo.parked[d.c || 0], k, k, k, tone.white, 0]]; },
    moonTube: (d) => [[geo.moonTube, 1, 1, d.len, tone.white, 0]],  // as long as the gap between the domes it joins
    moonConveyor: (d) => [[geo.moonConveyor, 1, 1, d.len, tone.white, 0]],
    railBeam: (d) => [[geo.railBeam, 1, 1, d.len, tone.white, 0]],
    railPylon: (d) => [[geo.railPylon, 1, d.tall, 1, tone.white, 0], [geo.railSaddle, 1, 1, 1, tone.white, d.tall]],   // (as tall as the beam is over its foot)
    moonStation: (d) => [[geo.stationLeg, 1, d.tall, 1, tone.white, 0], [geo.moonStation, 1, 1, 1, tone.white, d.tall]]
  };
  for (const kind of ['lamp', 'fountain', 'chapel', 'waterTower', 'barn', 'silo', 'greenhouse', 'lighthouse', 'dock', 'radioMast', 'observatory', 'castle', 'turbine', 'station', 'factory', 'shed', 'campfire', 'stones', 'hay',
    'pagoda', 'streetTorii', 'roadTorii', 'lantern', 'shrine', 'jcastle', 'koi', 'volcano', 'hangar', 'terminal', 'controlTower', 'windsock', 'runwayLight', 'runwayEnd',
    'moonDome', 'moonSolar', 'moonDish', 'moonPad', 'moonLander', 'moonRover', 'moonFlag', 'moonPrint', 'moonGarage', 'moonHopper', 'moonDigger', 'moonOre',
    'moonLaunch', 'moonRocket', 'moonGantry', 'moonTanks', 'moonCargo', 'moonBox', 'moonHut', 'moonMast', 'moonSeismo', 'moonMirror', 'moonCave']) {
    BUILT[kind] = (d) => [[geo[kind], sizeOf(d), sizeOf(d), sizeOf(d), tone.white, 0]];   // (a farm's buildings at their true size)
  }
  let built = null;
  // The buildings, baked into one mesh in `parts` steps (one a frame while racing) and a last one that shows it.
  function builtSteps(data, parts, side) {
    const items = data.decor.filter((d) => BUILT[d.type]), done = [], steps = [];
    for (let k = 0; k < parts; k++) steps.push(() => done.push(bakeSome(items.slice(Math.floor(items.length * k / parts), Math.floor(items.length * (k + 1) / parts)), side)));
    steps.push(() => {
      if (built) { world.remove(built); drop(built.geometry); }
      const n = done.reduce((s, b) => s + b.n, 0), g = mine(new T3.BufferGeometry());
      for (const [key, size] of [['position', 3], ['normal', 3], ['color', 3], ['aGlow', 1], ['aFoot', 3], ['aBorn', 1], ['aSide', 1]]) {
        const all = new Float32Array(n * size);
        let at = 0;
        for (const b of done) { all.set(b[key], at); at += b.n * size; }
        g.setAttribute(key, new T3.BufferAttribute(all, size));
      }
      built = shadowed(new T3.Mesh(g, mat.built));
      built.customDepthMaterial = morphDepth.baked;
      built.userData.spans = [];                 // each thing's corners: [thing, first, how many]
      let base = 0;
      for (const b of done) { for (const sp of b.spans) built.userData.spans.push([sp[0], base + sp[1], sp[2]]); base += b.n; }
      built.frustumCulled = false;
      world.add(built);
    });
    return steps;
  }
  function bakeSome(list, side) {
    const pieces = [], spans = [];
    let n = 0;
    for (const d of list) {
      const from = n;
      for (const [g, sx, sy, sz, tint, up] of BUILT[d.type](d)) { pieces.push({ d, g, sx, sy, sz, tint, up }); n += g.attributes.position.count; }
      spans.push([d, from, n - from]);
    }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colr = new Float32Array(n * 3), glow = new Float32Array(n), foot = new Float32Array(n * 3), born = new Float32Array(n), mark = new Float32Array(n);
    const m = new T3.Matrix4(), rot = new T3.Matrix4();
    let at = 0;
    for (const pc of pieces) {
      const { d, g } = pc, base = R + d.e - 0.002;
      frameOf(d, pc.up, m, pc.sx, pc.sy, pc.sz);
      rot.makeRotationFromQuaternion(q3);
      const e = m.elements, r = rot.elements, A = g.attributes, P = A.position.array, N = A.normal.array, Cl = A.color.array;
      const G = A.aGlow ? A.aGlow.array : null, K = A.aKeep ? A.aKeep.array : null, lit = (d.type !== 'house' && d.type !== 'jhouse') || d.lit;
      const fx = d.p[0] * base, fy = d.p[1] * base, fz = d.p[2] * base, t = pc.tint;
      for (let i = 0, cnt = A.position.count; i < cnt; i++, at++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], j = at * 3;
        pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        nor[j] = r[0] * nx + r[4] * ny + r[8] * nz; nor[j + 1] = r[1] * nx + r[5] * ny + r[9] * nz; nor[j + 2] = r[2] * nx + r[6] * ny + r[10] * nz;
        const own = K && K[i] > 0.5;
        colr[j] = Cl[i * 3] * (own ? 1 : t[0]); colr[j + 1] = Cl[i * 3 + 1] * (own ? 1 : t[1]); colr[j + 2] = Cl[i * 3 + 2] * (own ? 1 : t[2]);
        glow[at] = G && lit ? G[i] : 0;
        foot[j] = fx; foot[j + 1] = fy; foot[j + 2] = fz;
        born[at] = d.o;
        mark[at] = side ? side(d) : 0;
      }
    }
    return { n, spans, position: pos, normal: nor, color: colr, aGlow: glow, aFoot: foot, aBorn: born, aSide: mark };
  }

  /* trees, bushes, grass, flowers and rocks: many copies of a few models */
  const PLANTS = { pine: 'tree', round: 'tree', bush: 'bush', tuft: 'grass', flowers: 'flowers', rock: 'rock', sakura: 'blossom', bamboo: 'bamboo' };
  const SHADE = { pine: true, round: true, sakura: true, bamboo: true };   // (not rocks: their own colours would clash in the shadow pass with the plain copies of boats and tractors)
  const placed = new WeakMap();                // each piece's place, worked out once
  // side: each piece's mark for the country's change (see `morphing`); none, all stay
  function makePlants(data, side) {
    if (scenery) { world.remove(scenery); sets.forEach((s) => { s.mesh.dispose(); drop(s.mesh.geometry); }); }
    scenery = new T3.Group();
    sets = [];
    const lists = {};
    for (const key in PLANTS) lists[key] = [];
    for (const d of data.decor) {
      const list = lists[d.type];
      if (!list) continue;
      let m = placed.get(d);
      if (!m) { m = frameOf(d, d.type === 'rock' ? 0.002 : -0.002, new T3.Matrix4()); placed.set(d, m); }   // a rock's model is already half sunk
      const pal = tone[PLANTS[d.type]];
      list.push({ m, c: Array.isArray(pal) ? pal[d.c % pal.length] : pal, o: d.o, d });
    }
    for (const key in lists) {
      const items = lists[key];
      if (!items.length) continue;
      const g = mine(geo[key].clone());
      g.setAttribute('aSide', new T3.InstancedBufferAttribute(Float32Array.from(items, (it) => (side ? side(it.d) : 0)), 1));
      const mesh = shadowed(new T3.InstancedMesh(g, key === 'rock' ? mat.rock : mat.sway, items.length), !!SHADE[key], true);
      mesh.customDepthMaterial = morphDepth.copies;
      mesh.frustumCulled = false;
      items.forEach((it, i) => mesh.setColorAt(i, it.c));
      mesh.instanceColor.needsUpdate = true;
      if (side) items.forEach((it, i) => mesh.setMatrixAt(i, it.m));   // the change's plants stand whole: the front sizes them
      sets.push({ mesh, items });
      scenery.add(mesh);
    }
    world.add(scenery);
    hideUnder();
  }
  // the plants and rocks where the road's look stands something (a grandstand) are hidden under it, and shown again when
  // it goes
  const UNDER = 0.009;                         // how near (in planet radii) to a point it covers
  function hideUnder() {
    const pts = (road && road.under) || [], c = Math.cos(UNDER);
    for (const set of sets) {
      let any = false;
      set.items.forEach((it, i) => {
        const under = pts.some((q) => dot(q, it.d.p) > c);
        if (under === !!it.under) return;
        it.under = under; any = true;
        if (under) set.mesh.setMatrixAt(i, HZ_GONE);
        else if (!it.gone) set.mesh.setMatrixAt(i, tm.copy(it.m).scale(ts.setScalar(grown.value >= 1 ? 1 : 1e-4)));
      });
      if (any) set.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /* what turns, glows, flickers and smokes on the buildings */
  let works = null;                            // the group of it all, remade with the buildings
  const turning = [], beacons = [], fires = [], sprays = [], smokers = [], beams = [], held = [];   // held: a lighthouse's or a castle's own parts
  let poolMesh = null, beaconMesh = null, fireMesh = null, sprayMesh = null, gondolas = null;
  const poolMat = new T3.ShaderMaterial({
    uniforms: { uSunDir: sunDir, uPool: { value: col(SCENE.lampLight) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vNightAt; void main(){ vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vNightAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uSunDir; uniform vec3 uPool; varying vec2 vUv; varying vec3 vNightAt; void main(){ ' + NIGHT_HERE +
      ' float d = length(vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, d); a = a * a * nightHere * 0.6; if (a < 0.004) discard; gl_FragColor = vec4(uPool * a, 1.0); }',
    ...GLOW
  });
  const beamMatL = new T3.ShaderMaterial({
    uniforms: { uSunDir: sunDir, uBeam: { value: col(SCENE.lampLight) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vNightAt; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vNightAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uSunDir; uniform vec3 uBeam; varying vec2 vUv; varying vec3 vNightAt; void main(){ ' + NIGHT_HERE +
      ' float across = 1.0 - abs(vUv.x * 2.0 - 1.0); float a = across * across * pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.04, vUv.y) * nightHere * 0.55; if (a < 0.003) discard; gl_FragColor = vec4(uBeam * a, 1.0); }',
    ...GLOW, side: T3.DoubleSide
  });
  // Lights that float, drawn as dots: a light in the kerb (aKind 0) stands still; a firefly (1) wanders round its home and
  // blinks; a paper lantern (2) rises from its spot, swaying, fades out high up and comes again from below; one afloat (3)
  // drifts round its spot on the water, bobbing. Only where
  // the sun has set, added on as light is, and never wider on the screen than uMost.
  const floatMat = new T3.ShaderMaterial({
    uniforms: { uSunDir: sunDir, uTime: seaTime, uScale: { value: 1 }, uMost: { value: 28 },
      uRise: { value: AFTER_DARK.lanterns.rise / AFTER_DARK.lanterns.top }, uTop: { value: AFTER_DARK.lanterns.top }, uRoam: { value: AFTER_DARK.bugs.roam },
      uMorph: morphAt, uSink: { value: 0 } },
    vertexShader: [
      'attribute vec3 aColor; attribute float aSize; attribute float aPhase; attribute float aKind;',
      'uniform vec3 uSunDir; uniform float uTime; uniform float uScale; uniform float uMost; uniform float uRise; uniform float uTop; uniform float uRoam; uniform vec4 uMorph; uniform float uSink;',
      'varying vec3 vColor; varying float vOn;',
      'void main(){',
      '  vec3 up = normalize(position), p = position;',
      '  vec3 t = normalize(cross(up, abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), s = cross(up, t);',
      '  float on = 1.0, a = uTime + aPhase * 97.0;',
      '  if (aKind > 0.5 && aKind < 1.5) {',
      '    p += (t * sin(a * 0.61) + s * sin(a * 0.83 + 1.7)) * uRoam + up * sin(a * 0.97) * uRoam * 0.4;',
      '    on = 0.35 + 0.65 * pow(max(sin(a * 1.9), 0.0), 2.0);',
      '  } else if (aKind > 1.5) {',
      '    float k = fract(uTime * uRise + aPhase);',
      '    p += up * k * uTop + (t * sin(a * 0.7) + s * cos(a * 0.53)) * 0.012 * k;',
      '    on = smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(0.6, 1.0, k)) * (0.85 + 0.15 * sin(a * 6.0));',
      '  } else if (aKind > 2.5) {',
      '    p += (t * sin(a * 0.11) + s * cos(a * 0.13)) * uRoam * 1.5 + up * sin(a * 1.3) * 0.0015;',
      '    on = 0.8 + 0.2 * sin(a * 5.0);',
      '  }',
      '  if (uSink > 0.5 && aKind < 2.5) on *= 1.0 - smoothstep(0.0, 1.0, (uMorph.w - dot(up, uMorph.xyz)) / ' + f4(MORPH.width) + ');',   // the land's lights go out under the sea as it comes in
      '  vec4 w = modelMatrix * vec4(p, 1.0);',
      '  float night = smoothstep(0.06, -0.2, dot(normalize(w.xyz), uSunDir));',
      '  vColor = aColor; vOn = on * night;',
      '  vec4 mv = viewMatrix * w;',
      '  gl_PointSize = night > 0.001 ? min(aSize * uScale / -mv.z, uMost) : 0.0;',
      '  gl_Position = projectionMatrix * mv;',
      '}'].join('\n'),
    fragmentShader: 'varying vec3 vColor; varying float vOn; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float halo = 1.0 - smoothstep(0.0, 1.0, d); ' +
      'float core = 1.0 - smoothstep(0.0, 0.3, d); float a = (halo * halo * 0.7 + core * 0.9) * vOn; if (a < 0.004) discard; gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.5) * a, 1.0); }',
    ...GLOW
  });
  pointMats.push(floatMat);
  const floats = (list) => {                   // [{ at: [x, y, z], c: colour, size, phase, kind }]
    const n = list.length, at = new Float32Array(n * 3), cl = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n), kind = new Float32Array(n);
    list.forEach((f, i) => { at.set(f.at, i * 3); cl[i * 3] = f.c.r; cl[i * 3 + 1] = f.c.g; cl[i * 3 + 2] = f.c.b; size[i] = f.size; phase[i] = f.phase; kind[i] = f.kind; });
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(at, 3));
    g.setAttribute('aColor', new T3.BufferAttribute(cl, 3));
    g.setAttribute('aSize', new T3.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new T3.BufferAttribute(phase, 1));
    g.setAttribute('aKind', new T3.BufferAttribute(kind, 1));
    const pts = new T3.Points(g, floatMat);
    pts.frustumCulled = false; pts.renderOrder = 3;
    return pts;
  };
  const unhang = (o, shared) => { if (!o) return; if (o.parent) o.parent.remove(o); if (!shared) o.geometry.dispose(); if (o.dispose) o.dispose(); };
  const lightBeam = (() => {                   // two crossed fans, sweeping out on both sides of the lamp
    const pos = [], uv = [], idx = [], L = 0.34, w0 = 0.003, w1 = 0.045;
    let n = 0;
    for (const dir of [1, -1]) for (const flat of [true, false]) {
      const a = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); };
      if (flat) { a(-w0, 0, 0, 0, 0); a(w0, 0, 0, 1, 0); a(-w1, 0, dir * L, 0, 1); a(w1, 0, dir * L, 1, 1); }
      else { a(0, -w0, 0, 0, 0); a(0, w0, 0, 1, 0); a(0, -w1 * 0.6, dir * L, 0, 1); a(0, w1 * 0.6, dir * L, 1, 1); }
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      n += 4;
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  function makeWorks(data) {
    if (works) { world.remove(works); [poolMesh, beaconMesh, fireMesh, sprayMesh, gondolas].concat(turning.map((t) => t.mesh)).forEach((m) => m && m.dispose()); }
    works = new T3.Group();
    turning.length = beacons.length = fires.length = sprays.length = smokers.length = beams.length = held.length = 0;
    const rotors = { millRotor: [], turbineRotor: [], ferrisWheel: [] }, pools = [], hangs = [];
    const hub = (d, x, y, z, speed) => ({ base: frameOf(d, 0, new T3.Matrix4()).multiply(new T3.Matrix4().makeTranslation(x, y, z)), speed, a0: d.o * TAU, o: d.o, d });
    const pool = (d, x, z, size) => pools.push({ m: frameOf(d, 0.0016, new T3.Matrix4()).multiply(new T3.Matrix4().makeTranslation(x, 0, z)).multiply(new T3.Matrix4().makeScale(size, 1, size)), o: d.o, d });
    const beacon = (d, x, y, z) => beacons.push(Object.assign(spotOf(d, x, y, z), { d }));
    for (const d of data.decor) {
      switch (d.type) {
        case 'house': smokers.push({ at: v3(d.p).multiplyScalar(R + d.e + d.hh + d.w * 0.5), p: d.p, d, every: LIFE.smoke.house.every, size: LIFE.smoke.house.size, last: -Math.random() * LIFE.smoke.house.every });
          if (d.lit) pool(d, 0, 0, Math.min(Math.max(d.w, d.d) * AFTER_DARK.house, AFTER_DARK.housePool));
          break;
        case 'jhouse': if (d.lit) pool(d, 0, 0, Math.min(Math.max(d.w, d.d) * AFTER_DARK.house, AFTER_DARK.housePool)); break;
        case 'mill': rotors.millRotor.push(hub(d, 0, 0.078, 0.014, 1.4 + d.o * 1.2)); break;
        case 'turbine': rotors.turbineRotor.push(hub(d, 0, 0.0795, 0.0046, (d.spin || 1) * 2.2)); beacon(d, 0, 0.0828, -0.002); break;
        case 'ferris': { const h = hub(d, 0, 0.051, 0, 0.18); rotors.ferrisWheel.push(h); hangs.push(h); break; }
        case 'radioMast': beacon(d, 0, 0.1055, 0); break;
        case 'lamp': pool(d, 0, 0.0062, 0.045); break;
        case 'lantern': pool(d, 0, 0, 0.03); break;
        case 'volcano': smokers.push({ at: spotOf(d, 0, 0.072, 0), p: d.p, every: LIFE.smoke.volcano.every, size: LIFE.smoke.volcano.size, last: 0, heavy: true }); break;
        case 'station': pool(d, 0, 0.006, 0.075); break;
        case 'factory': smokers.push({ at: spotOf(d, 0.022, 0.074, -0.012), p: d.p, d, every: LIFE.smoke.factory.every, size: LIFE.smoke.factory.size, last: 0, heavy: true }); break;
        case 'campfire': fires.push({ m: frameOf(d, 0.001, new T3.Matrix4()), o: d.o, d }); smokers.push({ at: spotOf(d, 0, 0.012, 0), p: d.p, every: LIFE.smoke.camp.every, size: LIFE.smoke.camp.size, last: 0 }); pool(d, 0, 0, 0.05); break;
        case 'fountain': sprays.push({ m: frameOf(d, 0, new T3.Matrix4()), o: d.o, d }); break;
        case 'lighthouse': {
          const b = new T3.Mesh(lightBeam, beamMatL), holder = new T3.Group();
          holder.applyMatrix4(frameOf(d, 0, new T3.Matrix4()));
          b.position.y = 0.068; b.renderOrder = 3; b.frustumCulled = false;
          holder.add(b); works.add(holder);
          beams.push({ obj: b, speed: 0.9 + d.o * 0.3 }); held.push({ obj: holder, d });
          break;
        }
        case 'castle': {
          const holder = new T3.Group(), pole = new T3.Mesh(geo.pole, mat.gate), flag = new T3.Mesh(geo.flag, mat.flag);
          holder.applyMatrix4(frameOf(d, 0, new T3.Matrix4()));
          pole.position.set(0, 0.06, -0.004); flag.position.set(0, 0.096, -0.004); flag.scale.setScalar(0.6);
          holder.add(pole, flag); works.add(holder); held.push({ obj: holder, d });
          break;
        }
      }
    }
    for (const key in rotors) {
      const items = rotors[key];
      if (!items.length) continue;
      const mesh = shadowed(new T3.InstancedMesh(geo[key], mat.scenery, items.length), true, false);
      mesh.frustumCulled = false;
      // White copies look as they would uncoloured, but every copy on this material must carry a colour: three r128 keeps
      // one program per material, and copies without colours drawn with the program built for coloured ones crash it.
      for (let i = 0; i < items.length; i++) mesh.setColorAt(i, WHITE);
      turning.push({ mesh, items });
      works.add(mesh);
    }
    gondolas = null;
    if (hangs.length) {
      gondolas = new T3.InstancedMesh(geo.gondola, mat.scenery, hangs.length * 8);
      gondolas.frustumCulled = false;
      for (let i = 0; i < hangs.length * 8; i++) gondolas.setColorAt(i, col(SCENE.canvas[i % SCENE.canvas.length]));
      gondolas.userData.hubs = hangs;
      works.add(gondolas);
    }
    const many = (g, m, list, set) => {
      if (!list.length) return null;
      const mesh = new T3.InstancedMesh(g, m, list.length);
      mesh.frustumCulled = false;
      list.forEach((it, i) => mesh.setMatrixAt(i, set(it)));
      works.add(mesh);
      return mesh;
    };
    poolMesh = many(geo.pool, poolMat, pools, (it) => it.m);
    if (poolMesh) { poolMesh.renderOrder = 2; poolMesh.userData.items = pools; }
    beaconMesh = many(geo.beacon, mat.beacon, beacons, (p) => m4.makeTranslation(p.x, p.y, p.z));
    fireMesh = many(geo.fire, mat.fire, fires, (it) => it.m);
    sprayMesh = many(geo.spray, mat.spray, sprays, (it) => it.m);
    world.add(works);
  }

  /* streets and their pavements, and the fields: laid on the land as drawn */
  let paving = null, farmland = null;
  const pavingMat = weathered(std(SCENE.base, { vertexColors: true, roughness: 0.92, side: T3.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const fieldMat = morphing(burning(chain(std(SCENE.base, { vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'rows', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRow;\nvarying vec2 vRow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRow = aRow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= (0.8 + 0.2 * smoothstep(-0.35, 0.35, sin(vRow.x * 6.2832))) * mix(0.78, 1.0, smoothstep(0.0, 0.07, vRow.y));');
  }), 'ground'), true, false);
  // A street's way through the village, sampled: each point's place along it, and its heading.
  const wayFrames = (w) => {
    const n = w.pts.length, arc = [0], fw = [];
    for (let k = 1; k < n; k++) arc.push(arc[k - 1] + Math.acos(Math.min(1, dot(w.pts[k - 1], w.pts[k]))));
    for (let k = 0; k < n; k++) fw.push(norm(sub(w.pts[Math.min(n - 1, k + 1)], w.pts[Math.max(0, k - 1)])));
    const at = (s) => {                          // the point and heading this far along
      let k = 0;
      while (k < n - 2 && arc[k + 1] < s) k++;
      const x = clamp((s - arc[k]) / (arc[k + 1] - arc[k] || 1), 0, 1), q = norm(lerp(w.pts[k], w.pts[k + 1], x));
      const f = norm(lerp(fw[k], fw[k + 1], x)), t = norm(sub(f, scale(q, dot(f, q))));
      return { q, t, left: norm(cross(q, t)) };
    };
    return { arc, len: arc[n - 1], at };
  };
  function layPaving(data) {                   // the streets and squares
    if (paving) { world.remove(paving); drop(paving.geometry); }
    paving = null;
    const pos = [], colr = [], idx = [], ST = LIFE.street;
    const vert = (p, h, c) => { const r = R + h; pos.push(p[0] * r, p[1] * r, p[2] * r); colr.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
    const quad = (a, b, c, d) => idx.push(a, b, c, b, d, c);
    const strip = (a, b) => { for (let k = 1; k < a.length; k++) quad(a[k - 1], b[k - 1], a[k], b[k]); };
    const squares = data.ways.filter((w) => w.square).map((w) => w.square);
    const ARC = 10;                              // steps round a street's end
    // A country lane, a footpath or a filling station's apron: a flat ribbon over the land, its edges a shade darker, and
    // at a farm's yard or a forecourt (`yard`) a round of the same where it starts.
    const ribbon = (w) => {
      const fr = wayFrames(w), mid = w.kind === 'apron' ? tone.street : tone.walk, n = Math.max(1, Math.ceil(fr.len / (ST.step * 0.5))), up = ST.lift * 0.5, rows = [];
      for (let k = 0; k <= n; k++) {
        const { q, left } = fr.at(fr.len * k / n);
        rows.push([1, 0.72, -0.72, -1].map((x, j) => { const p = norm(add(q, scale(left, x * w.w))); return vert(p, groundAt(p) + up, j % 3 ? mid : tone.curb); }));
      }
      for (let k = 1; k < rows.length; k++) for (let j = 1; j < 4; j++) quad(rows[k - 1][j - 1], rows[k - 1][j], rows[k][j - 1], rows[k][j]);
      if (!w.yard) return;
      const [t, s] = frameAt(w.pts[0]), ring = (x, c) => Array.from({ length: 25 }, (_, k) => { const a = k * TAU / 24, p = norm(add(w.pts[0], add(scale(t, Math.cos(a) * x), scale(s, Math.sin(a) * x)))); return vert(p, groundAt(p) + up, c); });
      const centre = vert(w.pts[0], groundAt(w.pts[0]) + up, mid), inner = ring(w.yard * 0.9, mid);
      for (let k = 0; k < 24; k++) idx.push(centre, inner[k], inner[k + 1]);
      strip(ring(w.yard * 0.9, tone.curb), ring(w.yard, tone.curb));
    };
    for (const w of data.ways) {
      if (w.kind === 'rail') continue;               // (the monorail is its beam and pylons, in the buildings)
      if (w.kind) { ribbon(w); continue; }
      const fr = wayFrames(w), side = w.w + w.walk;
      // where squares take over: along the street, from where its pavement's outer edge meets a square's rim
      const meet = Math.sqrt(Math.max(0, ST.plaza * ST.plaza - side * side)), cuts = [];
      for (const sq of squares) {
        let best = -2, bk = 0;
        w.pts.forEach((q, k) => { const c = dot(q, sq); if (c > best) { best = c; bk = k; } });
        if (best > Math.cos(ST.step)) cuts.push([fr.arc[bk] - meet, fr.arc[bk] + meet]);
      }
      const cut = (s) => cuts.some(([a, b]) => s > a && s < b);
      const marks = fr.arc.slice();
      for (const [a, b] of cuts) for (const m of [a, b]) if (m > 0 && m < fr.len) marks.push(m);
      marks.sort((x, y) => x - y);
      // one cross-section of the street at each mark: the street between its kerbs, each pavement, the kerb's face
      // toward the street and the pavement's edge down to the grass
      const rows = marks.map((s) => {
        const { q, t, left } = fr.at(s), at = (x) => norm(add(q, scale(left, x)));
        const outL = at(side), inL = at(w.w), inR = at(-w.w), outR = at(-side);
        const g = [outL, inL, inR, outR].map((p) => groundAt(p)), h = g.map((x) => x + ST.lift), top = h.map((x) => x + ST.curb);
        return {
          s, q, t, left, h: groundAt(q) + ST.lift,
          road: [vert(inL, h[1], tone.street), vert(inR, h[2], tone.street)],
          walkL: [vert(outL, top[0], tone.walk), vert(inL, top[1], tone.walk)], walkR: [vert(inR, top[2], tone.walk), vert(outR, top[3], tone.walk)],
          faceL: [vert(inL, h[1], tone.curb), vert(inL, top[1], tone.curb)], faceR: [vert(inR, top[2], tone.curb), vert(inR, h[2], tone.curb)],
          edgeL: [vert(outL, top[0], tone.curb), vert(outL, g[0], tone.curb)], edgeR: [vert(outR, g[3], tone.curb), vert(outR, top[3], tone.curb)]
        };
      });
      for (let k = 1; k < rows.length; k++) {
        const a = rows[k - 1], b = rows[k];
        if (cut((a.s + b.s) / 2)) continue;
        for (const key of ['road', 'walkL', 'walkR', 'faceL', 'faceR', 'edgeL', 'edgeR']) quad(a[key][0], a[key][1], b[key][0], b[key][1]);
      }
      // the ends: a dead end has its pavement carried round it; where the lane meets the race road, or a country lane runs
      // on from the street's end, the pavements are closed off
      [0, rows.length - 1].forEach((k, e) => {
        const row = rows[k], kind = w.ends ? w.ends[e] : 'cap';
        if (kind === 'square' || cut(row.s + (e ? -1e-4 : 1e-4))) return;
        if (kind === 'road' || kind === 'join') {
          for (const sgn of [1, -1]) {
            const o = norm(add(row.q, scale(row.left, sgn * side))), i = norm(add(row.q, scale(row.left, sgn * w.w))), go = groundAt(o), gi = groundAt(i);
            quad(vert(o, go + ST.lift + ST.curb, tone.curb), vert(i, gi + ST.lift + ST.curb, tone.curb), vert(o, go, tone.curb), vert(i, gi + ST.lift, tone.curb));
          }
          return;
        }
        const ahead = e ? row.t : scale(row.t, -1), left = e ? row.left : scale(row.left, -1);
        const ring = (x) => Array.from({ length: ARC + 1 }, (_, j) => {
          const a = Math.PI / 2 - j * Math.PI / ARC, p = norm(add(row.q, scale(add(scale(ahead, Math.cos(a)), scale(left, Math.sin(a))), x)));
          return { p, g: groundAt(p) };
        });
        const inner = ring(w.w), outer = ring(side), tone2 = (list, up, c) => list.map((o) => vert(o.p, o.g + ST.lift + up, c));
        const mid = vert(row.q, row.h, tone.street), rim = tone2(inner, 0, tone.street);
        for (let j = 0; j < ARC; j++) idx.push(mid, rim[j], rim[j + 1]);
        strip(tone2(outer, ST.curb, tone.walk), tone2(inner, ST.curb, tone.walk));
        strip(tone2(inner, 0, tone.curb), tone2(inner, ST.curb, tone.curb));
        strip(tone2(outer, ST.curb, tone.curb), outer.map((o) => vert(o.p, o.g, tone.curb)));
      });
    }
    // the squares: paved a little above the pavements so these run onto them, with a border of kerbstones and an edge
    // down to the street and the grass all round
    const RIM = 28;
    for (const sq of squares) {
      const [t, s] = frameAt(sq), top = ST.lift + ST.curb + ST.plazaLift;
      const ring = (x) => Array.from({ length: RIM + 1 }, (_, k) => { const a = k * TAU / RIM, p = norm(add(sq, add(scale(t, Math.cos(a) * x), scale(s, Math.sin(a) * x)))); return { p, g: groundAt(p) }; });
      const inner = ring(ST.plaza * ST.border), outer = ring(ST.plaza), mid = vert(sq, groundAt(sq) + top, tone.walk);
      const inTop = inner.map((o) => vert(o.p, o.g + top, tone.walk));
      for (let k = 0; k < RIM; k++) idx.push(mid, inTop[k], inTop[k + 1]);
      strip(inner.map((o) => vert(o.p, o.g + top, tone.curb)), outer.map((o) => vert(o.p, o.g + top, tone.curb)));
      strip(outer.map((o) => vert(o.p, o.g + top, tone.curb)), outer.map((o) => vert(o.p, o.g, tone.curb)));
    }
    // the cities: their streets one sheet of road over the whole grid with an edge down to the grass all round, and on
    // it each block a paved slab with a kerb round it
    const GRID = 0.012;                          // how finely the sheets follow the ground
    // a sheet laid square on the land by `at` (x ahead, y to the left): [x0, x1] by [y0, y1], `up` over the ground; its
    // rows of points
    const sheetOn = (at, x0, x1, y0, y1, up, c) => {
      const nu = Math.max(1, Math.ceil((x1 - x0) / GRID)), nv = Math.max(1, Math.ceil((y1 - y0) / GRID)), rows = [];
      for (let i = 0; i <= nu; i++) {
        const row = [];
        for (let j = 0; j <= nv; j++) { const p = at(x0 + (x1 - x0) * i / nu, y0 + (y1 - y0) * j / nv), g = groundAt(p); row.push({ p, g, v: vert(p, g + up, c) }); }
        rows.push(row);
      }
      for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[i].length; j++) quad(rows[i - 1][j].v, rows[i - 1][j - 1].v, rows[i][j].v, rows[i][j - 1].v);
      return rows;
    };
    // round a sheet's edge, a face from its top down to `down` above the ground under it
    const rim = (rows, up, down, c) => {
      const edge = [...rows[0], ...rows.slice(1).map((r) => r[r.length - 1]), ...rows[rows.length - 1].slice(0, -1).reverse(), ...rows.slice(1, -1).reverse().map((r) => r[0]), rows[0][0]];
      strip(edge.map((o) => vert(o.p, o.g + up, c)), edge.map((o) => vert(o.p, o.g + down, c)));
    };
    for (const cy of data.cities || []) {
      const at = (x, y) => norm(add(cy.c, add(scale(cy.f, x), scale(cy.left, y))));
      const sheet = (...a) => sheetOn(at, ...a);
      const road = sheet(-cy.X / 2, cy.X / 2, -cy.Y / 2, cy.Y / 2, ST.lift, tone.street);
      rim(road, ST.lift, 0, tone.curb);
      const hb = cy.B / 2;
      for (const [x, y] of cy.blocks) {
        const slab = sheet(x - hb, x + hb, y - hb, y + hb, ST.lift + ST.curb, tone.walk);
        rim(slab, ST.lift + ST.curb, ST.lift, tone.curb);
      }
    }
    // the airports (LIFE.airport): the runway, the taxiway and its links to it, and the apron, sheets side by side over
    // the land with an edge down to the grass; on them, painted, the runway's edges, its middle line, the bars at each
    // end and the aiming marks, and the yellow lines the planes taxi along to their stands
    const AP = LIFE.airport, LINE = 0.0008, PAINT = ST.lift + 0.0005;
    for (const ap of data.airports || []) {
      const at = (x, y) => norm(add(ap.c, add(scale(ap.f, x), scale(ap.left, y - ap.mid))));
      const lay = (x0, x1, y0, y1, c) => rim(sheetOn(at, x0, x1, y0, y1, ST.lift, c), ST.lift, 0, tone.curb);
      const paint = (x0, x1, y0, y1, c) => sheetOn(at, x0, x1, y0, y1, PAINT, c);
      const L2 = AP.len / 2, hw = AP.half, ty = AP.taxiAt, t = AP.taxi, ay0 = ty + t, ay1 = ay0 + AP.apron[1], A = AP.apron[0];
      const tx0 = Math.min(...AP.links) - t, tx1 = Math.max(...AP.links) + t;
      lay(-L2, L2, -hw, hw, tone.runway);
      for (const lx of AP.links) lay(lx - t, lx + t, hw, ty - t, tone.street);
      lay(tx0, tx1, ty - t, ty + t, tone.street);
      lay(-A, A, ay0, ay1, tone.apron);
      for (const s of [1, -1]) {
        paint(-L2 + 0.006, L2 - 0.006, s > 0 ? hw - 0.0042 : -hw + 0.0022, s > 0 ? hw - 0.0022 : -hw + 0.0042, tone.paint);   // the edges
        for (let k = 0; k < 6; k++) {                                                    // the bars at each end
          const y = -hw + 0.008 + k * (2 * hw - 0.016) / 5;
          paint(s * L2 - (s > 0 ? 0.036 : -0.012), s * L2 - (s > 0 ? 0.012 : -0.036), y - 0.0024, y + 0.0024, tone.paint);
        }
        const ax = s * (L2 - 0.08);                                                      // the aiming marks
        for (const sy of [1, -1]) paint(ax - 0.016, ax + 0.016, sy > 0 ? 0.007 : -0.014, sy > 0 ? 0.014 : -0.007, tone.paint);
      }
      for (let x = -L2 + 0.055; x + 0.02 <= L2 - 0.055; x += 0.034) paint(x, x + 0.02, -LINE, LINE, tone.paint);   // the middle line
      paint(tx0 + t, tx1 - t, ty - LINE, ty + LINE, tone.taxiLine);                     // along the taxiway
      for (const lx of AP.links) paint(lx - LINE, lx + LINE, hw + 0.004, ty - LINE, tone.taxiLine);
      for (const sx of AP.stands) {                                                     // in to each stand, and its stop bar
        paint(sx - LINE, sx + LINE, ay0, ay0 + 0.1, tone.taxiLine);
        paint(sx - 0.012, sx + 0.012, ay0 + 0.1, ay0 + 0.1025, tone.taxiLine);
      }
    }
    if (idx.length) {
      const g = mine(new T3.BufferGeometry());
      g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new T3.Float32BufferAttribute(colr, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      paving = shadowed(new T3.Mesh(g, pavingMat), false, true);
      paving.frustumCulled = false;
      world.add(paving);
    }
  }
  function layFields(data, side) {             // the fields: a grid over each, its crop in rows along it, its edges a little darker
    if (farmland) { world.remove(farmland); drop(farmland.geometry); }
    farmland = null;
    const fp = [], fc = [], fr = [], fi = [], ff = [], fs = [], spans = [], NU = 7, NV = 5, rows = LIFE.field.rows;
    for (const f of data.fields) {
      const left = norm(cross(f.p, f.f)), base = fp.length / 3, tint = (f.paddy ? tone.paddy : tone.crops)[f.crop], vary = 0.94 + f.o * 0.1, mark = side ? side(f) : 0;
      spans.push([f, base, (NU + 1) * (NV + 1)]);
      for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
        const u = i / NU * 2 - 1, v = j / NV * 2 - 1, p = norm(add(f.p, add(scale(f.f, u * f.a), scale(left, v * f.b)))), r = R + groundAt(p) + LIFE.field.lift;
        fp.push(p[0] * r, p[1] * r, p[2] * r);
        fc.push(tint[0] * vary, tint[1] * vary, tint[2] * vary);
        fr.push((v + 1) / 2 * rows, Math.min(1 - Math.abs(u), 1 - Math.abs(v)));
        ff.push(f.p[0] * r, f.p[1] * r, f.p[2] * r);
        fs.push(mark);
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const a = base + i * (NV + 1) + j, b = a + NV + 1;
        fi.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    if (fi.length) {
      const g = mine(new T3.BufferGeometry());
      g.setAttribute('position', new T3.Float32BufferAttribute(fp, 3));
      g.setAttribute('color', new T3.Float32BufferAttribute(fc, 3));
      g.setAttribute('aRow', new T3.Float32BufferAttribute(fr, 2));
      g.setAttribute('aFoot', new T3.Float32BufferAttribute(ff, 3));
      g.setAttribute('aSide', new T3.Float32BufferAttribute(fs, 1));
      g.setIndex(fi);
      g.computeVertexNormals();
      farmland = shadowed(new T3.Mesh(g, fieldMat), false, true);
      farmland.userData.spans = spans;
      farmland.frustumCulled = false;
      world.add(farmland);
    }
  }

  /* life: herds that graze and run from cars, people strolling, boats on their rounds, tractors in the fields */
  let life = null;
  const herdLife = new WeakMap();              // each herd's animals, as they are now, kept while the herd is kept
  const crowd = { herds: [], walkers: [], boats: [], tractors: [], meshes: {} };
  function walkerMesh(g, n) {
    const geom = g.clone(), mesh = new T3.InstancedMesh(geom, mat.walker, n);
    geom.setAttribute('aGait', new T3.InstancedBufferAttribute(new Float32Array(n), 1));
    geom.setAttribute('aStep', new T3.InstancedBufferAttribute(new Float32Array(n), 1));
    geom.setAttribute('aAlt', new T3.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3));
    for (let i = 0; i < n; i++) mesh.setColorAt(i, col(SCENE.base));
    mesh.frustumCulled = false;
    return shadowed(mesh, false, true);
  }
  function makeLife(data) {
    if (life) { world.remove(life); Object.values(crowd.meshes).forEach((m) => { m.geometry.dispose(); m.dispose(); }); }
    life = new T3.Group();
    crowd.meshes = {}; crowd.herds = []; crowd.walkers = []; crowd.boats = []; crowd.tractors = []; crowd.pods = []; crowd.trains = []; crowd.rovers = [];
    const counts = {};
    for (const h of data.herds) counts[h.kind] = (counts[h.kind] || 0) + h.n;
    const slot = {};
    for (const kind in counts) { crowd.meshes[kind] = walkerMesh(geo[kind], counts[kind]); slot[kind] = 0; life.add(crowd.meshes[kind]); }
    for (const h of data.herds) {
      let herd = herdLife.get(h);
      if (!herd) {
        const r = mulberry32(h.seed);
        herd = Array.from({ length: h.n }, () => {
          const p = norm(add(h.spots[Math.floor(r() * h.spots.length)], scale(unit3(r), LIFE.spread)));
          return { p, f: turnTo3(p, unit3(r)), from: p, to: p, t: 0, dur: 1, hs: null, h: groundAt(p), wait: r() * 4, run: false, gait: 0, step: r() * 9, r };
        });
        herdLife.set(h, herd);
      } else for (const a of herd) { a.h = groundAt(a.p); a.hs = null; a.to = a.from = a.p; a.wait = Math.max(a.wait, 0.2); }
      crowd.herds.push({ h, animals: herd, at: slot[h.kind] });
      slot[h.kind] += h.n;
    }
    // people: each street's walk worked out once, with its heights: up one pavement, round the far end, back down the
    // other and round the near end (across the street where an end has no pavement round it)
    let nPeople = 0;
    for (const w of data.ways) {
      if (!w.people.length) continue;
      const fr = wayFrames(w), off = w.w + w.walk * 0.45, n = w.pts.length, pts = [];
      const sideOf = (k, sgn) => { const { q, left } = fr.at(fr.arc[k]); return norm(add(q, scale(left, sgn * off))); };
      const round = (k, e) => {
        if (!w.ends || w.ends[e] !== 'cap') return;
        const { q, t, left } = fr.at(fr.arc[k]), ahead = e ? t : scale(t, -1), lf = e ? left : scale(left, -1);
        for (let j = 1; j < 6; j++) { const a = Math.PI / 2 - j * Math.PI / 6; pts.push(norm(add(q, scale(add(scale(ahead, Math.cos(a)), scale(lf, Math.sin(a))), off)))); }
      };
      for (let k = 0; k < n; k++) pts.push(sideOf(k, 1));
      round(n - 1, 1);
      for (let k = n - 1; k >= 0; k--) pts.push(sideOf(k, -1));
      round(0, 0);
      pts.push(pts[0]);
      const hs = pts.map((p) => groundAt(p) + LIFE.street.lift + LIFE.street.curb), cum = [0];
      for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.acos(Math.min(1, dot(pts[k - 1], pts[k]))));
      const line = { pts, hs, cum, len: cum[cum.length - 1] };
      for (const pr of w.people) crowd.walkers.push({ pr, line, i: nPeople++ });
    }
    if (nPeople) {
      const mesh = walkerMesh(geo.person, nPeople), alt = mesh.geometry.attributes.aAlt;
      for (const wk of crowd.walkers) { mesh.setColorAt(wk.i, tone.cloth[wk.pr.c]); alt.setXYZ(wk.i, ...tone.skin[wk.pr.k]); }
      crowd.meshes.person = mesh; life.add(mesh);
    }
    // boats
    const byKind = { sail: [], motor: [] };
    for (const b of data.boats) byKind[b.kind].push(b);
    for (const kind of ['sail', 'motor']) {
      const list = byKind[kind];
      if (!list.length) continue;
      const mesh = shadowed(new T3.InstancedMesh(geo[kind + 'Boat'], mat.scenery, list.length), true, false);
      mesh.frustumCulled = false;
      list.forEach((b, i) => { mesh.setColorAt(i, tone.hull[Math.floor(b.o * tone.hull.length) % tone.hull.length]); crowd.boats.push({ b, mesh, i, frame: frameAt(b.p), wake: Math.random() }); });
      crowd.meshes[kind + 'Boat'] = mesh; life.add(mesh);
    }
    // dolphins: each of a pod a little behind and beside the one before, with leaps of its own
    const nDolphins = data.pods.reduce((n, d) => n + d.n, 0);
    if (nDolphins) {
      const mesh = shadowed(new T3.InstancedMesh(geo.dolphin, mat.scenery, nDolphins), true, false);
      mesh.frustumCulled = false;
      let i = 0;
      for (const d of data.pods) {
        const frame = frameAt(d.p), r = mulberry32(Math.floor(d.o * 1e9));
        for (let k = 0; k < d.n; k++, i++) {
          mesh.setColorAt(i, col(SCENE.base));
          crowd.pods.push({ d, i, frame, lag: k * LIFE.pod.behind / Math.sin(d.rho), side: (k % 2 ? 1 : -1) * 0.0035 * Math.ceil(k / 2),
            gap: LIFE.pod.gap[0] + r() * (LIFE.pod.gap[1] - LIFE.pod.gap[0]), off: r() * 10, up: false });
        }
      }
      crowd.meshes.dolphin = mesh; life.add(mesh);
    }
    // tractors
    const fieldsWorked = data.fields.filter((f) => f.tractor);
    if (fieldsWorked.length) {
      const mesh = shadowed(new T3.InstancedMesh(geo.tractor, mat.scenery, fieldsWorked.length), true, false);
      mesh.frustumCulled = false;
      fieldsWorked.forEach((f, i) => { mesh.setColorAt(i, col(SCENE.base)); crowd.tractors.push({ f, i, left: norm(cross(f.p, f.f)), dust: 0 }); });
      crowd.meshes.tractor = mesh; life.add(mesh);
    }
    // the Moon: a train on the monorail, to and fro between its stations; a rover up and down each site's track
    if (data.lunar) for (const [kind, name, ways] of [['train', 'moonTrain', data.ways.filter((w) => w.kind === 'rail')], ['rover', 'moonRover', data.ways.filter((w) => w.kind === 'lane')]]) {
      if (!ways.length) continue;
      const mesh = shadowed(new T3.InstancedMesh(geo[name], mat.scenery, ways.length), true, false);
      mesh.frustumCulled = false;
      ways.forEach((w, i) => { mesh.setColorAt(i, col(SCENE.base)); crowd[kind + 's'].push({ w, i, fr: wayFrames(w), dust: 0 }); });
      crowd.meshes[name] = mesh; life.add(mesh);
    }
    world.add(life);
    lifeFrame(0, true);
  }
  const unit3 = (r) => { const y = r() * 2 - 1, a = r() * TAU, c = Math.sqrt(1 - y * y); return [c * Math.cos(a), y, c * Math.sin(a)]; };
  const turnTo3 = (p, f) => norm(sub(f, scale(p, dot(f, p))));

  // One animal: rests, walks to another of its herd's places, or runs from a car.
  function pickWay(a, h, to, run) {
    const H = LIFE.herd[h.kind];
    a.from = a.p; a.to = to; a.t = 0; a.run = run;
    const ang = Math.acos(clamp(dot(a.from, to), -1, 1));
    a.dur = Math.max(0.3, ang / (run ? H.run : H.walk));
    a.hs = [0, 1, 2, 3, 4].map((k) => groundAt(norm(lerp(a.from, to, k / 4))));
  }
  const cosFlee = Math.cos(LIFE.flee);
  const carsNow = [{ obj: playerCar, last: new T3.Vector3(), p: [0, 0, 0], moving: false }].concat(rivalCars.map((obj) => ({ obj, last: new T3.Vector3(), p: [0, 0, 0], moving: false })));
  const camG = new T3.Vector3(), qG = new T3.Quaternion(), wk3 = new T3.Vector3(), up3 = new T3.Vector3(), fw3 = new T3.Vector3(), mq = new T3.Quaternion(), roll3 = new T3.Quaternion();
  const AXZ = new T3.Vector3(0, 0, 1), AXX = new T3.Vector3(1, 0, 0);
  function lifeFrame(dt, all) {
    if (!life || !cur) return;
    const t = seaTime.value;
    camG.copy(camera.position).applyQuaternion(qG.copy(globe.quaternion).invert()).normalize();
    const seen = (p, margin = -0.25) => all || p[0] * camG.x + p[1] * camG.y + p[2] * camG.z > margin;
    for (const c of carsNow) {
      const o = c.obj.position;
      c.moving = c.obj.visible && dt > 0 && o.distanceTo(c.last) > dt * 0.02;
      c.last.copy(o);
      const l = o.length() || 1;
      c.p[0] = o.x / l; c.p[1] = o.y / l; c.p[2] = o.z / l;
    }
    // animals
    for (const hd of crowd.herds) {
      const { h, animals } = hd, mesh = crowd.meshes[h.kind], H = LIFE.herd[h.kind], size = H.size;
      if (!seen(h.home)) continue;
      const gait = mesh.geometry.attributes.aGait, step = mesh.geometry.attributes.aStep;
      animals.forEach((a, k) => {
        if (dt > 0) {
          if (!a.run) for (const c of carsNow) {
            if (!c.moving || dot(a.p, c.p) < cosFlee) continue;
            let best = null, far = 2;
            for (const s of h.spots) { const d = dot(s, c.p); if (d < far) { far = d; best = s; } }
            if (best) { pickWay(a, h, norm(add(best, scale(unit3(a.r), LIFE.spread))), true); a.wait = 0; }
            break;
          }
          if (a.wait > 0) {
            a.wait -= dt;
            a.gait = Math.max(0, a.gait - dt * 5);
            if (a.wait <= 0) pickWay(a, h, norm(add(h.spots[Math.floor(a.r() * h.spots.length)], scale(unit3(a.r), LIFE.spread))), false);
          } else {
            a.t += dt;
            const k1 = Math.min(1, a.t / a.dur), x = k1 * 4, i = Math.min(3, Math.floor(x));
            a.p = norm(lerp(a.from, a.to, k1));
            a.h = a.hs ? a.hs[i] + (a.hs[i + 1] - a.hs[i]) * (x - i) : a.h;
            a.gait = Math.min(1, a.gait + dt * 5);
            a.step += dt * (a.run ? 24 : 11) * (h.kind === 'astro' ? 0.55 : 1);
            const want = sub(a.to, a.from);
            if (want[0] * want[0] + want[1] * want[1] + want[2] * want[2] > 1e-10) a.f = turnTo3(a.p, norm(lerp(a.f, turnTo3(a.p, norm(want)), 1 - Math.exp(-dt * 9))));
            if (k1 >= 1) { a.run = false; a.wait = H.rest[0] + a.r() * (H.rest[1] - H.rest[0]); }
          }
        }
        a.f = turnTo3(a.p, a.f);
        const hop = h.kind === 'rabbit' ? Math.abs(Math.sin(a.step * 0.5)) * 0.005 * a.gait : h.kind === 'astro' ? Math.abs(Math.sin(a.step * 0.5)) * 0.006 * a.gait   // (bounding along in the low gravity)
          : Math.abs(Math.cos(a.step)) * 0.0006 * a.gait;
        basisQuat(a.p, a.f, mq);
        mesh.setMatrixAt(hd.at + k, m4.compose(wk3.set(a.p[0], a.p[1], a.p[2]).multiplyScalar(R + a.h - 0.0006 + hop), mq, s3.setScalar(Math.max(1e-4, size * grownTo(h.o) * drowned(a.p)))));
        gait.setX(hd.at + k, h.kind === 'rabbit' ? 0 : a.gait * (a.run ? 1 : 0.7));
        step.setX(hd.at + k, a.step);
      });
      mesh.instanceMatrix.needsUpdate = gait.needsUpdate = step.needsUpdate = true;
    }
    // people
    const folk = crowd.meshes.person;
    if (folk) {
      const gait = folk.geometry.attributes.aGait, step = folk.geometry.attributes.aStep;
      for (const wk of crowd.walkers) {
        const { pr, line } = wk;
        if (!seen(line.pts[0])) continue;
        const run = t * pr.speed + pr.phase, len = Math.max(0.01, line.len), back = pr.side < 0;
        let s = run % len;
        if (back) s = len - s;
        let i = 0;
        while (i < line.cum.length - 2 && line.cum[i + 1] < s) i++;
        const span = line.cum[i + 1] - line.cum[i] || 1, x = clamp((s - line.cum[i]) / span, 0, 1);
        const p = norm(lerp(line.pts[i], line.pts[i + 1], x)), hh = line.hs[i] + (line.hs[i + 1] - line.hs[i]) * x;
        const f = turnTo3(p, scale(sub(line.pts[i + 1], line.pts[i]), back ? -1 : 1));
        basisQuat(p, f, mq);
        folk.setMatrixAt(wk.i, m4.compose(wk3.set(p[0], p[1], p[2]).multiplyScalar(R + hh + Math.abs(Math.sin(run / LIFE.walker.stride)) * LIFE.walker.bob), mq, s3.setScalar(Math.max(1e-4, grownTo(pr.phase % 1) * drowned(p)))));
        gait.setX(wk.i, 1); step.setX(wk.i, run / LIFE.walker.stride);
      }
      folk.instanceMatrix.needsUpdate = gait.needsUpdate = step.needsUpdate = true;
    }
    // boats: round their courses, riding the swell; a wake behind them
    for (const bt of crowd.boats) {
      const { b, mesh } = bt, [e1, e2] = bt.frame, a = b.phase + b.dir * b.w * t, c = Math.cos(b.rho), s = Math.sin(b.rho);
      if (!seen(b.p)) continue;
      const ring = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a))), p = norm(add(scale(b.p, c), scale(ring, s)));
      const f = turnTo3(p, scale(add(scale(e1, -Math.sin(a)), scale(e2, Math.cos(a))), b.dir));
      const lift = swellAt(p, t) * calmAt(0.05) + surgeHeight(p, t);
      basisQuat(p, f, mq);
      mq.multiply(roll3.setFromAxisAngle(AXZ, Math.sin(t * 1.6 + b.phase) * 0.07 + b.dir * 0.05)).multiply(q3.setFromAxisAngle(AXX, Math.sin(t * 1.1 + b.phase * 2) * 0.05 - surgeHeight(p, t) * 25));
      mesh.setMatrixAt(bt.i, m4.compose(wk3.set(p[0], p[1], p[2]).multiplyScalar(R + SEA - 0.002 + lift), mq, s3.setScalar(b.s * grownTo(b.o))));
      mesh.instanceMatrix.needsUpdate = true;
      bt.wake -= dt;
      if (bt.wake < 0 && dt > 0 && seen(b.p, 0.1) && grown.value >= 1) {
        bt.wake = LIFE.wake.every[b.kind];
        const back = R + SEA + lift + 0.002, sx = p[0] - f[0] * LIFE.wake.stern * b.s, sy = p[1] - f[1] * LIFE.wake.stern * b.s, sz = p[2] - f[2] * LIFE.wake.stern * b.s, l = Math.hypot(sx, sy, sz);
        emit([sx / l * back, sy / l * back, sz / l * back], [jitter(0.004), jitter(0.004), jitter(0.004)], SMOKE, LIFE.wake.size[b.kind] * b.s, 1.6, 1.4, 0, 0.6);
      }
    }
    // dolphins: round their pod's circle with the fin just showing; one by one they leap clear and splash back in
    const pod = crowd.meshes.dolphin, P = LIFE.pod;
    if (pod) {
      for (const dl of crowd.pods) {
        const { d } = dl, [e1, e2] = dl.frame;
        if (!seen(d.p)) continue;
        const rho = d.rho + dl.side, a = d.phase + d.dir * (d.w * t - dl.lag), c = Math.cos(rho), s = Math.sin(rho);
        const ring = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a))), p = norm(add(scale(d.p, c), scale(ring, s)));
        const f = turnTo3(p, scale(add(scale(e1, -Math.sin(a)), scale(e2, Math.cos(a))), d.dir));
        const run = d.w * Math.sin(d.rho) * R * P.leap, rise = P.high + P.under;   // how far a leap carries it, and how high it climbs
        const u = (t + dl.off) % (P.leap + dl.gap), up = u < P.leap;
        let y, pitch;
        if (up) { const x = u / P.leap; y = -P.under + rise * Math.sin(Math.PI * x); pitch = -Math.atan(rise * Math.PI * Math.cos(Math.PI * x) / run); }
        else { const x = Math.min(1, (u - P.leap) / P.dive); y = -P.under - P.deep * Math.sin(Math.PI * x); pitch = 0.5 * Math.sin(TAU * x); }
        const lift = swellAt(p, t) * calmAt(0.05) + surgeHeight(p, t), top = R + SEA + lift;
        basisQuat(p, f, mq);
        mq.multiply(roll3.setFromAxisAngle(AXX, pitch));
        pod.setMatrixAt(dl.i, m4.compose(wk3.set(p[0], p[1], p[2]).multiplyScalar(top + y), mq, s3.setScalar(P.size * grownTo(d.o))));
        if (up !== dl.up && dt > 0 && seen(d.p, 0.1) && grown.value >= 1) {   // a splash as it leaves the water, and as it goes back in
          const at = [p[0] * top, p[1] * top, p[2] * top];
          emit(at, [0, 0, 0], SMOKE, 0.007, 0.9, 1.2, 0, 0.55);
          for (let j = 0; j < 5; j++) {
            const v = 0.06 + Math.random() * 0.03;
            emit(at, [p[0] * v + jitter(0.012), p[1] * v + jitter(0.012), p[2] * v + jitter(0.012)], SMOKE, 0.0035, 0.5, 0.5, 0.8, 0.85);
          }
        }
        dl.up = up;
      }
      pod.instanceMatrix.needsUpdate = true;
    }
    // tractors: up and down their field, row by row
    const tr = crowd.meshes.tractor;
    if (tr) {
      for (const tk of crowd.tractors) {
        const { f, left } = tk, rows = LIFE.field.rows, len = f.a * 1.7, all2 = rows * len;
        if (!seen(f.p)) continue;
        const run = (t * f.tractor.speed + f.tractor.phase) % (2 * all2), back = run > all2, s = back ? 2 * all2 - run : run;
        const row = Math.min(rows - 1, Math.floor(s / len)), u = (s - row * len) / len, dirRow = row % 2 ? -1 : 1;
        const x = (dirRow > 0 ? u : 1 - u) * 2 - 1, v = ((row + 0.5) / rows) * 2 - 1;
        const p = norm(add(f.p, add(scale(f.f, x * f.a * 0.85), scale(left, v * f.b * 0.9))));
        const head = turnTo3(p, scale(f.f, dirRow * (back ? -1 : 1)));
        basisQuat(p, head, mq);
        tr.setMatrixAt(tk.i, m4.compose(wk3.set(p[0], p[1], p[2]).multiplyScalar(R + groundAt(p) + LIFE.field.lift), mq, s3.setScalar(LIFE.tractor.size * grownTo(f.o))));
        tk.dust -= dt;
        if (tk.dust < 0 && dt > 0 && seen(f.p, 0.1) && grown.value >= 1) {
          tk.dust = LIFE.tractor.dust;
          const r2 = R + groundAt(p) + LIFE.tractor.dustAt;
          emit([p[0] * r2 - head[0] * 0.006, p[1] * r2 - head[1] * 0.006, p[2] * r2 - head[2] * 0.006], [p[0] * 0.02, p[1] * 0.02, p[2] * 0.02], SMOKE, 0.01, 1.2, 1.5, 0, 0.35);
        }
      }
      tr.instanceMatrix.needsUpdate = true;
    }
    // the Moon's train: waits at a station, speeds up, runs the beam and slows into the other; its nose the way it goes
    const MT = MOON.train, ease = (x) => x * x * (3 - 2 * x);
    const shuttle = (fr, from, to, speed, wait, phase) => {   // to and fro between two places along a way, a wait at each end
      const run = Math.max(1e-4, to - from), ride = run / speed, cyc = 2 * (ride + wait), u = (t + phase * cyc) % cyc;
      if (u < wait) return { s: from, dir: 1, go: false };
      if (u < wait + ride) return { s: from + ease((u - wait) / ride) * run, dir: 1, go: true };
      if (u < 2 * wait + ride) return { s: to, dir: -1, go: false };
      return { s: to - ease((u - 2 * wait - ride) / ride) * run, dir: -1, go: true };
    };
    const train = crowd.meshes.moonTrain;
    if (train) {
      for (const tn of crowd.trains) {
        const { w, fr } = tn, stop = MT.stop;
        if (!seen(w.pts[0]) && !seen(w.pts[w.pts.length - 1])) continue;
        const at = shuttle(fr, stop, fr.len - stop, MT.speed, MT.wait, w.o), { q, t: tg } = fr.at(at.s);
        basisQuat(q, scale(tg, at.dir), mq);
        train.setMatrixAt(tn.i, m4.compose(wk3.set(q[0], q[1], q[2]).multiplyScalar(R + w.top - 0.002 + 0.006), mq, s3.setScalar(grownTo(w.o))));
      }
      train.instanceMatrix.needsUpdate = true;
    }
    // the rovers: out along their track to the road and back, a stop at each end, dust kicked up behind
    const rover = crowd.meshes.moonRover;
    if (rover) {
      for (const rv of crowd.rovers) {
        const { w, fr } = rv;
        if (!seen(w.pts[0])) continue;
        const at = shuttle(fr, 0.004, Math.max(0.005, fr.len - MOON.roverEnd), MOON.rover, MOON.roverWait, w.o), { q, t: tg } = fr.at(at.s), head = scale(tg, at.dir);
        basisQuat(q, head, mq);
        const gh = groundAt(q);
        rover.setMatrixAt(rv.i, m4.compose(wk3.set(q[0], q[1], q[2]).multiplyScalar(R + gh + LIFE.street.lift * 0.5 - 0.0005), mq, s3.setScalar(grownTo(w.o))));
        rv.dust -= dt;
        if (at.go && rv.dust < 0 && dt > 0 && seen(q, 0.1) && grown.value >= 1) {
          rv.dust = LIFE.tractor.dust;
          const r2 = R + gh + 0.004;
          emit([q[0] * r2 - head[0] * 0.012, q[1] * r2 - head[1] * 0.012, q[2] * r2 - head[2] * 0.012], [q[0] * 0.015, q[1] * 0.015, q[2] * 0.015], SMOKE, 0.008, 1, 1.2, 0, 0.3);
        }
      }
      rover.instanceMatrix.needsUpdate = true;
    }
  }
  const grownTo = (o) => Math.max(0.0001, grown.value >= 1 ? 1 : easeOutBack(clamp((grown.value - o * 0.6) / 0.4, 0, 1)));

  // The buildings' moving parts, lights and smoke, each frame.
  let blink = 0;
  const gq = new T3.Quaternion(), gp = new T3.Vector3(), gs = new T3.Vector3(), spin = new T3.Matrix4(), hang = new T3.Vector3();
  function worksFrame(dt) {
    if (!works) return;
    const t = seaTime.value;
    for (const tn of turning) {
      tn.items.forEach((it, i) => {
        const k = grownTo(it.o) * morphLeft(it.d);   // a mill's sails go down with the mill
        tn.mesh.setMatrixAt(i, m4.copy(it.base).multiply(spin.makeRotationZ(it.a0 + t * it.speed)).scale(gs.setScalar(k)));
      });
      tn.mesh.instanceMatrix.needsUpdate = true;
    }
    if (gondolas) {
      gondolas.userData.hubs.forEach((h, w) => {
        for (let k = 0; k < 8; k++) {
          const a = h.a0 + t * h.speed + k * TAU / 8;
          hang.set(Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0).applyMatrix4(h.base);
          h.base.decompose(gp, gq, gs);
          gondolas.setMatrixAt(w * 8 + k, m4.compose(hang, gq, gs.multiplyScalar(Math.max(1e-4, grownTo(h.o) * morphLeft(h.d)))));
        }
      });
      gondolas.instanceMatrix.needsUpdate = true;
    }
    blink += dt;
    mat.beacon.color.copy(col(SCENE.beacon)).multiplyScalar(blink % 1.4 < 0.35 ? 1.4 : 0.18);
    if (fireMesh) {
      fires.forEach((f, i) => fireMesh.setMatrixAt(i, m4.copy(f.m).scale(gs.set(0.9 + Math.random() * 0.25, (0.75 + Math.random() * 0.5) * Math.max(1e-4, grownTo(f.o) * morphLeft(f.d)), 0.9 + Math.random() * 0.25))));
      fireMesh.instanceMatrix.needsUpdate = true;
      mat.fire.opacity = 0.75 + Math.random() * 0.25;
    }
    if (sprayMesh) {
      sprays.forEach((s, i) => sprayMesh.setMatrixAt(i, m4.copy(s.m).scale(gs.set(1, (0.85 + 0.15 * Math.sin(t * 6 + i)) * grownTo(s.o) * morphLeft(s.d), 1))));
      sprayMesh.instanceMatrix.needsUpdate = true;
    }
    for (const bm of beams) bm.obj.rotation.y = t * bm.speed;
    if (morph && morph.sweep) {                  // what does not move goes too, as the front passes it
      if (beaconMesh) { beacons.forEach((b, i) => beaconMesh.setMatrixAt(i, m4.makeTranslation(b.x, b.y, b.z).scale(gs.setScalar(Math.max(1e-4, morphLeft(b.d)))))); beaconMesh.instanceMatrix.needsUpdate = true; }
      if (poolMesh) { poolMesh.userData.items.forEach((it, i) => poolMesh.setMatrixAt(i, m4.copy(it.m).scale(gs.setScalar(Math.max(1e-4, morphLeft(it.d)))))); poolMesh.instanceMatrix.needsUpdate = true; }
      for (const hl of held) hl.obj.scale.setScalar(Math.max(1e-4, morphLeft(hl.d)));
    }
    if (dt > 0 && !build) for (const sm of smokers) {
      if (t - sm.last < sm.every || !(sm.p[0] * camG.x + sm.p[1] * camG.y + sm.p[2] * camG.z > 0) || morphLeft(sm.d) < 0.5) continue;
      sm.last = t + Math.random() * sm.every * 0.3;
      const p = sm.p, w = cross(cur.pole, p);
      emit([sm.at.x, sm.at.y, sm.at.z], [p[0] * 0.03 + w[0] * 0.035, p[1] * 0.03 + w[1] * 0.035, p[2] * 0.03 + w[2] * 0.035], SMOKE, sm.size, sm.heavy ? 2.4 : 1.7, sm.heavy ? 2 : 1.6, 0, sm.heavy ? 0.5 : 0.4);
    }
  }

  // Now and then a surge rolls out over the sea from a point far out, on the side in view.
  let surgeNext = LIFE.surge.first;
  function surgeFrame() {
    const t = seaTime.value;
    if (t < surgeNext || !cur) return;
    surgeNext = t + LIFE.surge.every * (1 - LIFE.surge.jitter + Math.random() * 2 * LIFE.surge.jitter);
    for (let k = 0; k < 40; k++) {
      const p = norm(add([camG.x, camG.y, camG.z], [jitter(0.9), jitter(0.9), jitter(0.9)]));
      if (cur.terrainOf(cur.st, p).v < -0.25) { surgeFrom.value.set(p[0], p[1], p[2], t); return; }
    }
  }

  // Everything the land holds, made again from a state of the planet: a step at a time while racing.
  const stepCost = {};                         // for tests: what the last few rounds of each step of remaking the scenery took
  // After dark over the land: swarms of fireflies blinking at the woods' edge, and paper lanterns rising over Japan and
  // drifting on its waters.
  // Places are drawn at random over the planet (the same for the same planet) and kept where there is land, off the road.
  let nightFloats = null;
  function makeNight(data) {
    unhang(nightFloats); nightFloats = null;
    const { bugs, lanterns, colours } = AFTER_DARK, rnd = mulberry32(data.seed * 31 + 7), list = [];
    const bugC = col(colours.bug), lanC = col(colours.lantern), within = (r, f) => r[0] + (r[1] - r[0]) * f;
    const land = (p) => { const t = data.terrainOf(data.st, p); return t.water || t.d < HW + 0.03 ? null : t; };
    let swarms = 0, nl = 0, afloat = 0;
    for (let n = 0; n < 5000 && (swarms < bugs.swarms || nl < lanterns.n || afloat < lanterns.afloat); n++) {
      const y = rnd() * 2 - 1, phi = rnd() * TAU, c = Math.sqrt(1 - y * y), p = [c * Math.cos(phi), y, c * Math.sin(phi)];
      const t = data.terrainOf(data.st, p);
      if (t.water) {
        if (t.jp > AREA.japan && afloat < lanterns.afloat && t.d > HW + 0.03) { afloat++; list.push({ at: scale(p, R + SEA + 0.004), c: lanC, size: lanterns.float, phase: rnd(), kind: 3 }); }
        continue;
      }
      if (t.d < HW + 0.03) continue;
      if (t.jp > AREA.japan) {
        if (nl >= lanterns.n) continue;
        nl++; list.push({ at: scale(p, R + t.h + within(lanterns.high, rnd())), c: lanC, size: lanterns.size, phase: rnd(), kind: 2 });
        continue;
      }
      const woods = data.zoneOf(p).woods;
      if (swarms >= bugs.swarms || woods < LIFE.woods - 0.08 || woods > LIFE.woods + 0.05) continue;
      swarms++;
      const side = norm(cross(p, Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), on = cross(p, side);
      for (let k = Math.round(within(bugs.each, rnd())); k > 0; k--) {
        const a = rnd() * TAU, r = Math.sqrt(rnd()) * bugs.wide / R, q = norm(add(p, add(scale(side, Math.cos(a) * r), scale(on, Math.sin(a) * r)))), tq = land(q);
        if (tq) list.push({ at: scale(q, R + tq.h + within(bugs.high, rnd())), c: bugC, size: bugs.size, phase: rnd(), kind: 1 });
      }
    }
    if (!list.length) return;
    nightFloats = floats(list);
    world.add(nightFloats);
  }
  function sceneryJob(data) {
    const timed = (name, f) => () => { const t = performance.now(); f(); (stepCost[name] = stepCost[name] || []).push(+(performance.now() - t).toFixed(1)); if (stepCost[name].length > 6) stepCost[name].shift(); };
    return [timed('tones', () => tonesOf(data.biome)), ...builtSteps(data, 4).map((step, k) => timed('built' + k, step)), timed('plants', () => makePlants(data)),
      timed('works', () => makeWorks(data)), timed('paving', () => layPaving(data)), timed('fields', () => layFields(data)), timed('life', () => makeLife(data)), timed('night', () => makeNight(data)),
      timed('show', () => setScenery(grown.value))];
  }
  function makeScenery(data) { sceneryJob(data).forEach((step) => step()); }

  function layRoad(data) {                     // the road's own meshes, made again whenever the road changes (or its look)
    const dashes = [];
    if (TRACKS[trackKind].dashes) for (let i = 10; i < M - 12; i += 12) dashes.push([i, i + 5]);
    const dressed = dressRoad(data);
    const shapes = { kerb: kerbs(data), lane: strips(data, HW, 0.005, [[0, M]]), dash: strips(data, 0.002, 0.007, dashes), check: checker(data), dress: dressed.dress.g, marks: dressed.marks.g };
    if (!road) {
      road = {
        kerb: shadowed(new T3.Mesh(shapes.kerb, mat.kerb), false, true),
        lane: shadowed(new T3.Mesh(shapes.lane, mat.road), false, true),
        dash: shadowed(new T3.Mesh(shapes.dash, mat.line), false, true),
        check: shadowed(new T3.Mesh(shapes.check, mat.line), false, true),
        dress: shadowed(new T3.Mesh(shapes.dress, mat.kerb), true, true),   // the look's walls, stands and paint (TRACKS)
        marks: shadowed(new T3.Mesh(shapes.marks, mat.line), false, true)
      };
      road.dress.frustumCulled = road.marks.frustumCulled = false;
      world.add(road.kerb, road.lane, road.dash, road.check, road.dress, road.marks);
    } else for (const key in shapes) { drop(road[key].geometry); road[key].geometry = shapes[key]; }
    road.dashes = dashes;
    road.dressUpto = dressed.dress.upto; road.marksUpto = dressed.marks.upto; road.stands = dressed.stands; road.under = dressed.under;
    hideUnder();
    road.dress.visible = road.dressUpto[M] > 0; road.marks.visible = road.marksUpto[M] > 0;
    kerbLights(data);
    if (gate) { basisQuat(data.P[0], data.T[0], gate.quaternion); gate.position.copy(v3(data.P[0])).multiplyScalar(R); }
  }

  // The road's own lamps: a post beside the road every so often, on one side and then the other (none in a tunnel, on a
  // bridge, or where the ground beside the road is not at the road's own height), its arm out over the edge. After dark
  // each lights a pool on the road under it. In the road's order, so they come in with the road as it is laid.
  let kerbLit = null;
  const lampHead = new T3.Vector3(), lampUp = new T3.Vector3(0, 1, 0), lampArm = new T3.Quaternion(), lampSteel = col('#8d939c');
  function kerbLights(data) {
    if (kerbLit) { unhang(kerbLit.pools, true); unhang(kerbLit.beads); unhang(kerbLit.posts, true); }
    const K = AFTER_DARK.kerb, c = col(AFTER_DARK.colours.bead), at = [], spots = [];
    let side = 1;
    for (let i = K.every >> 1; i < M; i += K.every) {
      side = -side;
      if (data.tun[i] > 0.5) continue;
      const foot = norm(add(data.P[i], scale(data.B[i], side * (HW + K.out))));
      const g = ground ? groundAt(foot) : data.E[i];
      if (g < SEA + 0.002 || Math.abs(g - data.E[i]) > K.step) continue;
      at.push(i); spots.push([foot, g]);
    }
    const n = Math.max(1, at.length), list = [];
    const pools = new T3.InstancedMesh(geo.pool, poolMat, n), posts = shadowed(new T3.InstancedMesh(geo.lamp, mat.scenery, n), true, false);
    at.forEach((i, j) => {
      const [foot, g] = spots[j], P = data.P[i];
      // the arm (the model's +Z) turned to reach in over the road: whichever quarter turn brings its head nearer the middle
      let best = null;
      for (const turn of [Math.PI / 2, -Math.PI / 2]) {
        basisQuat(foot, data.T[i], q3).multiply(lampArm.setFromAxisAngle(lampUp, turn));
        m4.compose(foot3.set(foot[0], foot[1], foot[2]).multiplyScalar(R + g), q3, s3.setScalar(K.size));
        lampHead.set(0, 0.0278, 0.0062).applyMatrix4(m4);
        const d = lampHead.clone().normalize().distanceTo(v3(P));
        if (!best || d < best.d) best = { d, m: m4.clone(), head: lampHead.toArray() };
      }
      posts.setMatrixAt(j, best.m);
      posts.setColorAt(j, lampSteel);
      const q = norm(best.head), rr = R + 0.003 + data.E[i];   // its pool, on the road under the lamp
      pools.setMatrixAt(j, m4.compose(foot3.set(q[0], q[1], q[2]).multiplyScalar(rr + 0.0012), basisQuat(q, data.T[i], q3), s3.set(K.pool, 1, K.pool)));
      list.push({ at: best.head, c, size: K.bead, phase: 0, kind: 0 });
    });
    for (const m of [pools, posts]) m.count = at.length;
    if (posts.instanceColor) posts.instanceColor.needsUpdate = true;
    pools.frustumCulled = posts.frustumCulled = false; pools.renderOrder = 2;
    const beads = floats(list);
    world.add(posts, pools, beads);
    kerbLit = { pools, beads, posts, at };
  }

  function buildWorld(data) {
    const g = new T3.Group(), b = data.biome;
    world = g;
    makeGround(data);
    const land = shadowed(new T3.Mesh(ground.landG, mat.land), true, true), sea = shadowed(new T3.Mesh(ground.seaG, mat.water), false, true);
    land.frustumCulled = sea.frustumCulled = false;
    g.add(land, sea);
    // the Moon: no sea, a black sky with the stars out all day, and the Earth where an earth's moon would be
    space = !!data.lunar;
    stage.parentElement.classList.toggle('is-space', space);   // the page round it is space too (.frame.is-space)
    sea.visible = !space;
    skyU.uSpace.value = space ? 1 : 0;
    skyU.uNightLow.value.set(space ? MOON.sky[0] : SCENE.skyNight[0]); skyU.uNightHigh.value.set(space ? MOON.sky[1] : SCENE.skyNight[1]);
    moonBall.material.map = space ? earthMap : moonMap; moonBall.material.needsUpdate = true;
    haloDay.copy(col(b.sky)); halo.material.color.copy(haloDay);
    rimColor.value.copy(col(b.sky)); rimBase.copy(rimColor.value);
    mat.hull.color.copy(col(b.roof[0]));
    mat.flag.color.copy(col(b.roof[1]));
    SAND.c = rgb(b.sand);

    gate = new T3.Group();                      // the start and finish: only its line, painted on the road (no arch over it)
    g.add(gate);
    road = null;
    layRoad(data);

    cells = data.st.cells.map((_, c) => makeCell(data.st, c));
    cells.forEach((cl) => g.add(cl.group));
    scenery = built = works = paving = farmland = life = null; sets = [];
    makeScenery(data);

    movers = []; floaters = []; flock = [];     // (the planet's clouds, data.clouds, are not shown: the weather's cloud shadows stand for them)
    for (const bl of data.balloons) {          // hot-air balloons that drift with the wind and bob
      const pivot = new T3.Group(), tint = lin(b.roof[bl.c]);
      const balloon = shadowed(new T3.Mesh(mine(join([
        shade(new T3.SphereGeometry(0.03, 12, 9).scale(1, 1.14, 1).translate(0, 0.064, 0), 0.72, 1.08, tint),
        shade(new T3.CylinderGeometry(0.012, 0.006, 0.014, 8).translate(0, 0.026, 0), 0.8, 0.9, tint),
        shade(box(0.011, 0.009, 0.011, 0, 0.0045, 0), 0.8, 1, doorTint)
      ])), mat.scenery), true, false);
      balloon.scale.setScalar(bl.s);
      surfaceQuat(bl.at, 0, balloon.quaternion);
      pivot.add(balloon); g.add(pivot);
      movers.push({ obj: pivot, axis: v3(bl.axis), speed: bl.speed });
      floaters.push({ obj: balloon, pivot, at: v3(bl.at), alt: bl.alt, phase: bl.phase, lift: 0 });
    }
    for (const bd of data.flocks) {             // birds, circling in flocks
      const pivot = new T3.Group(), axis = v3(bd.axis), go = norm(cross(bd.axis, bd.at)), side = cross(bd.at, go);
      for (let k = 0; k < bd.n; k++) {
        const bird = new T3.Group(), at = norm(add(add(bd.at, scale(go, -0.0175 * k)), scale(side, 0.015 * ((k % 2) * 2 - 1) * Math.ceil(k / 2))));
        const wings = [1, -1].map((s) => { const w = new T3.Mesh(geo.wing, mat.bird); w.scale.x = s; bird.add(w); return w; });
        bird.position.copy(v3(at)).multiplyScalar(bd.alt);
        basisQuat(at, norm(cross(bd.axis, at)), bird.quaternion);
        pivot.add(bird);
        flock.push({ wings, phase: k * 1.7 + bd.alt * 40 });
      }
      g.add(pivot);
      movers.push({ obj: pivot, axis, speed: bd.speed });
    }
    props = []; rockers = [];
    for (const pl of data.planes || [data.plane]) {   // little planes on rounds of their own, propellers turning, lights on their wings; an airliner over them all
      const pivot = new T3.Group(), craft = new T3.Group(), axis = v3(pl.axis), jet = pl.kind === 'jet', sat = pl.kind === 'sat';
      craft.add(shadowed(new T3.Mesh(sat ? geo.satellite : jet ? geo.jet : geo.plane[pl.c || 0], mat.scenery), !sat, false));   // (a satellite's shadow, so far up, is no more than a smudge)
      if (sat) {                                // (the Moon's satellites: a light on the end of the aerial, no wings to rock)
        const tip = new T3.Mesh(geo.beacon, mat.beacon);
        tip.position.set(0, 0.0115, 0); craft.add(tip);
      } else {
        const tipR = new T3.Mesh(geo.beacon, mat.beacon), tipL = new T3.Mesh(geo.beacon, mat.lamp), span = 0.027;
        tipR.position.set(span, jet ? -0.0009 : 0.0006, jet ? -0.0095 : 0.004); tipL.position.set(-span, tipR.position.y, tipR.position.z);
        craft.add(tipR, tipL);
      }
      if (sat) { /* no trail, no propeller */ } else if (jet) {                                // a vapour trail that follows it round
        for (let k = 1; k <= 12; k++) {
          const puff = shadowed(new T3.Mesh(geo.puff, mat.cloud), false, false);
          puff.position.set(0, 0, -0.03 - k * 0.0075); puff.scale.setScalar(0.028 * (1 - k / 15));
          craft.add(puff);
        }
      } else {
        const prop = new T3.Mesh(geo.propeller, mat.scenery);
        prop.position.z = 0.0255;
        craft.add(prop); props.push(prop);
      }
      craft.position.copy(v3(pl.at)).multiplyScalar(pl.alt);
      basisQuat(pl.at, norm(cross(pl.axis, pl.at)), craft.quaternion);
      if (!jet && !sat) rockers.push({ craft, level: craft.quaternion.clone(), phase: pl.alt * 37 });   // level over the land, its wings rocking a little
      craft.scale.setScalar(jet ? SKY_CRAFT.jet : SKY_CRAFT.prop);   // at its true size against the car
      pivot.add(craft); g.add(pivot);
      movers.push({ obj: pivot, axis, speed: pl.speed, plane: pl });
    }
    liftFloaters(0);                            // in place, as made: their rounds are clear of the land

    const palette = b.dust.map(rgb);
    for (const d of dust) {
      for (let i = 0; i < d.n; i++) d.a.col.set(palette[i % palette.length], i * 3);
      d.g.attributes.aColor.needsUpdate = true;
    }
    return g;
  }

  // Balloons bob; birds beat their wings; the rest of the living world moves in lifeFrame and worksFrame.
  const fw = new T3.Vector3();
  function liftFloaters(dt) {
    for (const f of floaters) {                 // a balloon over land the AI has raised since climbs to clear it
      fw.copy(f.at).applyQuaternion(f.pivot.quaternion);
      const need = Math.max(0, R + cur.terrainOf(cur.st, [fw.x, fw.y, fw.z]).h + 0.03 - f.alt);
      f.lift += (need - f.lift) * (1 - Math.exp(-dt * 1.5));
      f.obj.position.copy(f.at).multiplyScalar(f.alt + f.lift + Math.sin(seaTime.value * 0.9 + f.phase) * 0.006);
    }
  }
  const padGlow = col(SCENE.pad);
  function blow(dt) {                          // everything the wind moves, and all that lives on the planet
    for (const m of movers) m.obj.rotateOnAxis(m.axis, m.speed * dt);
    seaTime.value += dt;
    liftFloaters(dt);
    for (const f of flock) { const a = 0.2 + 0.55 * Math.sin(seaTime.value * 9 + f.phase); f.wings[0].rotation.z = a; f.wings[1].rotation.z = -a; }
    for (const prop of props) prop.rotation.z += dt * 40;
    for (const k of rockers) { k.craft.quaternion.copy(k.level); k.craft.rotateZ(Math.sin(seaTime.value * 1.1 + k.phase) * 0.09); }
    mat.pad.color.copy(padGlow).multiplyScalar(0.78 + 0.22 * Math.sin(seaTime.value * 7));
    lifeFrame(dt, false);
    worksFrame(dt);
    surgeFrame();
  }

  // How much of the road is laid (0..M samples), and how big each piece of scenery is.
  let roadU = M;
  function setRoad(u) {
    const segs = Math.floor(clamp(u, 0, M));
    road.kerb.geometry.setDrawRange(0, segs * 6);
    road.lane.geometry.setDrawRange(0, segs * 6);
    let n = 0;
    for (const [from, to] of road.dashes) { if (from >= segs) break; n += Math.min(to - from, segs - from) * 6; }
    road.dash.geometry.setDrawRange(0, n);
    road.dress.geometry.setDrawRange(0, road.dressUpto[segs]); road.marks.geometry.setDrawRange(0, road.marksUpto[segs]);
    roadU = u;
    if (kerbLit) {
      let k = 0;
      while (k < kerbLit.at.length && kerbLit.at[k] < segs) k++;
      kerbLit.pools.count = kerbLit.posts.count = k; kerbLit.beads.geometry.setDrawRange(0, k);
    }
    for (const cl of cells) for (const br of cl.bridges) br.objs.forEach((o) => { o.visible = segs >= M || segs > br.at + 4; });
  }
  function setScenery(k) {                     // k runs from 0 (nothing yet) to 1 (all grown); each piece grows in its turn
    grown.value = k;
    const sizeOf = (o) => (k >= 1 ? 1 : Math.max(0.0001, easeOutBack(clamp((k - o * 0.6) / 0.4, 0, 1))));
    for (const set of sets) {
      set.items.forEach((it, i) => {
        tm.copy(it.m).scale(ts.setScalar(it.gone || it.under ? 1e-4 : sizeOf(it.o)));   // gone: broken by a disaster
        set.mesh.setMatrixAt(i, tm);
      });
      set.mesh.instanceMatrix.needsUpdate = true;
    }
    if (built) built.castShadow = k >= 1;                                       // the shadows come once all stands
    for (const obj of [life, works, paving, farmland, nightFloats]) if (obj) obj.visible = k > 0.02;
    for (const cl of cells) cl.late.forEach((o) => { o.visible = sizeOf(cl.o) > 0.5; });
    lifeFrame(0, true);
    worksFrame(0);
  }

  // A pose with the loop tilted toward the camera and the given point of the road at the front.
  const aW = new T3.Vector3(0, Math.cos(TILT), Math.sin(TILT)), fW = new T3.Vector3(0, -Math.sin(TILT), Math.cos(TILT));
  const qW = new T3.Quaternion().setFromRotationMatrix(new T3.Matrix4().makeBasis(aW, fW, new T3.Vector3().crossVectors(aW, fW)));
  const sL = new T3.Vector3(), lL = new T3.Vector3(), qL = new T3.Quaternion(), pm = new T3.Matrix4();
  function poseAt(p, out) {
    sL.set(p[0], p[1], p[2]);
    sL.addScaledVector(poleLocal, -sL.dot(poleLocal)).normalize();
    lL.crossVectors(poleLocal, sL);
    out.copy(qW).multiply(qL.setFromRotationMatrix(pm.makeBasis(poleLocal, sL, lL)).invert());
    return out.premultiply(qL.setFromAxisAngle(XA, -tiltNow));     // rolled up as far as the zoom has rolled the planet
  }

  // The first screen's two cars: the AI's, and yours (`me`), which the AI drives on the road with it until a race starts.
  // Each is a whole car, as in a race. `parked` is where yours is, for the close look and the clock.
  const car = { parked: 0, me: null, t: 0 };
  function trackAt(u) {
    const i0 = wrap(Math.floor(u)), i1 = (i0 + 1) % M, f = u - Math.floor(u);
    return { p: norm(lerp(cur.P[i0], cur.P[i1], f)), t: norm(lerp(cur.T[i0], cur.T[i1], f)), e: cur.E[i0] + (cur.E[i1] - cur.E[i0]) * f };
  }
  const cumAt = (u) => { const i = wrap(Math.floor(u)); return cur.cum[i] + cur.ds[i] * (u - Math.floor(u)); };
  function back(arc) {                         // the place on the road this far before the start line, in samples
    let i = M, left = arc;
    while (left > 0 && i > 0) { i--; left -= cur.ds[i]; }
    return i - left / cur.ds[i];
  }
  // A car's model where its driver's car is: on the road's height there, pointing where its body points, leaning on its
  // springs and its front wheels turned.
  function showCar(obj, o, calm) {
    const e = trackAt(o.u).e;
    basisQuat(o.p, o.h, obj.quaternion);
    obj.position.set(o.p[0], o.p[1], o.p[2]).multiplyScalar(R + 0.006 + e);
    poseCar(obj, calm ? 0 : o.roll, calm ? 0 : o.pitch, o.car.delta);
    popLamps(obj, sunL);
  }
  // An AI driver with a body on springs, as the cars in the show and the race have: u along the road (samples), lat across.
  const aiBody = (st, u, lat, v) => Object.assign(aiNewCar(st, wrap(Math.floor(u)), lat, v), { roll: 0, rollV: 0, pitch: 0, alat: 0, alon: 0, blink: 0 });

  const qPrev = new T3.Quaternion();
  function showPlanet(data, bare) {            // bare: land only, ready for the AI to build on
    hzWipe();
    morphDrop();
    if (world) {
      globe.remove(world);
      worldGeos.forEach((g) => g.dispose());
      worldGeos.clear();
      sets.forEach((s) => { if (s.mesh.dispose) s.mesh.dispose(); });
      if (life) Object.values(crowd.meshes).forEach((m) => { m.geometry.dispose(); m.dispose(); });
      if (works) [poolMesh, beaconMesh, fireMesh, sprayMesh, gondolas].concat(turning.map((t) => t.mesh)).forEach((m) => m && m.dispose());
      life = works = null;
      cells.forEach((cl) => { if (cl.tunnel) cl.tunnel.mats.forEach((m) => m.dispose()); });
    }
    if (data !== cur) { areaT = 0; wx.held = false; wx.heldPlace = null; wx.raceArea = null; wx.placeWant = null; }   // a new planet goes its own way again
    cur = data;
    job = null; queue.length = 0;
    world = buildWorld(data);
    globe.add(world);
    if (space && wx.kind !== 'clear') { wxSet('clear'); wx.picked = false; }   // (no weather on the Moon)
    poleLocal.set(data.pole[0], data.pole[1], data.pole[2]);
    poseAt(data.P[0], qStart);
    globe.quaternion.copy(qStart);
    qPrev.copy(qStart); qUser.copy(qStart);
    Object.assign(car, aiBody(data, back(0.3), LANE, data.v[Math.floor(back(0.3))]), { t: 0 });
    car.me = aiBody(data, back(0.165), -LANE, data.v[Math.floor(back(0.165))]);   // yours starts from its place on the grid
    car.lapWas = car.me.lap; car.paidAt = car.me.dist; car.rest = 0; car.lapT = 0;
    car.parked = car.me.u;
    skids.clear();
    showCar(playerCar, car.me, true);
    showCar(aiCar, car, true);
    skyOf(data);
    setRoad(bare ? 0 : M);
    setScenery(bare ? 0 : 1);
    gate.visible = road.check.visible = playerCar.visible = aiCar.visible = !bare;
    playerCar.scale.setScalar(1); aiCar.scale.setScalar(1);
  }

  /* layout: the planet, its shadow and the status line sit as one block in the free space above the info */
  let W = 1, H = 1, Rpx = 100, hudEnd = 0, slotTop = 0, winTop = 0, winBot = 1;
  const fit = { r: 100, cx: 0, cy: 0, hint: 0 }, keep = [];   // the planet that just fits the free space, and what it keeps clear of
  function layout() {
    const sr = stage.getBoundingClientRect(), r = slot.getBoundingClientRect();
    if (!sr.width || !sr.height) return;
    W = sr.width; H = sr.height;
    renderer.setSize(W, H, false);
    slotTop = r.top - sr.top;
    if (mode === 'race') {                     // the race fills the stage; the status line sits under the readout
      hudEnd = slotTop;
      hint.style.top = U * 3 + 'px';
      raceCamera(1);
      return;
    }
    // The planet's top tucks in between the wordmark and the sound button; the status line sits on the shadow's edge.
    const above = 1, below = 1.3, top = slotTop - U * 4, room = U * 6;
    const free = r.bottom - sr.top - top - room;
    winTop = top; winBot = r.bottom - sr.top;
    Rpx = Math.max(U * 10, Math.min(W * 0.41, free / (above + below)));
    const cx = r.left - sr.left + r.width / 2;
    // Keep the planet and its mountains clear of the wordmark and the header's buttons: move it down first, then shrink it.
    const mk = markEl.getBoundingClientRect(), reach = 1.2;
    keep.length = 0;
    keep.push([mk.right - sr.left, mk.bottom - sr.top, U]);
    for (const el of toolEls) {
      const b = el.getBoundingClientRect();
      if (b.width) keep.push([b.left - sr.left + b.width / 2, b.top - sr.top + b.height / 2, b.width / 2 + U]);
    }
    let cy = 0;
    for (let i = 0; i < 120; i++) {
      const extra = Math.max(0, free - (above + below) * Rpx);
      cy = top + above * Rpx + extra / 2;
      for (const [px, py, pr] of keep) {
        const d = reach * Rpx + pr, dx = cx - px;
        if (Math.abs(dx) < d) cy = Math.max(cy, py + Math.sqrt(d * d - dx * dx));
      }
      if (cy <= top + above * Rpx + extra + 0.5 || Rpx <= U * 10) break;
      Rpx -= 1;
    }
    Object.assign(fit, { r: Rpx, cx, cy, hint: cy + below * Rpx + U });
    menuCamera();
  }

  /* zoom: 0 shows the whole planet; the first screen rests closer, near enough to watch the cars drive, the planet
     wider than the screen and its edge still in view above them; up to
     `orbit` the planet only grows, and past it the view comes down behind your parked car, there at 1 */
  const ZOOM = { rest: 0.46, orbit: 0.62, most: 3.1, step: 0.14, wheel: 0.0011, pinch: 0.7 };
  const RACE_ZOOM = { least: 0.6, most: 1.6, wheel: 0.0012, step: 0.15 };   // in the race: how near and far behind the car the camera may ride, and how fast the wheel and keys move it
  const CLOSE = { alt: 0.14, back: 0.15, fov: 55, at: 0.6 };
  const RACE_CAM = { go: 0.55, road: 0.35, nose: 0.1, ahead: 0.04, rate: 3.5 };   // what the race's camera looks along (the car's way, the road's, its nose), how far on the road it reads, and how fast it turns (a second)   // the look behind your car: its height, and how far behind (radians round the planet), the lens, and where the car sits down the free space
  let zoom = ZOOM.rest, zoomGoal = ZOOM.rest, tiltNow = 0, yaw = 0, yawGoal = 0, near = 0, closeOn = false, offX = 0, offY = 0, side = 0;
  let raceZoom = 1, raceZoomGoal = 1;           // in the race: how far behind the car the camera rides, as a share of the usual
  const qUser = new T3.Quaternion(), qHold = new T3.Quaternion(), XA = new T3.Vector3(1, 0, 0), lm = new T3.Matrix4();
  const oPos = new T3.Vector3(), oQuat = new T3.Quaternion(), cPos = new T3.Vector3(), cQuat = new T3.Quaternion();
  const cLeft = new T3.Vector3(), cFw = new T3.Vector3(), cAim = new T3.Vector3(), cUpS = new T3.Vector3(), ua = new T3.Vector3(), ub = new T3.Vector3();
  const zoomCap = () => (build ? ZOOM.orbit - 0.02 : 1);   // no coming down to the car while the AI builds
  function orbitAt(z) {                        // the planet's radius and centre on screen, at a zoom up to `orbit`
    const rp = fit.r * Math.pow(ZOOM.most, clamp(z / ZOOM.orbit, 0, 1));
    let cy = fit.cy + (rp - fit.r) * 1.1;      // the top stays put as it grows
    for (const [px, py, pr] of keep) {
      const d = 1.1 * rp + pr, dx = fit.cx - px;
      if (Math.abs(dx) < d) cy = Math.max(cy, py + Math.sqrt(d * d - dx * dx));
    }
    return { rp, cy };
  }
  // As the planet grows past the screen, it rolls up toward the camera, so the front of the road stays in the free space.
  function tiltAt(z, o) {
    const yF = fit.cy + Math.sin(TILT + EL) * fit.r, goal = winTop + 0.62 * (winBot - winTop);
    const y = yF + (goal - yF) * smooth(0, ZOOM.rest, z);
    return Math.asin(clamp((o.cy - y) / o.rp, -0.95, 0.95)) + TILT + EL;
  }
  function holdAt(u, lat, out) {               // the planet turned so this place on the road is under the car's place in the scene, facing on
    const at = trackAt(u);
    let p = at.p, t = at.t;
    if (lat) { p = norm(add(p, scale(cross(p, t), lat))); t = norm(sub(t, scale(p, dot(t, p)))); }
    return out.copy(qRace).multiply(basisQuat(p, t, tq).invert());
  }
  function closeLook(pos, quat) {              // just behind and above your parked car, turned round it by `yaw`
    const e = Math.max(0, trackAt(car.parked).e);
    cLeft.crossVectors(nW, cW);
    cFw.copy(cW).multiplyScalar(Math.cos(yaw)).addScaledVector(cLeft, Math.sin(yaw));
    pos.copy(nW).multiplyScalar(Math.cos(CLOSE.back)).addScaledVector(cFw, -Math.sin(CLOSE.back)).multiplyScalar(R + e + CLOSE.alt);
    cAim.copy(nW).multiplyScalar(R + e + 0.02).sub(pos).normalize();        // toward the car
    // Then up a little, so the car sits CLOSE.at of the way down the free space and the horizon shows above it.
    const yCar = winTop + CLOSE.at * (winBot - winTop);
    const eps = Math.atan((yCar - H / 2) / (H / 2) * Math.tan(CLOSE.fov * Math.PI / 360));
    cUpS.copy(nW).addScaledVector(cAim, -nW.dot(cAim)).normalize();
    cAim.multiplyScalar(Math.cos(eps)).addScaledVector(cUpS, Math.sin(eps));
    quat.setFromRotationMatrix(lm.lookAt(pos, wp.copy(pos).add(cAim), nW));
  }
  // The camera on its way from one look to another: round the planet and down, never through it.
  function flyBetween(aPos, aQuat, bPos, bQuat, k) {
    const ra = aPos.length(), rb = bPos.length();
    ua.copy(aPos).normalize(); ub.copy(bPos).normalize();
    const ang = Math.acos(clamp(ua.dot(ub), -1, 1));
    if (ang > 1e-4) {
      const s = Math.sin(ang);
      camera.position.copy(ua).multiplyScalar(Math.sin((1 - k) * ang) / s).addScaledVector(ub, Math.sin(k * ang) / s);
    } else camera.position.copy(ub);
    camera.position.multiplyScalar(Math.exp(Math.log(ra) + (Math.log(rb) - Math.log(ra)) * k));
    camera.quaternion.copy(aQuat).slerp(bQuat, k);
  }
  function lensDone() {                         // after the camera moved: the glow faces it, and the dots keep their size
    camera.updateProjectionMatrix();
    halo.quaternion.copy(camera.quaternion);
    const pointScale = H * DPR / (2 * Math.tan(camera.fov * Math.PI / 360));
    pointMats.forEach((m) => { m.uniforms.uScale.value = pointScale; });
    floatMat.uniforms.uMost.value = 28 * DPR;
  }
  let hintAt = '';
  function menuCamera() {
    const z = Math.min(zoom, ZOOM.orbit), o = orbitAt(z), a = tiltAt(z, o);
    Rpx = o.rp;
    if (Math.abs(a - tiltNow) > 1e-7) {        // roll the planet, and everything that remembers its turn, by the change
      dq.setFromAxisAngle(XA, tiltNow - a);
      globe.quaternion.premultiply(dq); qPrev.premultiply(dq);
      if (focus) focus.from.premultiply(dq);
      tiltNow = a;
    }
    const dist = H * R / (2 * Math.tan(FOV * Math.PI / 360) * o.rp);
    camera.up.set(0, 1, 0);
    camera.position.set(0, dist * Math.sin(EL), dist * Math.cos(EL));
    camera.lookAt(0, 0, 0);
    camera.fov = FOV;
    camera.near = Math.max(0.5 * R, dist - 3 * R); camera.far = dist + 5 * R;     // room behind the planet for the sun and the moon
    offX = W / 2 - fit.cx; offY = H / 2 - o.cy;
    near = clamp((zoom - ZOOM.orbit) / (1 - ZOOM.orbit), 0, 1);
    if (near > 0.0005) {
      if (!closeOn) { closeOn = true; qUser.copy(globe.quaternion); omega.set(0, 0, 0); focus = null; onClose(true); }
      globe.quaternion.copy(qUser).slerp(holdAt(car.parked, car.me ? car.me.lat : -LANE, qHold), easeInOut(smooth(0, 0.55, near)));   // first the planet brings your car round
      closeLook(cPos, cQuat);
      const k = easeInOut(smooth(0.15, 1, near));                                                            // then the camera comes down behind it
      oPos.copy(camera.position); oQuat.copy(camera.quaternion);
      flyBetween(oPos, oQuat, cPos, cQuat, k);
      camera.fov = FOV + (CLOSE.fov - FOV) * k;
      camera.near = Math.exp(Math.log(camera.near) + (Math.log(0.01) - Math.log(camera.near)) * k);
      camera.far = Math.max(camera.far, 12);
      offX *= 1 - k; offY *= 1 - k;
    } else if (closeOn) {
      closeOn = false;
      globe.quaternion.copy(qUser);
      yaw = yawGoal = 0;
      poseCar(playerCar, 0, 0, 0);
      onClose(false);
    }
    camera.aspect = W / H;
    camera.setViewOffset(W, H, offX + side * W, offY, W, H);      // `side`: looking aside, to the settings
    lensDone();
    // The status line sits on the shadow's edge, or, with a bigger planet, just above the name's card, clear of it.
    const at = Math.round(Math.min(fit.hint + (o.cy - fit.cy) + (o.rp - fit.r) * 1.3, winBot - U * 8) - slotTop) + 'px';
    if (at !== hintAt) { hintAt = at; hint.style.top = at; if (!readsRow.hidden) placeReads(); }
  }

  /* spinning the planet on the first screen; in the race a finger on the left or right half of the picture steers */
  const omega = new T3.Vector3(), target = new T3.Vector3(), dq = new T3.Quaternion(), axis = new T3.Vector3();
  const AX = new T3.Vector3(1, 0, 0), AY = new T3.Vector3(0, 1, 0);
  let mode = 'menu';
  const holds = new Map(), pts = new Map();    // in the race: each finger down, and which half it is on (1 left, -1 right)
  const half = (x) => { const box = canvas.getBoundingClientRect(); return x < box.left + box.width / 2 ? 1 : -1; };
  let dragId = null, dragTurn = 0, dragT0 = 0, lastX = 0, lastY = 0, lastT = 0, quietUntil = 0, focus = null, build = null, size = 1, pinch = null;
  // A road you drew is shown as you drew it: the planet turned so the drawing faces you, its top at the top, and held
  // there, zoomed out to the whole planet, until you turn it yourself.
  let showing = false, bareShow = false;            // bareShow: the land alone, waiting for a road to be drawn on it
  const qShow = new T3.Quaternion(), mDraw = new T3.Matrix4(), mView = new T3.Matrix4();
  const vC = new T3.Vector3(), vUp = new T3.Vector3(), vN = new T3.Vector3(), vU = new T3.Vector3(), vS = new T3.Vector3(), vT = new T3.Vector3();
  function drawnPose(out) {
    vC.copy(camera.position).normalize();                        // toward you
    vUp.set(0, 1, 0).addScaledVector(vC, -vC.y).normalize();     // the screen's up, square to that
    vN.set(0, 1, 0); vU.set(Math.cos(cur.up), 0, Math.sin(cur.up));   // the drawing's middle, and its top, on the planet
    mDraw.makeBasis(vU, vN, vS.crossVectors(vU, vN));
    mView.makeBasis(vUp, vC, vT.crossVectors(vUp, vC));
    return out.setFromRotationMatrix(mView.multiply(mDraw.transpose()));
  }
  const showDrawn = () => { showing = false; };    // a road round the whole planet: the build follows it all the way round
  const spinBy = (ax, ay) => {
    globe.quaternion.premultiply(dq.setFromAxisAngle(AX, ax)).premultiply(dq.setFromAxisAngle(AY, ay)).normalize();
  };
  const apart = () => { const [a, b] = [...pts.values()]; return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])); };
  const TAP = { turn: 0.01, ms: 350, still: 0.6 };   // a tap: the planet hardly turned, soon let go, and was not spinning
  // Is the planet (its land, and a little above it) under this point of the screen? Off it, on the sky or the name, a
  // sideways drag swipes the window in beside the planet; on it, the drag spins the planet as ever.
  const rayD = new T3.Vector3(), rayC = new T3.Vector3();
  const onGlobe = (x, y) => {
    const r = canvas.getBoundingClientRect();
    rayD.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    globe.getWorldPosition(rayC).sub(camera.position);
    const b = rayC.dot(rayD), c = rayC.lengthSq() - (R * 1.04) ** 2;
    return b > 0 && b * b >= c;
  };
  const swipeSpot = (x, y) => { const r = $('.info').getBoundingClientRect(); return (r.height > 0 && y >= r.top) || !onGlobe(x, y); };
  let tapStill = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (mode === 'race') {                     // a finger on the left half steers left, on the right half right
      holds.set(e.pointerId, half(e.clientX));
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      wakeAudio();
      return;
    }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (pts.size === 2) {                      // a second finger: the two pinch to zoom, and the spin stops where it is
      pinch = { d: apart(), z: zoomGoal };
      dragId = null;
      swipeCancel();
      omega.set(0, 0, 0);
      return;
    }
    if (dragId !== null || pinch) return;      // a third finger, or one left over from a pinch, does nothing
    tapStill = omega.length() < TAP.still;       // a finger that only stops the planet spinning is no tap
    dragId = e.pointerId; dragTurn = 0; focus = null;
    lastX = e.clientX; lastY = e.clientY; lastT = dragT0 = performance.now();
    omega.set(0, 0, 0);
    if (canAside() && swipeSpot(e.clientX, e.clientY)) swipeStart(e.clientX, e.clientY, 0);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (holds.has(e.pointerId)) { holds.set(e.pointerId, half(e.clientX)); return; }   // a finger slid over the middle steers the other way
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch) {
      if (pts.size >= 2) zoomGoal = clamp(pinch.z + Math.log(apart() / pinch.d) * ZOOM.pinch, 0, zoomCap());
      return;
    }
    if (e.pointerId !== dragId) return;
    if (swipe && swipeMove(e.clientX, e.clientY) !== 'no') return;   // sideways: the window; not yet clear: wait; else a spin
    const now = performance.now(), dt = Math.max(0.008, (now - lastT) / 1000);
    if (closeOn) {                             // down by the car, a sideways drag walks the camera round it
      yawGoal += (e.clientX - lastX) / W * Math.PI * 1.2;
      dragTurn += Math.abs(e.clientX - lastX) / W;
      lastX = e.clientX; lastY = e.clientY; lastT = now;
      return;
    }
    const ax = (e.clientY - lastY) / Rpx, ay = (e.clientX - lastX) / Rpx;
    lastX = e.clientX; lastY = e.clientY; lastT = now;
    spinBy(ax, ay);
    dragTurn += Math.hypot(ax, ay);
    if (dragTurn > 0.02) showing = false;      // turned by hand: the planet is yours to turn
    omega.set(omega.x * 0.5 + ax / dt * 0.5, omega.y * 0.5 + ay / dt * 0.5, 0);
  });
  const release = (e) => {
    if (holds.delete(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pinch) { if (!pts.size) pinch = null; return; }
    if (e.pointerId !== dragId) return;
    dragId = null;
    if (swipeEnd()) return;                    // swiped: the window, or back
    if (dragTurn > 0.3) onTurned();
    if (tapStill && dragTurn < TAP.turn && performance.now() - dragT0 < TAP.ms) { onPlanetTap(); return; }   // a tap: race
    if (closeOn || performance.now() - lastT > 90) omega.set(0, 0, 0);
    omega.clampLength(0, 12);
    quietUntil = performance.now() + 4500;
    wakeAudio();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', (e) => {       // the browser took the gesture, to scroll the page
    if (holds.delete(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pinch) { if (!pts.size) pinch = null; return; }
    if (e.pointerId !== dragId) return;
    dragId = null;
    swipeCancel();
    omega.set(0, 0, 0);
  });
  canvas.addEventListener('contextmenu', (e) => { if (mode === 'race') e.preventDefault(); });   // a long press is a long turn
  // The wheel zooms, and so does a pinch on a trackpad; a page that scrolls keeps its plain wheel.
  canvas.addEventListener('wheel', (e) => {
    if (mode !== 'race' && !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); asideWheel(e.deltaX); return; }   // two fingers sideways on a trackpad: the window
    const page = document.scrollingElement || document.documentElement;
    if (!e.ctrlKey && page.scrollHeight > page.clientHeight + 1) return;
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1) * (e.ctrlKey ? 4 : 1);
    if (mode === 'race') raceZoomGoal = clamp(raceZoomGoal * Math.exp(dy * RACE_ZOOM.wheel), RACE_ZOOM.least, RACE_ZOOM.most);
    else zoomGoal = clamp(zoomGoal - dy * ZOOM.wheel, 0, zoomCap());
  }, { passive: false });
  const ZOOM_KEYS = { '+': 1, '=': 1, '-': -1, '_': -1 };
  canvas.addEventListener('keydown', (e) => {
    const zk = ZOOM_KEYS[e.key];
    if (zk) {
      e.preventDefault();
      if (mode === 'race') raceZoomGoal = clamp(raceZoomGoal * Math.exp(-zk * RACE_ZOOM.step), RACE_ZOOM.least, RACE_ZOOM.most);
      else zoomGoal = clamp(zoomGoal + zk * ZOOM.step, 0, zoomCap());
      return;
    }
    if (mode === 'race') return;
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && 'debug' in DEV) { e.preventDefault(); onPlanetTap(); return; }   // for tests only, as a tap
    if (closeOn) {                             // by the car, left and right walk round it
      const turn = { ArrowLeft: -0.5, ArrowRight: 0.5 }[e.key];
      if (turn) { e.preventDefault(); yawGoal += turn; }
      return;
    }
    const push = { ArrowLeft: [0, -1.5], ArrowRight: [0, 1.5], ArrowUp: [-1.5, 0], ArrowDown: [1.5, 0] }[e.key];
    if (!push) return;
    e.preventDefault();
    focus = null; showing = false;
    omega.x += push[0]; omega.y += push[1];
    onTurned();
    quietUntil = performance.now() + 4500;
    wakeAudio();
  });

  /* car tags */
  const tagYou = $('#tagYou'), tagAi = $('#tagAi'), markEl = $('.wordmark'), toolEls = [$('#draw'), $('#sound')];
  const wp = new T3.Vector3(), nrm = new T3.Vector3(), toCam = new T3.Vector3();
  const fa = new T3.Vector3(), fb = new T3.Vector3(), fc = new T3.Vector3(), fd = new T3.Vector3();
  // On the first screen the view keeps to the two cars: how fast the planet turns them back to their place (a second,
  // for each radian they are off it), at most, and how quickly its turn takes that up (a second). Their place is `lead`
  // (radians round the planet) short of the middle of its face, the road they are about to drive in the middle; and
  // the planet is turned round that middle so the road `ahead` of them (planet radii along it) runs up the screen, by
  // `turn` a second for each radian it is off, at most `turnMost`: they drive up the planet's face, toward its edge,
  // whichever way the road goes, never down under the name. `at`: how far down the planet's room on the screen that
  // middle is held.
  const FOLLOW = { aside: 0.8, at: 0.6 };
  // the first screen's camera on the two cars: spring, how fast the point it keeps in the middle follows them (a second;
  // slower takes out more of a drift's sway); settle, how fast the planet brings that point to the middle; most, the
  // fastest it turns to bring them back after a spin by hand (radians a second)
  const SHOW = { spring: 1.4, settle: 7, most: 1.1 };
  let showAt = null;
  const showVel = new T3.Vector3();   // aside: the most the cars are kept off the planet's middle, panned to the shop (the sine of the angle)
  function fwd(u, arc) {                         // the place on the road this far on from u, in samples
    let i = Math.floor(u), left = arc + cur.ds[wrap(i)] * (u - i);
    for (let n = 0; n < M && left > cur.ds[wrap(i)]; n++) left -= cur.ds[wrap(i++)];
    return i + left / cur.ds[wrap(i)];
  }
  const youAt = { x: 0, y: 0, shown: 0, w: 0, h: 0 }, aiAt = { x: 0, y: 0, shown: 0, w: 0, h: 0 };
  const raceTags = rivalCars.map(() => {         // one name tag for each AI car in the race
    const el = make('div', 'tag'), text = make('span');
    el.setAttribute('aria-hidden', 'true');
    el.append(make('i'), text);
    stage.append(el);
    return { el, text, at: { x: 0, y: 0, shown: 0 } };
  });
  const TAG_GAP = U * 3;                         // the tags' distance from their car, as in the stylesheet
  function measureTags() {
    youAt.w = tagYou.offsetWidth; youAt.h = tagYou.offsetHeight;
    aiAt.w = tagAi.offsetWidth; aiAt.h = tagAi.offsetHeight;
  }
  function tagPoint(obj, out) {                  // where a car is on screen, and how far round the front it is
    obj.getWorldPosition(wp);
    nrm.copy(wp).normalize();
    toCam.copy(camera.position).sub(wp).normalize();
    out.shown = build || bareShow ? 0 : clamp((nrm.dot(toCam) - 0.1) / 0.2, 0, 1);
    wp.addScaledVector(nrm, 0.02).project(camera);
    if (wp.z > 1) out.shown = 0;                 // behind the camera
    out.x = (wp.x * 0.5 + 0.5) * W; out.y = (-wp.y * 0.5 + 0.5) * H;
  }
  function drawTag(tag, at, shown) {
    tag.style.opacity = shown.toFixed(2);
    tag.style.transform = 'translate3d(' + at.x.toFixed(1) + 'px,' + at.y.toFixed(1) + 'px,0)';
  }

  const easeIn = (t) => t * t * t;
  const easeOutBack = (t, c = 1.6) => 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  /* the AI build: land pops in, the road is laid once around, scenery grows, cars line up */
  const qAim = new T3.Quaternion();
  function stepBuild(dt, now) {
    const b = build;
    b.t += dt;
    if (b.phase === 'out') {
      size = 1 - easeIn(clamp(b.t / 0.22, 0, 1));
      if (b.t >= 0.22) { showPlanet(b.next, true); b.phase = 'land'; b.t = 0; b.hooks.phase('land'); }
    } else if (b.phase === 'land') {
      size = easeOutBack(clamp(b.t / 0.7, 0, 1), 0.8);
      if (b.t >= 0.7 && b.bare) { size = 1; build = null; bareShow = true; quietUntil = now + 900; b.hooks.done(); }   // a planet for a road you will draw
      else if (b.t >= 0.7) { size = 1; b.phase = 'road'; b.t = 0; head.visible = true; b.hooks.phase('road'); }
    } else if (b.phase === 'road') {
      const p = easeInOut(clamp(b.t / 3, 0, 1)), u = Math.min(p * M, M - 0.001), at = trackAt(u);
      setRoad(u);
      head.position.set(at.p[0], at.p[1], at.p[2]).multiplyScalar(R + 0.04 * R + at.e);
      if (!showing && dragId === null && now >= quietUntil && !closeOn) {
        globe.quaternion.slerp(poseAt(at.p, qAim), 1 - Math.exp(-dt * 9));   // keep the builder at the front (a drawn road: watch it drawn)
        omega.set(0, 0, 0);
      }
      for (let i = 0; i < 2; i++) {
        emit([at.p[0] * (R + 0.03), at.p[1] * (R + 0.03), at.p[2] * (R + 0.03)],
          [(at.p[0] * 0.25 + jitter(0.22)) * R, (at.p[1] * 0.25 + jitter(0.22)) * R, (at.p[2] * 0.25 + jitter(0.22)) * R],
          SPARKS[Math.floor(Math.random() * SPARKS.length)], 0.035 * R, 0.5, -0.6, 0.7 * R, 1);
      }
      const step = Math.floor(p * 14);
      if (step !== b.step) { b.step = step; b.hooks.step(step); }
      b.hooks.road(p, u);
      if (b.t >= 3) {
        setRoad(M); head.visible = false;
        gate.visible = road.check.visible = true; gate.scale.setScalar(0.001);
        if (!showing) focus = { from: globe.quaternion.clone(), t: 0, dur: 0.5 };
        b.phase = 'decor'; b.t = 0; b.hooks.phase('decor');
      }
    } else if (b.phase === 'decor') {
      const k = b.t / 1.1;
      setScenery(Math.min(k, 0.999));
      gate.scale.setScalar(Math.max(0.001, easeOutBack(clamp(b.t / 0.4, 0, 1))));
      if (b.t >= 1.1) {
        setScenery(1);
        playerCar.visible = aiCar.visible = true;
        const s = cur.P[0], palette = cur.biome.dust.map(rgb);
        for (let i = 0; i < 54; i++) {
          const up = 0.3 + Math.random() * 0.5;
          emit([s[0] * (R + 0.05), s[1] * (R + 0.05), s[2] * (R + 0.05)],
            [(s[0] * up + jitter(0.3)) * R, (s[1] * up + jitter(0.3)) * R, (s[2] * up + jitter(0.3)) * R],
            palette[i % palette.length], 0.045 * R, 1.1, -0.5, 1.3 * R, 1);
        }
        b.phase = 'cars'; b.t = 0; b.hooks.phase('cars');
      }
    } else {
      const s = Math.max(0.001, easeOutBack(clamp(b.t / 0.45, 0, 1)));
      playerCar.scale.setScalar(s); aiCar.scale.setScalar(s);
      if (b.t >= 0.45) { build = null; quietUntil = now + 900; b.hooks.done(); }
    }
    globe.scale.setScalar(Math.max(0.001, size));
    blob.scale.setScalar(Math.max(0.001, size));
    halo.scale.setScalar(Math.max(0.001, size));
  }

  /* ---------- the far side, remade by the AI while it is out of sight ---------- */
  let job = null;
  const queue = [];
  // The kind of country the AI grows: forest, then Japan's cherry blossom after a minute's driving, then the open sea
  // with the road on its own strip of land, then forest again.
  let areaT = 0;
  const areaEvery = +DEV.area || AREA.every;                 // for tests, #area=N turns it over every N seconds
  const AREA_ROUND = ['forest', 'japan', 'ocean'];
  const areaWanted = () => (space ? 'forest' : wx.raceArea || AREA_ROUND[Math.floor(areaT / areaEvery) % AREA_ROUND.length]);   // or the place you asked for (the Moon stays the Moon)
  function remake(dt) {                        // a little of the work each frame, so the race never stutters
    if (!job) {
      if (!queue.length) return;
      job = { plan: cur.plan(queue.shift(), areaWanted()), step: 0, at: 0, only: null, part: 0 };
      tell('making');
      return;
    }
    const st = job.plan.st, n = BALL.verts.length;
    if (job.step < job.plan.steps.length) { job.plan.steps[job.step++](); return; }
    if (job.part === 0) {                      // the new land, corner by corner
      if (!job.only) {
        const c = job.plan.centre;
        job.only = new Uint8Array(n);
        for (let i = 0; i < n; i++) { const p = BALL.verts[i]; if (p[0] * c[0] + p[2] * c[2] > -0.25) job.only[i] = 1; }
      }
      const t0 = performance.now(), budget = clamp(dt * 250, 3, 9);
      while (job.at < n && performance.now() - t0 < budget) { const to = Math.min(n, job.at + 128); shapeGround(st, job.at, to, job.only); job.at = to; }
      if (job.at >= n) job.part = 1;
    } else if (job.part === 1) {
      ballNormals(ground.land, ground.normal);
      sendGround();
      job.part = 2;
    } else if (job.part === 2) {               // the new road; its bridges and tunnels follow, one piece a frame (all out of sight)
      const before = cur.st.cells, was = { P: cur.P, T: cur.T, B: cur.B };
      cur.adopt(st);
      rivals.forEach((r, k) => { if (onNewRoad(r, was)) skids.lift(4 + k * 2); });
      layRoad(cur);
      job.redo = st.cells.map((cell, c) => (cell === before[c] ? -1 : c)).filter((c) => c >= 0);
      job.part = 2.5;
    } else if (job.part === 2.5) {
      const c = job.redo.shift();
      if (c != null) {
        dropCell(cells[c]);
        cells[c] = makeCell(cur.st, c);
        world.add(cells[c].group);
      }
      if (!job.redo.length) job.part = 3;
    } else {                                   // what stands on the land, a piece a frame
      if (!job.scenery) job.scenery = sceneryJob(cur);
      job.scenery.shift()();
      if (!job.scenery.length) { job = null; tell('made'); }
    }
  }

  // The road was remade under an AI car (one far ahead of you or far behind): it goes on from the same place on the
  // new road, as far across it and at the same angle to it, at the same speed.
  function onNewRoad(o, was) {
    const i = o.i, q = was.P[i], n = cur.P[i];
    if (q[0] === n[0] && q[1] === n[1] && q[2] === n[2]) return false;
    const a = Math.atan2(dot(o.h, was.B[i]), dot(o.h, was.T[i]));
    o.p = norm(add(n, scale(cur.B[i], o.lat)));
    o.h = norm(add(scale(cur.T[i], Math.cos(a)), scale(cur.B[i], Math.sin(a))));
    o.h = norm(sub(o.h, scale(o.p, dot(o.h, o.p))));
    locateOn(o, cur);
    return true;
  }

  /* ---------- the first screen: the country turning, forest to Japan and back ---------- */
  // After MORPH.first seconds on the first screen, and every MORPH.every after, the whole planet turns to the other kind
  // of country. The new things are made beside the old, hidden, a step a frame; then a front sweeps over the planet from
  // its far side, and as it passes, each thing that changes shrinks away in a puff while its counterpart grows where it
  // stood, and the land's colours turn. Once the front is over, the old things are dropped and the planet is the new
  // one. The road stays as it is. A race, or another planet, ends it at once.
  const morphEvery = 'morph' in DEV ? +DEV.morph || Infinity : 0;     // for tests: #morph=N, every N seconds (0: never)
  let morph = null, morphWait = morphEvery || MORPH.first;
  const morphSpan = [-1 - MORPH.width * (1 + MORPH.ragged), 1 + MORPH.width * (2 + MORPH.ragged)];
  const morphPastAt = (p) => { const m = morphAt.value; return (m.w - (p[0] * m.x + p[1] * m.y + p[2] * m.z)) / MORPH.width; };
  function morphLeft(d) {                      // how much of a thing that is going is still there (1: all, or it stays)
    if (!morph || !morph.sweep || !d || !morph.goes(d)) return 1;
    const g = clamp(morphPastAt(d.p), 0, 1);
    return 1 - g * g * (3 - 2 * g);
  }
  function drowned(p) {                         // the same for what walks about, when the sea comes in over it
    if (!morph || !morph.sweep || !morph.flood || !morph.toOcean) return 1;
    const g = clamp(morphPastAt(p), 0, 1);
    return 1 - g * g * (3 - 2 * g);
  }
  const morphDir = new T3.Vector3();
  // The first screen's round of changes: the sea comes in over everything and, a minute later, goes back; later the
  // country turns to Japan, and then back to the forest.
  const MORPH_ROUND = ['ocean', 'land', 'japan', 'forest'];
  let morphN = 0, landKept = null;               // landKept: the land as it was before the sea came, to give back
  const seaNow = () => cur.st.sectors.some((sec) => sec.area === 'ocean');
  function morphStart() {
    if (seaNow()) {                              // the sea goes back, if what it covered is still this road's land
      if (landKept && landKept.P === cur.st.P) { morphN = MORPH_ROUND.indexOf('land') + 1; floodStart(false); }
      else morphWait = MORPH.every;
      return;
    }
    let kind = MORPH_ROUND[morphN++ % MORPH_ROUND.length];
    if (kind === 'land') kind = MORPH_ROUND[morphN++ % MORPH_ROUND.length];
    if (kind === 'ocean') { floodStart(true); return; }
    const japan = cur.st.sectors.filter((sec) => sec.area === 'japan').length * 2 >= SECTORS;
    restyleStart(japan ? 'forest' : 'japan');
  }
  function markOld(m) {                          // the old things marked going (or staying), and set aside
    m.old = { scenery, sets, built, farmland };
    for (const set of sets) {
      const a = set.mesh.geometry.attributes.aSide;
      set.items.forEach((it, i) => { a.array[i] = m.goes(it.d) ? 1 : 0; });
      a.needsUpdate = true;
    }
    for (const mesh of [built, farmland]) {
      if (!mesh) continue;
      const a = mesh.geometry.attributes.aSide;
      for (const [d, from, n] of mesh.userData.spans) a.array.fill(m.goes(d) ? 1 : 0, from, from + n);
      a.needsUpdate = true;
    }
    scenery = built = farmland = null; sets = [];
  }
  function frontFromLeft() {                     // the front sets off from your left, a little low, and crosses the face you see
    qG.copy(globe.quaternion).invert();
    camG.copy(camera.position).applyQuaternion(qG).normalize();
    const dir = morphDir.set(1, 0.4, 0).applyQuaternion(camera.quaternion).applyQuaternion(qG);
    dir.addScaledVector(camG, -dir.dot(camG)).normalize();
    morphAt.value.set(dir.x, dir.y, dir.z, morphSpan[0]);
    return dir;
  }
  const bigThing = (d) => BUILT[d.type] || PLANTS[d.type] === 'tree' || PLANTS[d.type] === 'blossom' || PLANTS[d.type] === 'bamboo' || d.paddy !== undefined;
  function restyleStart(to) {
    const { st, map } = cur.restyle(to);
    const next = Object.assign(Object.create(cur), { st, decor: st.decor, fields: st.fields, herds: st.herds, sectors: st.sectors });
    const was = new Set(cur.decor.concat(cur.fields));
    const goes = (d) => map.has(d) && map.get(d) !== d, comes = (d) => (was.has(d) ? 3 : 2);
    const m = morph = { to, st, goes, steps: [], old: null, sweep: false, puffs: [], at: 0, pal: to === 'japan' ? PETAL : cur.biome.tree.map(rgb) };
    m.steps.push(() => markOld(m));
    m.steps.push(() => makePlants(next, comes), ...builtSteps(next, 4, comes), () => layFields(next, comes));
    m.steps.push(() => {
      const dir = frontFromLeft();
      morphTo.value = to === 'japan' ? 1 : 0;
      m.puffs = cur.decor.concat(cur.fields).filter((d) => goes(d) && bigThing(d)).map((d) => [d.p[0] * dir.x + d.p[1] * dir.y + d.p[2] * dir.z, d]).sort((a, b) => a[0] - b[0]);
      m.sweep = true;
    });
  }
  // The sea comes in (toOcean) or goes back. A tsunami rolls across the planet from your left; behind it the land sinks
  // under the waves (or rises out of them) all but the road's own strip, what stood on it goes (or grows), and where the
  // road changes height (a bridge where it crosses itself) it rises or comes down, with the cars on it. All made first, a little each frame, then the front set going.
  const SPRAY = ['#ffffff', '#e4f5ff', '#a9dcf7'].map(rgb);
  function floodStart(toOcean) {
    const plan = toOcean ? cur.flood() : null, st = toOcean ? plan.st : landKept, n = BALL.verts.length;
    if (toOcean) landKept = cur.st;
    // what is there on both sides (the islands' things) stays as it is; the rest goes down, or comes up
    const was = new Set(cur.decor.concat(cur.fields));
    let both = null;
    const stays = (d) => (both || (both = new Set(st.decor.concat(st.fields).filter((x) => was.has(x))))).has(d), comes = (d) => (stays(d) ? 3 : 2);
    const next = Object.create(cur);                 // the planet as it will be, for making its things
    for (const key of ['st', 'sectors', 'cells', 'decor', 'fields', 'herds', 'ways', 'boats', 'pods', 'cities', 'airports', 'E', 'tun', 'bank', 'hill', 'gorge']) Object.defineProperty(next, key, { get: () => (key === 'st' ? st : st[key]) });
    const m = morph = { flood: true, toOcean, st, goes: (d) => was.has(d) && !stays(d), steps: plan ? plan.steps.slice() : [], old: null, sweep: false, puffs: [], at: 0, pal: SPRAY, secs: OCEAN.secs, cells: [], gm: null };
    m.steps.push(() => {
      markOld(m);
      m.steps.unshift(() => makePlants(next, comes), ...builtSteps(next, 4, comes), () => layFields(next, comes));
    });
    m.steps.push(() => {                          // the ground as it is kept, for the land to go from
      const g = ground.landG;
      g.setAttribute('aWas', new T3.BufferAttribute(Float32Array.from(ground.land), 3));
      g.setAttribute('aWasN', new T3.BufferAttribute(Float32Array.from(ground.normal), 3));
      // the sea's own colours wait for the end when the land comes in, the land's when the sea goes
      m.gm = { at: 0, aside: toOcean ? { field: Float32Array.from(ground.field), area: Float32Array.from(ground.area) } : { sea: Float32Array.from(ground.sea), depth: Float32Array.from(ground.depth) } };
    });
    m.steps.push(function shape() {               // and where it will be, a little each frame
      const gm = m.gm, t0 = performance.now();
      while (gm.at < n && performance.now() - t0 < 8) { const to = Math.min(n, gm.at + 128); shapeGround(st, gm.at, to, null, gm.aside); gm.at = to; }
      if (gm.at < n) { m.steps.unshift(shape); return; }
      ballNormals(ground.land, ground.normal);
      const dir = frontFromLeft();               // from here on the ground is drawn from where it was, till the front passes
      m.dir = [dir.x, dir.y, dir.z];
      morphTo.value = cur.st.sectors.filter((sec) => sec.area === 'japan').length * 2 >= SECTORS ? 1 : 0;
      floodOn.value = 1; floodHigh.value = 0;
      sendGround();
      for (const key of ['aWas', 'aWasN']) ground.landG.attributes[key].needsUpdate = true;
    });
    m.steps.push(() => {                          // the road, laid where it will be and held down where it is
      const rise = new Float32Array(M);
      for (let i = 0; i < M; i++) rise[i] = st.E[i] - cur.E[i];
      roadRise = rise; layRoad(next); roadRise = null;
      if (kerbLit) kerbLit.pools.visible = kerbLit.beads.visible = kerbLit.posts.visible = false;
      if (!toOcean) layPaving(next);              // the streets go down with the land, or come up with it
      floatMat.uniforms.uSink.value = toOcean ? 1 : 0;
      lifting(pavingMat, toOcean ? -1 : 1);
      cells.forEach((cl) => liftCell(cl, -1));
    });
    for (let c = 0; c < cur.st.cells.length; c++) m.steps.push(() => { const cl = m.cells[c] = makeCell(st, c); liftCell(cl, 1); world.add(cl.group); });
    m.steps.push(() => {                          // and off it goes: the cars' road moves with the drawn one
      m.oldE = cur.E; m.liveE = Float32Array.from(cur.E); cur.E = m.liveE;
      floodHigh.value = OCEAN.high * (toOcean ? 1 : OCEAN.back);
      const dir = morphAt.value;
      m.puffs = cur.decor.concat(cur.fields).filter((d) => m.goes(d) && bigThing(d)).map((d) => [d.p[0] * dir.x + d.p[1] * dir.y + d.p[2] * dir.z, d]).sort((a, b) => a[0] - b[0]);
      m.sweep = true;
    });
  }
  function liftCell(cl, side) {                  // a piece's bridges and tunnel made to come up behind the front, or go down
    cl.group.traverse((o) => {
      if (o.isPoints) o.visible = !side;         // a bridge's lights are out while it moves
      if (!o.isMesh) return;
      if (!o.userData.own) o.userData.own = o.material;
      o.material = side ? lifting(o.userData.own, side) : shared.has(o.userData.own) ? o.userData.own : lifting(o.userData.own, 0);
    });
  }
  function floodFrame(m, w, dt) {
    const d = morphAt.value, from = m.oldE, to = m.st.E, P = cur.P;
    for (let i = 0; i < M; i++) { const p = P[i]; m.liveE[i] = from[i] + (to[i] - from[i]) * smooth(0, OCEAN.sink, w - (p[0] * d.x + p[1] * d.y + p[2] * d.z)); }
    // spray thrown up along the crest where you can see it
    qG.copy(globe.quaternion).invert();
    camG.copy(camera.position).applyQuaternion(qG).normalize();
    const c = Math.sqrt(Math.max(0, 1 - w * w));
    if (c < 0.05) return;
    m.spray = (m.spray || 0) + dt * 40;
    const u = norm(cross([d.x, d.y, d.z], [camG.x, camG.y, camG.z])), v = cross([d.x, d.y, d.z], u);
    for (; m.spray >= 1; m.spray--) {
      const a = Math.random() * TAU, p = [d.x * w + c * (u[0] * Math.cos(a) + v[0] * Math.sin(a)), d.y * w + c * (u[1] * Math.cos(a) + v[1] * Math.sin(a)), d.z * w + c * (u[2] * Math.cos(a) + v[2] * Math.sin(a))];
      if (p[0] * camG.x + p[1] * camG.y + p[2] * camG.z < 0.35) continue;
      const e = R + SEA + floodHigh.value * 0.9;
      emit([p[0] * e, p[1] * e, p[2] * e], [p[0] * 0.06 - d.x * 0.03 + jitter(0.02), p[1] * 0.06 - d.y * 0.03 + jitter(0.02), p[2] * 0.06 - d.z * 0.03 + jitter(0.02)],
        SPRAY[Math.floor(Math.random() * SPRAY.length)], 0.014, 1.0, 0.8, 0.1, 0.85);
    }
  }
  function morphFrame(dt) {
    if (!morph) {
      morphWait -= dt;
      if (morphWait <= 0 && cur.decor && !wx.held && !hz.list.length && !space) morphStart();   // not once you chose the place, nor in a disaster
      return;
    }
    const m = morph;
    if (!m.sweep) { m.steps.shift()(); return; }
    const w = morphAt.value.w += dt * (morphSpan[1] - morphSpan[0]) / (m.secs || MORPH.secs);
    if (m.flood) floodFrame(m, w, dt);
    while (m.at < m.puffs.length && m.puffs[m.at][0] + MORPH.width * 0.5 <= w) {      // a puff as each thing goes, where you see it
      const d = m.puffs[m.at++][1], p = d.p;
      camG.copy(camera.position).applyQuaternion(qG.copy(globe.quaternion).invert()).normalize();
      if (p[0] * camG.x + p[1] * camG.y + p[2] * camG.z < 0.4) continue;                  // only where you can see it
      const e = R + (d.e !== undefined ? d.e : groundAt(p)) + 0.008;
      for (let k = 0; k < MORPH.puff; k++) {
        emit([p[0] * e + jitter(0.006), p[1] * e + jitter(0.006), p[2] * e + jitter(0.006)], [p[0] * 0.05 + jitter(0.035), p[1] * 0.05 + jitter(0.035), p[2] * 0.05 + jitter(0.035)],
          m.pal[k % m.pal.length], 0.012, 1.1, 0.6, 0.06, 0.9);
      }
    }
    if (w >= morphSpan[1]) morphEnd();
  }
  function morphEnd() {                        // over: now, if it was not yet
    const m = morph;
    if (!m) return;
    while (!m.sweep) m.steps.shift()();
    morph = null;
    if (m.old.scenery) world.remove(m.old.scenery);
    m.old.sets.forEach((set) => { set.mesh.dispose(); drop(set.mesh.geometry); });
    for (const mesh of [m.old.built, m.old.farmland]) if (mesh) { world.remove(mesh); drop(mesh.geometry); }
    for (const a of sets.map((set) => set.mesh.geometry.attributes.aSide).concat([built, farmland].filter(Boolean).map((mesh) => mesh.geometry.attributes.aSide))) { a.array.fill(0); a.needsUpdate = true; }
    morphAt.value.w = -9;
    floatMat.uniforms.uSink.value = 0;
    if (m.flood) {                             // the sea in (or gone): the new road's things stay as they are, the ground done
      if (kerbLit) kerbLit.pools.visible = kerbLit.beads.visible = kerbLit.posts.visible = true;   // the road's lamps, put out while it moved, back
      cells.forEach(dropCell);
      cells = m.cells;
      cells.forEach((cl) => liftCell(cl, 0));
      const a = m.gm.aside;
      if (a.field) { ground.field.set(a.field); ground.area.set(a.area); }
      if (a.sea) { ground.sea.set(a.sea); ground.depth.set(a.depth); }
      sendGround();
      floodOn.value = 0; floodHigh.value = 0;
      cur.adopt(m.st);
      layRoad(cur);
      if (m.toOcean) layPaving(cur);
      lifting(pavingMat, 0);
      if (!m.toOcean) landKept = null;
    } else cur.adopt(m.st);
    makeWorks(cur);
    makeLife(cur);
    makeNight(cur);
    if (!m.flood) {
      const k = morphTo.value;                 // the land's colours, as the front left them (tunnel hills too)
      world.traverse((o) => { const a = o.geometry && o.geometry.attributes.aArea; if (a) { a.array.fill(k); a.needsUpdate = true; } });
    }
    morphWait = morphEvery || (m.flood && m.toOcean ? OCEAN.stay : MORPH.every);
  }
  function morphDrop() {                       // another planet: the change goes with the old one
    morph = null;
    morphAt.value.w = -9;
    floodOn.value = 0; floodHigh.value = 0; roadRise = null; landKept = null; floatMat.uniforms.uSink.value = 0;
    morphWait = morphEvery || MORPH.first;
  }

  /* ---------- the sky: the sun and the moon on their rounds, and the hour where you look ---------- */
  // The hour belongs to the view, not to a place on the planet: the sun stands where the clock puts it over the place
  // in view, wherever the cars have driven to and however the planet is turned. So a day lasts SKY.day seconds and a
  // night SKY.night, whole (kept on the planet, day and night changed every half lap, as the cars went from the lit
  // side round to the dark one). The sun comes up on the right of the view, stands highest leaned a little off
  // straight on (the planet's own lean: the land keeps its shading at noon) and goes down on the left; the moon goes
  // round opposite it, a few hours early or late as its month goes by.
  const heav = { hour: 12, ps: 0, lean: 0.4, skew: 0, moonLean: -0.3, stop: false };
  const sunL = new T3.Vector3(), sunW = new T3.Vector3(), moonL = new T3.Vector3(), moonW = new T3.Vector3(), skyP = new T3.Vector3();
  const camD = new T3.Vector3(), focusW = new T3.Vector3(0, Math.sin(EL), Math.cos(EL));
  const skyN = new T3.Vector3(), skyE = new T3.Vector3(), skyK = new T3.Vector3(), skyF = new T3.Vector3(), skyQ = new T3.Quaternion();
  const sunC = col(SCENE.sunLight), duskC = col(SCENE.dusk), rimBase = new T3.Color(), haloDay = new T3.Color(), haloNight = col(SCENE.haloNight), haloSpace = col(SCENE.haloSpace);
  function skyOf(data) {                       // a planet's own sky: its first hour, how its sun and moon lean
    const s = data.sky;
    Object.assign(heav, { hour: s.hour, ps: s.moonPhase, lean: s.tilt, skew: 0.5 * Math.sin(s.toward), moonLean: -0.6 * s.moonTilt });
    sunAt(0);
  }
  // Where a body stands at an hour, seen from the place in view (focusW): straight on (but for its lean) at 12, on the
  // right at 6, on the left at 18, behind the planet at 0.
  function bodyAt(out, hour, lean, skew) {
    const th = (hour - 12) * Math.PI / 12;
    skyN.crossVectors(focusW, AX).normalize(); skyE.crossVectors(skyN, focusW);               // up the view, and across it
    skyK.copy(skyN).multiplyScalar(Math.cos(skew)).addScaledVector(skyE, Math.sin(skew));      // the way it leans
    skyP.copy(focusW).multiplyScalar(Math.cos(lean)).addScaledVector(skyK, Math.sin(lean));    // where it stands highest
    skyF.copy(skyE).addScaledVector(skyP, -skyE.dot(skyP)).normalize();                        // across, square to that
    return out.copy(skyP).multiplyScalar(Math.cos(th)).addScaledVector(skyF, -Math.sin(th));
  }
  function sunAt(dt) {
    if (!heav.stop) heav.hour = (heav.hour + dt * 12 / (heav.hour >= 6 && heav.hour < 18 ? SKY.day : SKY.night)) % 24;
    heav.ps += dt * TAU / SKY.month;
    bodyAt(sunW, heav.hour, heav.lean, heav.skew);
    bodyAt(moonW, heav.hour + 12 + 3 * Math.sin(heav.ps), heav.moonLean, -heav.skew);
    skyQ.copy(globe.quaternion).invert();
    sunL.copy(sunW).applyQuaternion(skyQ); moonL.copy(moonW).applyQuaternion(skyQ);            // and in the planet's own frame
  }
  // Each frame: the light turns with the sun; the sky round the camera, the sun's disc and the moon are put in place.
  // down: how far the view is down at the car (0 on the first screen, 1 in the race), as the camera moves between them.
  function skyFrame(dt, down) {
    focusW.copy(camera.position).normalize().lerp(nW, down).normalize();
    sunAt(dt);
    sunDir.value.copy(sunW);
    hemi.position.copy(sunW);
    sun.position.copy(sun.target.position).addScaledVector(sunW, 5);
    // The light is warm when the sun is low where the view looks; the planet's edge glows less at night.
    const high = focusW.dot(sunW);
    // After dark there, the page goes the night's colours and the glow round the planet turns a night blue with it
    // (the same band of the sun's height as the sky's own shader uses)
    const night = 1 - smooth(-0.22, 0.12, high);
    halo.material.color.copy(haloDay).lerp(space ? haloSpace : haloNight, onNight(space ? 1 : night));   // (the Moon's sky is always black, and no air glows round it)
    hemi.intensity = hemiDay * (1 - AFTER_DARK.dim * night);
    sun.color.copy(duskC).lerp(sunC, smooth(-0.02, 0.35, high));
    rimColor.value.copy(rimBase).multiplyScalar(0.3 + 0.7 * smooth(-0.2, 0.12, high));
    dome.visible = down > 0.002;
    skyU.uMix.value = down;
    halo.material.opacity = 1 - down;            // the glow round the planet gives way to the sky
    halo.visible = down < 0.998;
    skyU.uCam.value.copy(camera.position);
    skyU.uTurn.value.setFromMatrix4(globe.matrixWorld).transpose();
    // The sun and the moon are the backdrop: a set size on the screen, on an arc across the top of the stage that each
    // travels with its hour, rising on the right; drawn behind everything else, so
    // zooming never moves them or makes them smaller. On the first screen the arc spans the stage from under the
    // wordmark; down by the car it rises from the planet's edge.
    camera.updateMatrixWorld();
    camD.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const zenith = (mode === 'race' ? hudEnd : winTop) + U * SKY.top;
    let horizon = winTop + SKY.band * (winBot - winTop);
    if (down > 0) {                              // where the planet's edge straight ahead stands on the screen
      const rc = camera.position.length(), a = Math.acos(clamp(R / rc, -1, 1));
      skyP.copy(camera.position).normalize();
      skyF.copy(camD).addScaledVector(skyP, -camD.dot(skyP)).normalize();
      skyF.multiplyScalar(Math.sin(a) * R).addScaledVector(skyP, Math.cos(a) * R).project(camera);
      horizon += ((1 - skyF.y) / 2 * H - horizon) * down;
    }
    const depth = camera.far * SKY.depth, lens = 2 * depth * Math.tan(camera.fov * Math.PI / 360) / H;
    const place = (obj, d, hour, px) => {
      const th = Math.PI * (hour - 6) / 12;
      const x = W / 2 + W * SKY.wide * Math.cos(th) - (mode === 'race' ? 0 : side * W), y = horizon - Math.max(0, horizon - zenith) * Math.sin(th);   // the sky pans with the view
      skyF.set(x / W * 2 - 1, 1 - y / H * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      obj.position.copy(camera.position).addScaledVector(skyF, depth / Math.max(0.2, skyF.dot(camD)));
      obj.scale.setScalar(px * lens);
      return focusW.dot(d);                      // how high it stands over the place in view
    };
    sunDisc.material.opacity = smooth(-SKY.fade, SKY.fade, place(sunDisc, sunW, heav.hour, SKY.sun * W / SUN_DISC));
    sunDisc.quaternion.copy(camera.quaternion);
    const moonShown = smooth(-SKY.fade, SKY.fade, place(moonBall, moonW, heav.hour + 12 + 3 * Math.sin(heav.ps), SKY.moon * W / 2 * (space ? 1.8 : 1)));
    moonBall.material.opacity = moonShown;
    moonBall.visible = moonShown > 0.002; sunDisc.visible = sunDisc.material.opacity > 0.002;
    moonBall.material.transparent = moonShown < 0.999;
  }

  /* ---------- the race: the planet rolls under a camera that rides behind your car ---------- */
  // How high above the car the camera rides, its field of view, how far down the stage the planet's edge sits, and where
  // the car is held: `car` of the way down the picture under the readout (a half: in its middle). How far behind the car
  // the camera rides follows from these.
  const VIEW = { alt: 0.75, fov: 50, horizon: 0.27, lowest: 0.45, car: 0.5 };
  const INTRO = 0.9, FLY = 1.5, BEAT = 0.8;    // seconds: the view settling in, the flight down from the first screen, and each count of 3, 2, 1
  let fly = null;                              // where the camera flies down from, when the race starts from the first screen
  // Where your car is held in the scene: on the upper front of the planet, heading away over the top, so that
  // zooming in from the first screen comes straight down behind it.
  const HOLD = 34 * Math.PI / 180;
  const nW = new T3.Vector3(0, Math.sin(HOLD), Math.cos(HOLD)), cW = new T3.Vector3(0, Math.cos(HOLD), -Math.sin(HOLD)), qRace = new T3.Quaternion();
  basisQuat([nW.x, nW.y, nW.z], [cW.x, cW.y, cW.z], qRace);
  let kick = 0, shake = 0;
  // Seen from `alt` above the car's place and `b` (radians round the planet) behind it: how far below the planet's edge
  // ahead the car shows, as an angle (each an angle from the car's up toward its front)
  const edgeAt = (alt, b) => Math.PI - b - Math.asin(R / (R + alt));
  const carBelowEdge = (alt, b) => Math.atan2((R + alt) * Math.sin(b), R - (R + alt) * Math.cos(b)) - edgeAt(alt, b);
  function raceCamera(k) {                     // k runs 0 to 1 as the view settles in from higher up
    const alt = VIEW.alt * raceZoom * (1 + (1 - k) * 1.1), tan = Math.tan(VIEW.fov * Math.PI / 360);
    // The planet's edge ahead sits under the readout, with room for the status line and the count, on any screen, and
    // the car in the middle of the picture below it: the camera rides as far behind as puts them there.
    const at = Math.min(VIEW.lowest, Math.max(VIEW.horizon, (hudEnd + U * 24) / H));
    const top = Math.min(hudEnd / H, at), mid = top + (1 - top) * VIEW.car;
    const want = Math.atan((1 - 2 * at) * tan) + Math.atan((2 * mid - 1) * tan);
    let lo = 0.02, hi = 0.6;                   // the further behind, the nearer the car shows to the edge
    for (let n = 0; n < 20; n++) { const b = (lo + hi) / 2; if (carBelowEdge(alt, b) > want) lo = b; else hi = b; }
    const behind = (lo + hi) / 2 + (1 - k) * 0.06;
    camera.position.copy(nW).multiplyScalar(Math.cos(behind)).addScaledVector(cW, -Math.sin(behind)).multiplyScalar(R + alt);
    if (shake > 0.0005) { camera.position.x += jitter(shake); camera.position.y += jitter(shake); }
    const look = edgeAt(alt, behind) + Math.atan((1 - 2 * at) * tan);
    wp.copy(camera.position).addScaledVector(nW, Math.cos(look)).addScaledVector(cW, Math.sin(look));
    camera.up.copy(cW);
    camera.lookAt(wp);
    camera.fov = VIEW.fov + kick;
    camera.near = 0.05; camera.far = 12;       // out to the sky round the planet
    camera.aspect = W / H;
    camera.clearViewOffset();
    lensDone();
  }
  function sunFor(racing) {                    // in the race the shadows only need to cover the side in view, so they get sharper
    const s = sun.shadow.camera, reach = racing ? 1.2 : 1.7 * R;
    s.left = s.bottom = -reach; s.right = s.top = reach;
    if (racing) sun.target.position.copy(nW).multiplyScalar(R - 0.38); else sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
    s.updateProjectionMatrix();
  }

  const tell = (kind) => { rs.tally[kind] = (rs.tally[kind] || 0) + 1; rs.hooks.note(kind); };   // a word to the page, and a count of each kind
  const rs = { tally: {}, phase: 'off', t: 0, n: 0, clock: 0, left: 0, gates: 0, keys: {}, paused: false, told: false, hudAt: 0, bumpAt: 0, low: false, hooks: null };
  // Your car. Its travel direction (d) and its heading (h) are apart by the slip angle (beta): in a drift the tail swings out.
  const pl = { p: [0, 0, 1], d: [0, 1, 0], h: [0, 1, 0], cam: [0, 1, 0], v: 0, beta: 0, car: newCar(), roll: 0, rollV: 0, pitch: 0, steer: 0, alat: 0, alon: 0,
    i: 0, u: 0, lat: 0, lap: 0, charge: 0, flips: 0, boost: 0, boostFor: 0, off: 0, wrong: 0, stuck: 0, down: 0, sink: 0, fell: false, blink: 0, dist: 0,
    auto: false, held: false, drifting: false, sprayed: false };
  const rivals = [];
  const progress = (c) => c.lap * M + c.u;
  let gateAt = [];                              // the samples of the road where the checkpoints stand

  function startRace(hooks, flying) {
    morphEnd();
    // From the first screen the camera flies down to your car; from a restart (behind a blink) it settles in from above.
    fly = flying && !reduceMotion.matches ? { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov, near: camera.near, far: camera.far, x: offX, y: offY, globe: globe.quaternion.clone() } : null;
    build = null; focus = null; dragId = null; spinning = false; pinch = null; showing = bareShow = false;
    pts.clear();
    omega.set(0, 0, 0);
    holds.clear();
    globe.scale.setScalar(1); blob.scale.setScalar(1); halo.scale.setScalar(1);
    mode = 'race';
    Object.assign(rs, { tally: {}, phase: 'intro', intro: fly ? FLY : INTRO, t: 0, n: 0, clock: 0, gates: 0, keys: {}, paused: false, told: false, hudAt: 0, bumpAt: -1, low: false, hooks });
    job = null; queue.length = 0;
    const slots = [0.045, 0.085, 0.125, 0.165].map(back);
    rivals.length = 0;
    cur.rivals.forEach((r, k) => {
      const lane = k % 2 ? -LANE : LANE;
      rivals.push(Object.assign(aiBody(cur, slots[k], lane, 0), { obj: rivalCars[k], name: r.name, style: r.style, lap: slots[k] > M / 2 ? -1 : 0, slip: 0, pace: cur.lapTime / r.lap,
        wait: 0.05 + 0.1 * k, dist: cumGap(slots[3], slots[k]), tag: 0 }));
      rivalCars[k].visible = true; rivalCars[k].scale.setScalar(fly ? 0.001 : 1);
      raceTags[k].text.textContent = r.name;
    });
    for (const r of rivals) showCar(r.obj, r, true);
    const at = trackAt(slots[3]);
    Object.assign(pl, { p: norm(add(at.p, scale(cross(at.p, at.t), -LANE))), d: at.t.slice(), h: at.t.slice(), cam: at.t.slice(), v: 0, beta: 0, car: newCar(), roll: 0, rollV: 0, pitch: 0, steer: 0, alat: 0, alon: 0,
      i: wrap(Math.floor(slots[3])), u: slots[3], lat: -LANE, lap: slots[3] > M / 2 ? -1 : 0, charge: 0, flips: 0, boost: 0, boostFor: 0, off: 0, wrong: 0, stuck: 0, down: 0, sink: 0, fell: false, blink: 0, dist: 0,
      auto: 'bot' in DEV, held: false, drifting: false, sprayed: false });
    gateAt = cur.gatesOf(cur.st);
    const first = gateAt.reduce((b, g) => (wrap(g - pl.i) < wrap(b - pl.i) ? g : b), gateAt[0]);
    rs.left = RUN.start + cur.timeBetween(cur.st, pl.i, first);
    playerCar.visible = true; playerCar.scale.setScalar(1);
    head.visible = blob.visible = false;
    for (const d of dust) d.pts.visible = false;
    kick = shake = 0;
    skids.clear();
    placeGates(true);
    sunFor(true);
    layout();
  }
  function leaveRace() {
    mode = 'menu';
    rs.phase = 'off'; rs.paused = false;
    job = null; queue.length = 0;
    holds.clear();
    rivalCars[1].visible = rivalCars[2].visible = false;
    for (const cl of cells) if (cl.tunnel) cl.tunnel.mats.forEach((m) => { m.opacity = 1; });
    raceTags.forEach((tg) => { tg.el.style.opacity = '0'; });
    blob.visible = true;
    skids.clear();
    placeGates(false);
    poseCar(playerCar, 0, 0, 0);
    sunFor(false);
    fly = null;
    zoom = zoomGoal = ZOOM.rest;                 // back on the first screen as it first looks
    if (closeOn) { closeOn = false; onClose(false); }
    yaw = yawGoal = 0;
    quietUntil = performance.now() + 1500;
    layout();
  }
  const cumGap = (a, b) => { const d = cumAt(b) - cumAt(a); return ((d % cur.L) + cur.L) % cur.L; };   // road from a forward to b

  // Where the car is on the road: the nearest sample, how far along it, and how far to the left of the middle.
  const locate = () => locateOn(pl, cur);
  const passed = (a, b, c) => {                // did a move from a to b cross sample c, going forward?
    const step = wrap(b - a + M / 2) - M / 2, d = wrap(c - a);
    return step > 0 && d > 0 && d <= step;
  };
  // A checkpoint: time on the clock for the stretch to the next one, a little less each time.
  function checkpoint(g) {
    const next = gateAt.reduce((b, x) => (wrap(x - g - 1) < wrap(b - g - 1) ? x : b), gateAt[0]);
    const add = cur.bonusShare(rs.gates) * cur.timeBetween(cur.st, g, next);
    rs.left += add; rs.gates++; rs.low = false;
    rs.hooks.gate(rs.gates, add);
    const at = trackAt(g), palette = cur.biome.dust.map(rgb);
    for (let k = 0; k < 30; k++) {
      const up = 0.12 + Math.random() * 0.2, e = R + 0.12 + at.e;
      emit([at.p[0] * e, at.p[1] * e, at.p[2] * e], [at.p[0] * up + jitter(0.16), at.p[1] * up + jitter(0.16), at.p[2] * up + jitter(0.16)], palette[k % palette.length], 0.03, 0.9, -0.4, 0.5, 1);
    }
  }
  function putBack(wait, why) {
    pl.down = wait; pl.fell = why === 'splash';
    tell(why);
  }
  // What the road ahead asks for: the bend coming up (signed, positive to the left), and the speed the
  // tyres can carry into everything within braking reach.
  function lookAhead(st, i, v) {
    let bend = 0, w = 0, peak = 0, s = 0;
    const near = 0.03 + v * 0.42;
    for (let j = 0; j < 120 && s < near; j++) {
      const k = (i + j) % M, f = 1 - s / near * 0.5;
      s += st.ds[k];
      bend += st.K[k] * f; w += f;
      if (Math.abs(st.K[k]) > Math.abs(peak)) peak = st.K[k];
    }
    return { bend: bend / (w || 1), peak };
  }
  // The point the driver steers for: a little way down the road, on the inside of the bend coming up.
  function pursue(st, i, v, line, o) {
    let j = i, s = 0;
    const reach = 0.05 + v * 0.3;
    while (s < reach) { s += st.ds[j]; j = (j + 1) % M; }
    const q = norm(add(st.P[j], scale(st.B[j], line))), p = o.p, d = o.d, left = cross(p, d);
    const w = sub(q, scale(p, dot(q, p))), len = Math.hypot(w[0], w[1], w[2]) || 1e-6;
    return 2 * dot(w, left) / (len * len);   // the curvature of the arc through the car and that point
  }
  const rotateTo = (v, p, ang) => {            // v turned by ang about p, to the left
    const l = cross(p, v), c = Math.cos(ang), s = Math.sin(ang);
    return [v[0] * c + l[0] * s, v[1] * c + l[1] * s, v[2] * c + l[2] * s];
  };
  /* Every car, yours and the AI drivers': a body on four tyres on the planet's face, and nothing else moves it. It keeps
     its speed and its spin; each axle's tyres push it by how far they slip, up to the grip of the load on them, the load
     moving to the front under braking and to the back under power. The rear wheels drive, and the engine's pull uses
     up their grip, so power in a bend steps the tail out; the handbrake locks them, and a locked tyre only slides.
     The steering turns the front wheels away from where the front of the car is going, as a driver's hands would with
     the wheels' caster pulling them straight: let go, and they run with the slide and the tail comes back by itself;
     hold the turn, and the car rotates. The driver's foot is on the throttle, off it for the brakes, easing it when the
     rear tyres slide too far. A drift is not made: it is what this does on a slick road. */
  const CAR = DRIVE.car;
  const carTyre = (a) => Math.sin(CAR.tyre.shape * Math.atan(CAR.tyre.stiff * a));    // grip used (of the most) at slip a
  const TYRE_PEAK = Math.tan(Math.PI / 2 / CAR.tyre.shape) / CAR.tyre.stiff;             // the slip at the most grip
  function newCar(v = 0) { return { vx: v, vy: 0, r: 0, s: 0, delta: 0, drift: 0, flips: 0, was: 0, since: 9, spin: 0, th: 1, ax: 0, ay: 0, om: 0, front: 0, slip: 0, ang: 0 }; }
  // One step in the car's own frame (x ahead, y to its left). steer: -1 to 1, left positive; brake, and hand the
  // handbrake, each on or off; top: its top speed here; grip: the share of grip under it.
  function carStep(c, dt, steer, brake, hand, top, grip) {
    const C = CAR, D = C.drift, a = C.a, b = C.b, L = a + b, I = C.gyr;
    const v = Math.hypot(c.vx, c.vy), fwd = Math.max(Math.abs(c.vx), C.floor);
    // the steering wheel: over at ramp[0] standing to ramp[1] at speed, back at ramp[2]
    const on = Math.abs(steer) > Math.abs(c.s) && Math.sign(steer) === Math.sign(c.s || steer);
    const rate = on ? C.ramp[0] + (C.ramp[1] - C.ramp[0]) * clamp(v / C.ramp[3], 0, 1) : C.ramp[2];
    c.s += clamp(steer - c.s, -rate * dt, rate * dt);
    // the throttle: off for the brakes and the handbrake; eased as the rear tyres slide past `ease` and lifted a little
    // when the front tyres are past their grip
    const rs = Math.abs(c.slip), th = hand || brake ? 0 : clamp(1 - (rs - C.foot.ease) / C.foot.span, C.foot.least, 1) * (c.front > 1.1 ? C.foot.lift : 1);
    c.th += (th - c.th) * (1 - Math.exp(-dt * C.foot.rate));
    // the load on each axle (as a share of the car's weight, times the grip), moved by the pull along the car
    const g = C.grip * grip;
    const nf = g * Math.max(0.1, b / L - C.transfer * c.ax / g), nr = g * C.rear * Math.max(0.1, a / L + C.transfer * c.ax / g);
    // the engine, through the rear wheels; the brakes on all four, `front` of them on the front; the air and the road
    const drive = c.th * DRIVE.power * (c.pw || 1) * Math.max(0, 1 - Math.pow(Math.max(c.vx, 0) / top, C.curve)) - (c.vx > top ? (c.vx - top) * 1.6 : 0);
    const bk = brake ? C.brake * g : 0, sx = Math.sign(c.vx), slowF = Math.min(Math.abs(c.vx) / dt * 0.5, bk * C.front), slowR = Math.min(Math.abs(c.vx) / dt * 0.5, bk * (1 - C.front));
    const drag = C.roll * c.vx * (1 - c.th);
    // the rear tyres: rolling, their grip shared between the pull along the car and across it; locked, sliding
    const rvx = c.vx, rvy = c.vy - b * c.r, aRear = Math.atan2(rvy, fwd);
    const ang = v > 0.015 ? -aRear : 0;         // how far the car is sideways: its tail out to the right, for a drift to the left
    let fxr, fyr;
    if (hand && v > 0.005) {
      const sp = Math.hypot(rvx, rvy) || 1, f = C.locked * nr;
      fxr = -f * rvx / sp; fyr = -f * rvy / sp;
    } else {
      const want = drive - sx * slowR, cap = nr;
      fxr = clamp(want, -cap, cap);                                   // more than that spins (or locks) the wheels
      fyr = -Math.sqrt(Math.max(0, cap * cap - (C.circle * fxr) ** 2)) * carTyre(aRear);
    }
    fxr -= drag;
    // the front wheels: the steering turns them as far as the tightest turn the tyres can hold at this speed needs, and
    // the slip of their most grip times `over` on top (faded in up to `lockFade` of speed), at most `lock`; the caster
    // and the driver's hands turn them with the slide, so they keep pointing about where the car goes
    const thF = Math.atan2(c.vy + a * c.r, fwd);
    const reach = Math.min(C.lock, Math.atan(L * Math.min(C.klow, g / Math.max(v * v, 1e-4))) + TYRE_PEAK * C.over * Math.min(1, v / C.lockFade));
    // and the driver's hands catch the slide: past the angle the steering asks for (`hands.angle` at full), or the
    // other way past `slack`, seen up to `lead` seconds ahead (less when the car is nearly straight), they turn the
    // wheels out of it
    const Hd = C.hands, tgt = c.s * Hd.angle, seen = ang + Hd.lead * Math.min(1, Math.abs(ang) / Hd.slack) * (ang - c.ang) / dt;
    const past = seen - clamp(seen, Math.min(0, tgt) - (tgt < 0 ? 0 : Hd.slack), Math.max(0, tgt) + (tgt > 0 ? 0 : Hd.slack));
    const aim = clamp(C.caster * aRear + c.s * reach - Hd.catch * past, -C.lock, C.lock);
    c.delta += clamp(aim - c.delta, -C.rate * dt, C.rate * dt);
    const aF = thF - c.delta, fxf = -sx * slowF, latF = Math.sqrt(Math.max(0, nf * nf - fxf * fxf));
    const fyf = -latF * carTyre(aF), cd = Math.cos(c.delta), sd = Math.sin(c.delta);
    c.front = Math.abs(aF) / TYRE_PEAK;   // over 1: the front tyres are past their grip
    // the car answers: its spin, and its speed ahead and sideways
    const FX = fxr + fxf * cd - fyf * sd, FY = fyr + fyf * cd + fxf * sd, r0 = c.r;
    c.r += dt * (a * (fyf * cd + fxf * sd) - b * fyr) / I;
    const vx = c.vx;
    c.vx += dt * (FX + c.vy * r0);
    c.vy += dt * (FY - vx * r0);
    const v2 = Math.max(c.vx * c.vx + c.vy * c.vy, 1e-4);
    c.om = v2 > 1e-3 ? (FY * c.vx - FX * c.vy) / v2 : c.r;   // how fast the travel turns
    c.ax += (FX - c.ax) * (1 - Math.exp(-dt * 8));
    c.ay += (c.om * Math.sqrt(v2) - c.ay) * (1 - Math.exp(-dt * 12));
    c.slip = aRear; c.ang = ang;
    // what the car is doing, for the eye and the score: sideways past `enter`, fast enough, it is drifting, until it is
    // under `out`; a drift the other way within `link` seconds of the last is a link
    c.since += dt;
    if (!c.drift) {
      if (Math.abs(ang) > D.enter && v > D.speed) {
        c.drift = Math.sign(ang);
        if (c.was && c.drift !== c.was && c.since < D.link) c.flips++;
      }
    } else if (Math.abs(ang) < D.out || v < D.least || Math.sign(ang) !== c.drift) {
      c.was = c.drift; c.since = 0; c.drift = 0;
      if (Math.abs(ang) > D.enter && v > D.speed) { c.drift = Math.sign(ang); c.flips++; }    // straight over into the other way
    }
  }
  // The car rolls on along the planet's face for dt, its heading carried with it and turned by its spin.
  function carMove(o, dt) {
    const c = o.car, l = cross(o.p, o.h);
    o.p = norm(add(o.p, scale(add(scale(o.h, c.vx), scale(l, c.vy)), dt)));
    o.h = rotateTo(norm(sub(o.h, scale(o.p, dot(o.h, o.p)))), o.p, (c.r + c.spin) * dt);
  }
  // Each corner of the car against a wall `wall` out from the road's middle (b the road's left, o.lat the car's middle
  // left of it): pushed back out, and the corner's blow turns the whole car. Gives the speed of the worst blow.
  function carWalls(o, b, wall) {
    const c = o.car, [hl, hw] = CAR.half, W = CAR.wall;
    let blow = 0;
    for (let it = 0; it < 2; it++) {
      const l = cross(o.p, o.h);
      let worst = null;
      for (const [x, y] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]]) {
        const lat = o.lat + x * dot(o.h, b) + y * dot(l, b), d = Math.abs(lat) - wall;
        if (d > 0 && (!worst || d > worst.d)) worst = { x, y, d, side: Math.sign(lat) };
      }
      if (!worst) break;
      const n = scale(b, -worst.side), { x, y } = worst;             // out of the wall, toward the road
      o.p = norm(add(o.p, scale(n, worst.d)));
      o.h = norm(sub(o.h, scale(o.p, dot(o.h, o.p))));
      o.lat -= worst.side * worst.d;
      const nx = dot(n, o.h), ny = dot(n, l), vcx = c.vx - c.r * y, vcy = c.vy + c.r * x, vn = vcx * nx + vcy * ny;
      if (vn >= 0) continue;
      const rn = x * ny - y * nx, j = -(1 + W.give) * vn / (1 + rn * rn / CAR.gyr);
      const tx = -ny, ty = nx, rt = x * ty - y * tx, vt = vcx * tx + vcy * ty;
      const jt = clamp(-vt / (1 + rt * rt / CAR.gyr), -W.rub * j, W.rub * j);
      c.vx += j * nx + jt * tx; c.vy += j * ny + jt * ty;
      c.r += (rn * j + rt * jt) / CAR.gyr;
      blow = Math.max(blow, -vn);
    }
    return blow;
  }
  // The autopilot, for tests, for the AI drivers' first lessons and for your car once the clock has run out: it steers
  // for a point down the road as a person would, more when the car turns less than that asks and less when it turns
  // more, and brakes when the bend coming up is too tight for its speed. drifter: it comes into the tight bends faster
  // and throws the car in with full steering and a pull on the handbrake, so the tail goes. It passes the cars in front (others: each with u and
  // lat) on the side away from them.
  function autopilot(o, st, drifter, others = []) {
    const c = o.car, v = Math.hypot(c.vx, c.vy), ahead = lookAhead(st, o.i, v + 0.05), P = DRIVE.auto;
    let line = clamp(ahead.bend * 0.001125, -0.015, 0.015);
    for (const x of others) {
      const gap = (wrap(x.u - o.u + M / 2) - M / 2) * st.ds[o.i];
      if (gap > -0.075 && gap < 0.175 && Math.abs(x.lat - o.lat) < 0.0375) line = x.lat > 0 ? -0.0225 : 0.0225;
    }
    const need = pursue(st, o.i, v, line, o);
    const most = Math.min(CAR.klow, CAR.grip / Math.max(v * v, 0.000625)), turns = v > 0.02 ? c.om / v : need;
    const tight = drifter && Math.abs(ahead.peak) > P.tight;
    let steer = clamp((need + P.gain * (need - turns)) / most, -1, 1), hand = false;
    if (tight && Math.abs(need) > most * P.commit) {
      steer = Math.sign(need);
      hand = v > P.kick[0] && c.ang * steer < P.kick[1];          // a pull on the handbrake starts the slide
    }
    const safe = Math.sqrt(CAR.grip * P.fast / Math.max(Math.abs(ahead.peak), 1)) + (tight ? P.margin : 0);
    return [steer, v > safe && !hand, hand];
  }
  /* ---------- the AI drivers: a small neural network at the wheel of the same car as yours ----------
     It drives by the same rules, on the same tyres, with the same brakes and handbrake, the same walls and the same
     boosts. Its weights were learned by driving: first by copying the autopilot, then over many hours of racing on many
     planets, kept where it got further, cleaner, smoother and more sideways. */
  // The car's place on the road: the nearest sample, a little back or well ahead of where it was, how far left of the
  // middle it is, and its laps.
  function locateOn(o, st) {
    const P = st.P, p = o.p, was = o.i;
    let bi = was, best = -2;
    for (let j = -6; j <= 14; j++) {
      const i = wrap(was + j), q = P[i], d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      if (d > best) { best = d; bi = i; }
    }
    if (bi < was - M / 2) o.lap++; else if (bi > was + M / 2) o.lap--;
    o.i = bi;
    const q = P[bi], t = st.T[bi], b = st.B[bi], rx = p[0] - q[0], ry = p[1] - q[1], rz = p[2] - q[2];
    const along = rx * t[0] + ry * t[1] + rz * t[2];
    o.lat = rx * b[0] + ry * b[1] + rz * b[2];
    o.u = bi + clamp(along / st.ds[along < 0 ? (bi + M - 1) % M : bi], -0.5, 0.5);
  }
  // The walls at a sample of the road, as far out from its middle as they stand: a tunnel's, a bridge's parapets over
  // land, a cutting's or a canyon's; none in the open.
  function wallAt(st, i) {
    const deck = st.E[i] > 0.008, wet = deck && st.bank[i] < 1;
    return st.tun[i] > 0.6 ? CAR.walls.tube : (deck && !wet) || st.E[i] < -0.006 ? CAR.walls.side : st.gorge && st.gorge[i] > 0.5 ? CAR.walls.canyon : 0;
  }
  // What the AI sees, each a number about 1 at most: its speed, and as a share of its top speed; how far the car is
  // sideways to where it goes, how fast it turns and its travel turns; where it is across the road and which way it
  // points along it; its drift, its steering and its front wheels; the bends at AI.bends down the road and where the
  // road's middle lies at AI.aims, as seen from the car; walls beside it and grass under it; and the nearest car round
  // it (AI.traffic behind to ahead): how far along, how far across and how much faster.
  function aiSee(o, st, others, top) {
    const c = o.car, v = Math.hypot(c.vx, c.vy), i = o.i, t = st.T[i], b = st.B[i], p = o.p, h = o.h, l = cross(p, h);
    const x = [v / 0.25, v / Math.max(top, 0.02), c.ang, c.r * 0.25, c.om * 0.25, o.lat / HW, Math.atan2(dot(h, b), dot(h, t)), c.drift, c.s, c.delta / CAR.lock];
    const B = AI.bends, A = AI.aims;
    let j = i, s = 0, nb = 0, na = 0;
    while (nb < B.length || na < A.length) {
      s += st.ds[j]; j = (j + 1) % M;
      while (nb < B.length && s >= B[nb]) { x.push((st.K[(j + M - 1) % M] + st.K[j] + st.K[(j + 1) % M]) / 30); nb++; }
      while (na < A.length && s >= A[na]) { const q = st.P[j], r = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; x.push(Math.atan2(dot(r, l), dot(r, h))); na++; }
    }
    x.push(wallAt(st, i) ? 1 : 0, Math.abs(o.lat) > HW + 0.006 ? 1 : 0);
    let near = null, gap = 0;
    for (const w of others) {
      if (w === o || w.down > 0) continue;
      const g = (wrap(w.u - o.u + M / 2) - M / 2) * st.ds[i];
      if (g < AI.traffic[0] || g > AI.traffic[1] || Math.abs(w.lat - o.lat) > 0.08 || Math.abs(st.E[w.i] - st.E[i]) > 0.03) continue;
      if (!near || Math.abs(g) < Math.abs(gap)) { near = w; gap = g; }
    }
    if (near) x.push(gap / AI.traffic[1], (near.lat - o.lat) / HW, (near.v - v) / 0.1); else x.push(1, 0, 0);
    return x;
  }
  // The network: layers of AI.layers, tanh between them; its weights in order, each layer's by row and then its biases.
  function aiNet(x, net) {
    const L = AI.layers;
    let k = 0, a = x;
    for (let n = 1; n < L.length; n++) {
      const out = new Array(L[n]);
      for (let r = 0; r < L[n]; r++) { let z = 0; for (let q = 0; q < L[n - 1]; q++) z += net[k++] * a[q]; out[r] = z; }
      for (let r = 0; r < L[n]; r++) { out[r] += net[k++]; if (n < L.length - 1) out[r] = Math.tanh(out[r]); }
      a = out;
    }
    return a;
  }
  // the weights are all there and all numbers (else the autopilot drives the AI cars)
  const aiReady = AI_NET.length === AI.layers.reduce((n, w, k) => (k ? n + w * (AI.layers[k - 1] + 1) : 0), 0) && AI_NET.every(Number.isFinite);
  // and what it does: steer (-1 right to 1 left), brake, handbrake
  function aiThink(x, net = AI_NET) { const y = aiNet(x, net); return [Math.tanh(y[0]), y[1] > 0, y[2] > 0]; }
  // An AI driver and its car at the start, or put back on the road: at sample i, `lat` across it, going `v`.
  function aiNewCar(st, i, lat, v) {
    const p = norm(add(st.P[i], scale(st.B[i], lat)));
    const o = { p, h: st.T[i].slice(), d: st.T[i].slice(), i, u: i, lat, lap: 0, car: newCar(v), v, think: 0, act: [0, false, false], dist: 0,
      wrong: 0, stuck: 0, charge: 0, flips: 0, boost: 0, boostFor: 0, down: 0 };
    locateOn(o, st);
    return o;
  }
  // One step of an AI car on road st with `top` its top speed (others: the cars round it): it looks and decides AI.rate
  // times a second, drives, keeps to the road, takes its drift boosts and the pads as you do, and says how it went: its
  // worst knock on a wall, and why it must be put back on the road, if it must. stop: the race is over, it brakes to a
  // stop and steers on.
  function aiDrive(o, st, h, top, others, net = AI_NET, stop = false) {
    const c = o.car;
    o.think -= h;
    if (o.think <= 0) { o.think += 1 / AI.rate; o.act = net === AI_NET && !aiReady ? autopilot(o, st, true, others.filter((w) => w !== o)) : aiThink(aiSee(o, st, others, top), net); }
    const [steer, pedal, hand] = o.act, brake = pedal || stop, i = o.i, uWas = o.u;
    const over = Math.abs(o.lat) - (HW + 0.006), wall = wallAt(st, i), wet = st.E[i] > 0.008 && st.bank[i] < 1;
    let tp = stop ? 0.01 : top;
    if (o.boostFor > 0) { o.boostFor -= h; tp *= 1 + o.boost; }
    if (over > 0) tp *= DRIVE.rough;
    const n = Math.ceil(h * CAR.steps - 1e-6), dt = h / n;
    for (let k = 0; k < n; k++) { carStep(c, dt, steer, brake, hand, tp, (over > 0 ? CAR.grass : 1) * hz.grip); carMove(o, dt); }
    locateOn(o, st);
    const blow = wall ? carWalls(o, st.B[o.i], wall) : 0;
    o.v = Math.hypot(c.vx, c.vy);
    o.d = o.v > 0.005 ? norm(add(scale(o.h, c.vx), scale(cross(o.p, o.h), c.vy))) : o.h.slice();
    o.dist += (wrap(o.u - uWas + M / 2) - M / 2) * st.ds[o.i];
    const drifting = c.drift !== 0 && Math.abs(c.ang) > 0.15, linked = c.flips !== o.flips;
    o.flips = c.flips;
    if (o.charge > 0 && (!c.drift || linked)) {
      if (o.charge >= DRIVE.charge) [o.boost, o.boostFor] = o.charge >= DRIVE.big ? DRIVE.boost.big : DRIVE.boost.small;
      o.charge = 0;
    }
    if (drifting) o.charge += h;
    o.wrong = dot(o.d, st.T[o.i]) < -0.2 ? o.wrong + h : 0;
    o.stuck = o.v < CAR.stuck[0] ? o.stuck + h : 0;
    const out = Math.abs(o.lat) - (HW + 0.006);
    const back = !Number.isFinite(o.lat + o.v) ? 'far' : wet && Math.abs(o.lat) > HW + 0.015 ? 'splash' : out > 0.047 ? 'far' : o.wrong > 0.8 ? 'wrong' : o.stuck > CAR.stuck[1] ? 'stuck' : null;
    return { blow, back };
  }
  // Two cars against each other (each with p, h, car and i), each a box the size of a car. Where they overlap they are
  // pushed apart across the side they overlap least on, and the blow, at the corner that hit, turns and slows each; b
  // is `mass` times as heavy as a. Gives how fast they met (0: they did not touch).
  function carsHit(a, b, st, mass = 1) {
    const d0 = sub(b.p, a.p);
    if (!(dot(d0, d0) <= 0.005625)) return 0;    // too far apart for the two boxes to touch
    if (Math.abs(Math.max(0, st.E[a.i]) - Math.max(0, st.E[b.i])) > 0.03) return 0;   // one on a bridge, the other under it
    const p = a.p, [HL, HWc] = CAR.half, d = sub(d0, scale(p, dot(d0, p)));
    const ha = a.h, la = cross(p, ha), hb = norm(sub(b.h, scale(p, dot(b.h, p)))), lb = cross(p, hb);
    let best = null;
    for (const ax of [ha, la, hb, lb]) {
      const reach = HL * (Math.abs(dot(ha, ax)) + Math.abs(dot(hb, ax))) + HWc * (Math.abs(dot(la, ax)) + Math.abs(dot(lb, ax)));
      const gap = dot(d, ax), deep = reach - Math.abs(gap);
      if (deep <= 0) return 0;                   // a side the boxes do not overlap on: no touch
      if (!best || deep < best.deep) best = { n: gap < 0 ? scale(ax, -1) : ax, deep };
    }
    const n = best.n, sg = (x) => (x < 0 ? -1 : 1);
    // where they touch: b's corner deepest into a, if it is inside a, else a's deepest into b (from a's middle)
    const theirs = sub(d, add(scale(hb, HL * sg(dot(hb, n))), scale(lb, HWc * sg(dot(lb, n)))));
    const inside = Math.abs(dot(theirs, ha)) <= HL + 0.001 && Math.abs(dot(theirs, la)) <= HWc + 0.001;
    const cp = inside ? theirs : add(scale(ha, HL * sg(dot(ha, n))), scale(la, HWc * sg(dot(la, n)))), cb = sub(cp, d);
    const wa = mass / (1 + mass);
    a.p = norm(add(a.p, scale(n, -best.deep * wa))); a.h = norm(sub(a.h, scale(a.p, dot(a.h, a.p))));
    b.p = norm(add(b.p, scale(n, best.deep * (1 - wa)))); b.h = norm(sub(b.h, scale(b.p, dot(b.h, b.p))));
    const A = a.car, Bc = b.car, H = CAR.hit, I = CAR.gyr;
    const xa = dot(cp, ha), ya = dot(cp, la), xb = dot(cb, hb), yb = dot(cb, lb);
    const va = add(scale(ha, A.vx - A.r * ya), scale(la, A.vy + A.r * xa)), vb = add(scale(hb, Bc.vx - Bc.r * yb), scale(lb, Bc.vy + Bc.r * xb));
    const rel = sub(va, vb), vn = dot(rel, n);
    if (vn <= 0) return 0;                       // already parting
    const t = cross(p, n), arm = (x, y, e) => x * dot(e, la) - y * dot(e, ha), armB = (x, y, e) => x * dot(e, lb) - y * dot(e, hb);
    const rna = arm(xa, ya, n), rnb = armB(xb, yb, n), rta = arm(xa, ya, t), rtb = armB(xb, yb, t);
    const j = (1 + H.give) * vn / (1 + 1 / mass + rna * rna / I + rnb * rnb / I / mass);
    const jt = clamp(-dot(rel, t) / (1 + 1 / mass + rta * rta / I + rtb * rtb / I / mass), -H.rub * j, H.rub * j);
    const J = add(scale(n, -j), scale(t, jt));   // the blow on a; b takes the opposite
    A.vx += dot(J, ha); A.vy += dot(J, la); A.r += (xa * dot(J, la) - ya * dot(J, ha)) / I;
    Bc.vx -= dot(J, hb) / mass; Bc.vy -= dot(J, lb) / mass; Bc.r -= (xb * dot(J, lb) - yb * dot(J, hb)) / I / mass;
    return vn;
  }
  // What steers the car: a finger on the left or right half of the picture, or the keys. Both halves at once brake.
  function controls() {
    let l = !!rs.keys.left, r = !!rs.keys.right, both = false;
    for (const side of holds.values()) { if (side > 0) l = true; else r = true; }
    if ([...holds.values()].some((x) => x > 0) && [...holds.values()].some((x) => x < 0)) both = true;
    return [both || (l && r) ? 0 : l ? 1 : r ? -1 : 0, both || !!rs.keys.brake, !!rs.keys.hand];
  }
  function drive(h) {
    const st = cur, c = pl.car;
    if (pl.blink > 0) pl.blink -= h;
    if (pl.down > 0) {                          // off the road for good, or in the water: a moment later the car is back on the road
      pl.down -= h; c.vx = c.vy = c.r = 0; pl.v = 0;
      if (pl.fell) pl.sink += h * 0.09;
      if (pl.down <= 0) {
        const i = pl.i;
        pl.p = st.P[i].slice(); pl.d = st.T[i].slice(); pl.h = st.T[i].slice(); pl.car = newCar(st.v[i] * 0.5); pl.v = pl.car.vx;
        pl.beta = pl.off = pl.wrong = pl.stuck = pl.sink = pl.charge = pl.flips = 0; pl.fell = false; pl.blink = 1;
      }
      return;
    }
    locate();
    const i = pl.i, uWas = pl.u;
    let [steer, brake, hand] = controls();
    if (pl.auto) [steer, brake, hand] = autopilot(pl, st, DEV.bot === 'drift', rivals);
    pl.held = steer !== 0 || brake || hand;
    // the road under the car: grass off it, walls in a tunnel, on a bridge over land and in a cutting
    const over = Math.abs(pl.lat) - (HW + 0.006), wet = st.E[i] > 0.008 && st.bank[i] < 1, wall = wallAt(st, i);
    let top = rs.phase === 'done' ? 0.01 : cur.vmax * 1.04;          // the clock ran out: the car rolls to a stop
    if (pl.boostFor > 0) { pl.boostFor -= h; top *= 1 + pl.boost; }
    if (over > 0) { top *= DRIVE.rough; if (!pl.off) tell('off'); pl.off += h; } else pl.off = 0;
    const n = Math.ceil(h * CAR.steps - 1e-6), dt = h / n;
    for (let k = 0; k < n; k++) { carStep(c, dt, steer, brake, hand, top, (over > 0 ? CAR.grass : 1) * hz.grip); carMove(pl, dt); }
    locate();
    if (wall) {
      const blow = carWalls(pl, st.B[pl.i], wall);
      if (blow > 0.03) { shake = Math.max(shake, Math.min(0.008, blow * 0.04)); if (rs.clock - rs.bumpAt > 0.4) { rs.bumpAt = rs.clock; tell('bump'); } }
    }
    pl.v = Math.hypot(c.vx, c.vy);
    pl.d = pl.v > 0.005 ? norm(add(scale(pl.h, c.vx), scale(cross(pl.p, pl.h), c.vy))) : pl.h.slice();
    pl.beta = c.ang; pl.steer = c.delta;
    if (rs.phase === 'go') gateAt.forEach((g, s) => { if (passed(uWas, pl.u, g)) { if (!cur.drawn) queue.push((s + 2) % SECTORS); checkpoint(g); } });
    pl.dist += (wrap(pl.u - uWas + M / 2) - M / 2) * st.ds[pl.i];

    // a drift charges a boost; straighten up, or swing over into the next drift, to use it
    const drifting = c.drift !== 0 && Math.abs(c.ang) > 0.15, linked = c.flips !== pl.flips;
    pl.flips = c.flips;
    if (pl.charge > 0 && (!c.drift || linked)) {
      if (pl.charge >= DRIVE.charge) {
        const big = pl.charge >= DRIVE.big;
        [pl.boost, pl.boostFor] = big ? DRIVE.boost.big : DRIVE.boost.small;
        tell(big ? 'boost2' : 'boost');
      }
      pl.charge = 0;
    }
    if (drifting) pl.charge += h;
    pl.drifting = drifting;

    // over the side of a bridge into the water; too far off the road, facing back the way it came, or stuck: back on the road
    pl.wrong = dot(pl.d, st.T[pl.i]) < -0.2 ? pl.wrong + h : 0;
    pl.stuck = pl.v < CAR.stuck[0] && rs.phase === 'go' ? pl.stuck + h : 0;
    const out = Math.abs(pl.lat) - (HW + 0.006);
    if (wet && Math.abs(pl.lat) > HW + 0.015) { putBack(0.9, 'splash'); return; }
    if (out > 0.047 || pl.wrong > 0.8 || pl.stuck > CAR.stuck[1]) { putBack(0.4, 'back'); return; }

    sway(pl, h);

  }
  // The body on its springs: it rolls out of the bend and dips its nose under braking.
  function sway(o, h) {
    const c = o.car, S = CAR.sway;
    o.alon += (c.ax - o.alon) * (1 - Math.exp(-h * 8));
    o.alat += (c.ay - o.alat) * (1 - Math.exp(-h * 10));
    o.rollV += (S.spring * (clamp(o.alat * S.roll, -S.most, S.most) - o.roll) - S.damp * o.rollV) * h;
    o.roll += o.rollV * h;
    o.pitch += (clamp(-o.alon * S.pitch, -S.dip, S.dip) - o.pitch) * (1 - Math.exp(-h * S.rate));
  }
  // An AI car off the road for good, in the water, facing back or stuck goes back on the road where it was, a little
  // later in a race (and blinks as yours does); its place in the race and its laps stay.
  // It takes the middle of the road or a side of it, whichever is furthest from the other cars; with a car on the
  // spot, it waits for it to pass (unless `force`). Says whether it went back.
  function putBackAi(o, st, others, force) {
    const room = (lat) => { const p = norm(add(st.P[o.i], scale(st.B[o.i], lat))); return others.reduce((m, w) => (w === o || w.down > 0 ? m : Math.min(m, Math.hypot(...sub(w.p, p)))), 1); };
    const lat = [0, LANE, -LANE].reduce((b, l) => (room(l) > room(b) ? l : b), 0);
    if (!force && room(lat) < 0.06) return false;
    const fresh = aiNewCar(st, o.i, lat, st.v[o.i] * 0.5);
    for (const k of ['p', 'h', 'd', 'u', 'lat', 'car', 'v', 'think', 'act', 'wrong', 'stuck', 'charge', 'flips', 'boost', 'boostFor']) o[k] = fresh[k];
    o.down = 0; o.roll = o.rollV = o.pitch = o.alat = o.alon = 0;
    return true;
  }
  // A rival in the race: its AI at the wheel of a car like yours, as fast as yours at the most (`pace` of it, as its
  // planet made it), a little slower or faster to stay in reach of you.
  function runRival(r, h) {
    if (r.blink > 0) r.blink -= h;
    if (r.wait > 0) { r.wait -= h; return; }
    if (r.down > 0) { r.down -= h; if (r.down <= 0) { if (putBackAi(r, cur, pl.down > 0 ? rivals : rivals.concat([pl]))) r.blink = 1; else r.down = 0.1; } return; }
    const gap = progress(r) - progress(pl);
    const band = gap > 110 ? 0.94 : gap > 40 ? 0.98 : gap < -110 ? 1.06 : gap < -40 ? 1.02 : 1;      // the field stays within reach
    const done = rs.phase === 'done';
    const go = aiDrive(r, cur, h, cur.vmax * 1.04 * r.pace * band, pl.down > 0 ? rivals : rivals.concat([pl]), AI_NET, done);
    r.slip = r.car.ang;
    sway(r, h);
    if (go.back && !(done && go.back === 'stuck')) { r.down = 0.4; r.car.vx = r.car.vy = r.car.r = 0; }
  }
  // The cars against each other, each a box the size of a car: yours against each rival (a little heavier than yours),
  // and the rivals against each other. A knock shakes the picture.
  const close = (a, b) => dot(sub(a.p, b.p), sub(a.p, b.p)) < 0.006;    // near enough that a knock may have moved them
  function bumps() {
    for (let a = 0; a < rivals.length; a++) {
      const r = rivals[a];
      if (r.down > 0) continue;
      if (pl.down <= 0) {
        const vn = carsHit(pl, r, cur, CAR.hit.mass);
        if (close(pl, r)) { locateOn(pl, cur); locateOn(r, cur); }
        if (vn > 0) {
          shake = Math.max(shake, Math.min(0.006, vn * 0.04));
          if (vn > 0.02 && rs.clock - rs.bumpAt > 0.4) { rs.bumpAt = rs.clock; tell('bump'); }
        }
      }
      for (let b = a + 1; b < rivals.length; b++) if (rivals[b].down <= 0) { carsHit(r, rivals[b], cur); if (close(r, rivals[b])) { locateOn(r, cur); locateOn(rivals[b], cur); } }
    }
  }
  function standings() {
    const rows = rivals.map((r) => ({ name: r.name, style: r.style, ai: true, dist: Math.max(0, r.dist) }));
    rows.push({ name: 'You', you: true, dist: pl.dist });
    rows.sort((a, b) => b.dist - a.dist);
    return { rows, place: rows.findIndex((r) => r.you) + 1, dist: pl.dist, gates: rs.gates, time: rs.clock };
  }
  function raceStep(h) {
    rs.t += h;
    if (rs.phase === 'intro') {
      if (rs.t >= (reduceMotion.matches ? 0 : rs.intro)) { rs.phase = 'count'; rs.t = 0; rs.n = 3; rs.hooks.count(3); }
      return;
    }
    if (rs.phase === 'count') {
      const n = 3 - Math.floor(rs.t / BEAT);
      if (n !== rs.n) { rs.n = n; rs.hooks.count(Math.max(n, 0)); if (n <= 0) { rs.phase = 'go'; rs.t = 0; } }
      return;
    }
    rs.clock += h;
    if (rs.phase === 'go') {
      rs.left -= h;
      const was = areaWanted();
      areaT += h;
      if (areaWanted() !== was && !cur.drawn) tell(areaWanted());       // the AI turns to the other kind of country (a road you drew stays)
      if (rs.left <= RUN.low && !rs.low) { rs.low = true; rs.hooks.low(); }
      if (rs.left <= 0) { rs.left = 0; rs.phase = 'done'; rs.t = 0; pl.auto = true; rs.hooks.out(); }
    }
    drive(h);
    for (const r of rivals) runRival(r, h);
    bumps();
    if (rs.clock - rs.hudAt >= 0.1 || rs.phase === 'done') {
      rs.hudAt = rs.clock;
      rs.hooks.hud(1 + rivals.filter((r) => r.dist > pl.dist).length, pl.dist, rs.left);
    }
    if (rs.phase === 'done' && rs.t > 1.8 && !rs.told) { rs.told = true; rs.hooks.finish(standings()); }
  }

  function rearMarks(o, k) {                    // one step of marks behind a car's rear tyres (k, k + 1 for which)
    const l = cross(o.p, o.h), e = R + REAR.lift + trackAt(o.u).e;
    [1, -1].forEach((s, n) => skids.mark(k + n, scale(norm(add(add(o.p, scale(o.h, -REAR.back)), scale(l, s * REAR.wide))), e), l));
  }
  /* skid marks: dark streaks the rear tyres leave on the road in a slide; they fade in a few seconds */
  const REAR = { back: 0.01675, wide: 0.01025, lift: 0.0058 };   // the rear tyres: behind the car's middle and out to each side (planet radii), and the marks' height over the road
  const skids = (() => {
    // N: the most pieces of mark kept, the oldest overwritten; SPAN: seconds a mark takes to fade; MARK: half a mark's width
    const N = 1200, SPAN = 6, MARK = 0.0042, pos = new Float32Array(N * 12), born = new Float32Array(N * 4).fill(-99), idx = new Uint16Array(N * 6);
    for (let k = 0; k < N; k++) idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2], k * 6);
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(pos, 3));
    g.setAttribute('aBorn', new T3.BufferAttribute(born, 1));
    g.setIndex(new T3.BufferAttribute(idx, 1));
    const now = { value: 0 };
    const m = new T3.ShaderMaterial({
      uniforms: { uNow: now, uColor: { value: col(SCENE.skid) } },
      vertexShader: 'attribute float aBorn; uniform float uNow; varying float vA; void main(){ vA = clamp(1.0 - (uNow - aBorn) / ' + SPAN.toFixed(1) + ', 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ if (vA <= 0.0) discard; gl_FragColor = vec4(uColor, vA * 0.55); }',
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const mesh = new T3.Mesh(g, m);
    mesh.frustumCulled = false;
    let next = 0;
    const last = new Array(10).fill(null);        // your rear tyres, the other car's on the first screen, then the rivals'
    return {
      mesh, now,
      clear() { born.fill(-99); g.attributes.aBorn.needsUpdate = true; last.fill(null); now.value = 0; },
      lift(k = 0) { last[k] = last[k + 1] = null; },
      // one step of mark behind each rear wheel, from where it was to where it is
      mark(k, p, side) {
        const was = last[k];
        last[k] = { p, side };
        if (!was) return;
        const w = MARK, a = next * 12;
        const q = [was.p, was.p, p, p], s = [was.side, scale(was.side, -1), side, scale(side, -1)];
        for (let c = 0; c < 4; c++) pos.set(add(q[c], scale(s[c], w)), a + c * 3);
        born.fill(now.value, next * 4, next * 4 + 4);
        next = (next + 1) % N;
        g.attributes.position.needsUpdate = g.attributes.aBorn.needsUpdate = true;
      }
    };
  })();
  globe.add(skids.mesh);

  /* checkpoints, one at each quarter: a glowing line across the road (nothing stands over it); in the race they count,
     on the first screen they are not shown */
  const gates = [];
  function placeGates(on) {
    if (!gates.length) for (let k = 0; k < SECTORS; k++) {
      const gg = new T3.Group();
      gg.add(new T3.Mesh(geo.stripe, mat.pad));
      globe.add(gg);
      gates.push(gg);
    }
    const at = on ? cur.gatesOf(cur.st) : [];
    gates.forEach((gg, k) => {
      gg.visible = on;
      if (!on) return;
      const i = at[k], p = cur.P[i];
      basisQuat(p, cur.T[i], gg.quaternion);
      gg.position.copy(v3(p)).multiplyScalar(R + Math.max(0, cur.E[i]));
    });
  }

  const SAND = { c: rgb(SCENE.base) }, FOAMC = rgb(SCENE.foam);   // the dust off the road takes the planet's sand colour
  const PETAL = BIOMES[0].japan.blossom.map(rgb);                 // cherry petals, in the blossom's own pinks
  let trailT = 0;
  function raceFrame(dt, calm, sim) {
    if (!rs.paused) {
      let left = sim * (Number(DEV.speed) || 1);
      while (left > 1e-6) { const h = Math.min(left, 1 / 120); left -= h; raceStep(h); }
      remake(dt);
    }
    // the camera follows where the car is going, a little late, so a drift shows the car sideways; mostly the way it
    // goes and the way the road runs (both steady), little the way its nose points, so it does not swing with each
    // flick of a drift
    if (rs.paused) shake = 0;                   // a paused race holds still
    else {
      const rt = trackAt(fwd(pl.u, RACE_CAM.ahead)).t, road = dot(rt, pl.d) < 0 ? scale(rt, -1) : rt;   // the road's way, as you go along it
      const aim = norm(add(add(scale(pl.d, RACE_CAM.go), scale(road, RACE_CAM.road)), scale(pl.h, RACE_CAM.nose)));
      pl.cam = norm(lerp(pl.cam, aim, 1 - Math.exp(-dt * RACE_CAM.rate)));
      pl.cam = norm(sub(pl.cam, scale(pl.p, dot(pl.cam, pl.p))));
      const fast = clamp((pl.v / (cur.vmax * 1.04) - 0.55) * 7, 0, 3.5);
      kick += ((calm ? 0 : fast + (pl.boostFor > 0 ? 5 : 0)) - kick) * (1 - Math.exp(-dt * 4));
      shake = calm ? 0 : shake * Math.exp(-dt * 9);
      if (pl.off > 0 && !calm) shake = Math.max(shake, 0.0025);
    }
    raceZoom += (raceZoomGoal - raceZoom) * (calm ? 1 : 1 - Math.exp(-dt * 6));
    globe.quaternion.copy(qRace).multiply(basisQuat(pl.p, pl.cam, tq).invert());
    const intro = rs.phase === 'intro' && !calm ? clamp(rs.t / rs.intro, 0, 1) : 1;
    if (fly && intro < 1) {                     // the flight down from the first screen: the planet turns your car up, the camera comes round behind it
      const k = easeInOut(intro);
      raceCamera(1);
      cPos.copy(camera.position); cQuat.copy(camera.quaternion);
      globe.quaternion.copy(tq.copy(fly.globe).slerp(globe.quaternion, easeInOut(smooth(0, 0.7, intro))));
      flyBetween(fly.pos, fly.quat, cPos, cQuat, k);
      camera.fov = fly.fov + (camera.fov - fly.fov) * k;
      camera.near = Math.exp(Math.log(fly.near) + (Math.log(camera.near) - Math.log(fly.near)) * k);
      camera.far = Math.max(fly.far, camera.far);
      camera.setViewOffset(W, H, fly.x * (1 - k), fly.y * (1 - k), W, H);
      lensDone();
      rivals.forEach((r, n) => { r.obj.scale.setScalar(Math.max(0.001, easeOutBack(clamp((intro - 0.45 - n * 0.1) / 0.3, 0, 1)))); });   // the AI drivers drop onto the grid
    } else {
      if (fly) { fly = null; rivals.forEach((r) => r.obj.scale.setScalar(1)); }
      raceCamera(easeInOut(intro));
    }

    const here = trackAt(pl.u), rr = R + 0.006 + here.e - pl.sink;
    basisQuat(pl.p, pl.h, playerCar.quaternion);
    playerCar.position.set(pl.p[0] * rr, pl.p[1] * rr, pl.p[2] * rr);
    poseCar(playerCar, calm ? 0 : pl.roll, calm ? 0 : pl.pitch, pl.steer);
    popLamps(playerCar, sunL);
    playerCar.visible = pl.down > 0 ? pl.fell : !(pl.blink > 0 && Math.floor(pl.blink * 10) % 2);
    for (const r of rivals) { showCar(r.obj, r, calm); r.obj.visible = r.down <= 0 && !(r.blink > 0 && Math.floor(r.blink * 10) % 2); }

    for (const cl of cells) {                   // the hill over a tunnel, and its mouths, turn to glass while you are inside it
      if (!cl.tunnel) continue;
      const tn = cl.tunnel, d = wrap(pl.u - tn.a + 2), goal = d < tn.n + 4 ? 0.16 : 1;
      for (const m of tn.mats) m.opacity += (goal - m.opacity) * (1 - Math.exp(-dt * 10));
    }

    // skid marks, smoke, sparks, dust and spray
    const lft = cross(pl.p, pl.h);
    if (!rs.paused) {
      skids.now.value = rs.clock;
      const sliding = pl.down <= 0 && Math.abs(pl.lat) < HW && (Math.abs(pl.beta) > 0.17 || (pl.alon < -0.125 && pl.v > 0.1));
      if (sliding) [1, -1].forEach((s, k) => {
        const q = add(add(pl.p, scale(pl.h, -REAR.back)), scale(lft, s * REAR.wide)), e = R + REAR.lift + here.e;
        skids.mark(k, scale(norm(q), e), lft);
      });
      else skids.lift();
      rivals.forEach((r, n) => { if (r.down <= 0 && Math.abs(r.lat) < HW && Math.abs(r.slip) > 0.17) rearMarks(r, 4 + n * 2); else skids.lift(4 + n * 2); });
    }
    trailT += dt;
    if (!rs.paused && trailT > 0.03 && pl.down <= 0) {
      trailT = 0;
      const rear = [pl.p[0] * (rr + 0.006) - pl.h[0] * 0.045, pl.p[1] * (rr + 0.006) - pl.h[1] * 0.045, pl.p[2] * (rr + 0.006) - pl.h[2] * 0.045];
      const up = (k) => [pl.p[0] * k + jitter(0.03), pl.p[1] * k + jitter(0.03), pl.p[2] * k + jitter(0.03)];
      if (pl.off > 0) emit(rear, up(0.06), SAND.c, 0.04, 0.6, 1.4, 0.3, 0.8);
      else if (pl.charge >= 0.45) emit(rear, up(0.12), SPARKS[pl.charge >= 1 ? 2 : 0], 0.02, 0.35, -0.5, 0.6, 1);
      if (pl.off <= 0 && Math.abs(pl.beta) > 0.2) for (const s of [1, -1]) {
        const q = add(rear, scale(lft, s * REAR.wide * R * 1.1));
        emit(q, up(0.04 + Math.abs(pl.beta) * 0.05), SMOKE, 0.04 + Math.abs(pl.beta) * 0.03, 0.8, 1.8, 0, 0.5);
      }
      if (pl.boostFor > 0) emit(rear, [-pl.h[0] * 0.12 + jitter(0.03), -pl.h[1] * 0.12 + jitter(0.03), -pl.h[2] * 0.12 + jitter(0.03)], SPARKS[Math.floor(Math.random() * SPARKS.length)], 0.024, 0.3, -0.6, 0, 1);
      if (Math.random() < PETALS.chance && cur.areaOf(cur.st, pl.p) > AREA.japan) {   // cherry petals drift down round the car
        const sideways = cross(pl.p, pl.h), ahead = PETALS.ahead * Math.random(), across = (Math.random() * 2 - 1) * PETALS.wide, hgt = rr + PETALS.high[0] + Math.random() * (PETALS.high[1] - PETALS.high[0]);
        const q = norm(add(add(pl.p, scale(pl.h, ahead)), scale(sideways, across)));
        emit(scale(q, hgt), [sideways[0] * PETALS.drift + jitter(0.01), sideways[1] * PETALS.drift + jitter(0.01), sideways[2] * PETALS.drift + jitter(0.01)], PETAL[Math.floor(Math.random() * PETAL.length)], PETALS.size, PETALS.life, 0, PETALS.fall, 0.95);
      }
      for (const r of rivals) {                 // the rivals smoke in their slides too
        if (Math.abs(r.slip) < 0.22 || !r.obj.visible) continue;
        tv.set(0, 0, 1).applyQuaternion(r.obj.quaternion);
        const c = r.obj.position, n = nrm.copy(c).normalize();
        emit([c.x - tv.x * 0.05 + n.x * 0.01, c.y - tv.y * 0.05 + n.y * 0.01, c.z - tv.z * 0.05 + n.z * 0.01], [n.x * 0.05 + jitter(0.03), n.y * 0.05 + jitter(0.03), n.z * 0.05 + jitter(0.03)], SMOKE, 0.045, 0.7, 1.6, 0, 0.45);
      }
    }
    if (pl.fell && pl.down > 0.82 && !pl.sprayed) {
      pl.sprayed = true;
      for (let k = 0; k < 26; k++) emit([pl.p[0] * (R + SEA), pl.p[1] * (R + SEA), pl.p[2] * (R + SEA)], [pl.p[0] * (0.1 + Math.random() * 0.14) + jitter(0.07), pl.p[1] * (0.1 + Math.random() * 0.14) + jitter(0.07), pl.p[2] * (0.1 + Math.random() * 0.14) + jitter(0.07)], FOAMC, 0.035, 0.7, 0.6, 0.9, 0.9);
    } else if (pl.down <= 0) pl.sprayed = false;
    const quiet = rs.paused || rs.told;         // no engine under the pause sheet or the result
    rs.hooks.sound(quiet ? 0 : clamp(pl.v / (cur.vmax * 1.04), 0.06, 1.25), quiet || pl.down > 0 ? 0 : clamp(Math.abs(pl.beta) * 2 - 0.25, 0, 1) + (pl.off > 0 ? 0.3 : 0));
  }

  let last = performance.now(), smokeT = 0, tickAcc = 0, spinning = false, spinS = 0, spinShown = 0, frames = 0;
  const qInv = new T3.Quaternion(), qd = new T3.Quaternion(), spinV = new T3.Vector3(), tv = new T3.Vector3();
  function menuFrame(dt, now, calm) {
    const dragging = dragId !== null;
    if (build) stepBuild(dt, now);
    if (cur && !build && !bareShow && !calm) morphFrame(dt);
    const steered = build && build.phase === 'road' && !dragging && now >= quietUntil;

    if (focus) {
      focus.t += dt;
      const k = clamp(focus.t / focus.dur, 0, 1);
      globe.quaternion.copy(focus.from).slerp(poseAt(cur.P[0], qStart), easeInOut(k));
      omega.set(0, 0, 0);
      if (k >= 1) { focus = null; quietUntil = now + 3500; }
    } else if (showing && !dragging && !closeOn && cur) {
      globe.quaternion.slerp(drawnPose(qShow), 1 - Math.exp(-dt * (build ? 4 : 2.5)));
      omega.set(0, 0, 0);
    } else if (!dragging && !steered && !closeOn) {
      const resting = calm || build || bareShow || now < quietUntil || !car.me;
      if (resting) {                             // still: what a fling left of the spin dies away
        showAt = null;
        omega.lerp(target.set(0, 0, 0), 1 - Math.exp(-dt));
        const angle = omega.length() * dt;
        if (angle > 1e-6) globe.quaternion.premultiply(dq.setFromAxisAngle(axis.copy(omega).normalize(), angle)).normalize();
      } else {
        // Keep the two cars in the middle of the planet's face, and still: a point between them, followed on a spring
        // (it takes in their run along the road and leaves out each wiggle of a drift), with a lead of as far as the
        // spring lags, so the cars sit on the place and do not trail it. The planet only rolls under that point, the
        // shortest way: it never turns round the middle of the screen (no road held up the screen), so nothing spins.
        // With the view panned aside, to the shop, the middle is that of the part of the planet still in view.
        fa.set(car.p[0] + car.me.p[0], car.p[1] + car.me.p[1], car.p[2] + car.me.p[2]).normalize();   // between them, on the planet
        if (!showAt) {                           // on again: from where they are, going as they go
          showAt = fa.clone();
          showVel.set(car.d[0], car.d[1], car.d[2]).multiplyScalar(car.v * tune.now);
        }
        const w = SHOW.spring;
        showVel.addScaledVector(fd.copy(fa).sub(showAt), w * w * dt).multiplyScalar(Math.exp(-2 * w * dt));   // critically damped
        showAt.addScaledVector(showVel, dt).normalize();
        showVel.addScaledVector(showAt, -showVel.dot(showAt));   // along the planet's face
        wp.copy(showAt).addScaledVector(showVel, 2 / w).normalize().applyQuaternion(globe.quaternion);   // ahead by the spring's lag
        // their place: FOLLOW.at of the way down the planet's room on the screen, on its centre line (the place on the
        // planet's face seen there; the middle of its face where it is too small to reach that far)
        fb.set(fit.cx / W * 2 - 1, 1 - 2 * (winTop + FOLLOW.at * (winBot - winTop)) / H, 0.5).unproject(camera).sub(camera.position).normalize();
        const along = -camera.position.dot(fb), deep = along * along - camera.position.lengthSq() + R * R;
        if (deep > 0) fb.multiplyScalar(along - Math.sqrt(deep)).add(camera.position).normalize();
        else fb.copy(camera.position).normalize();
        if (side > 0) {
          const sd = Math.min(FOLLOW.aside, side * camera.aspect * Math.tan(camera.fov * Math.PI / 360) * camera.position.length() / R);   // half the pan, as the sine of the angle round the planet
          fb.addScaledVector(fc.set(1, 0, 0).applyQuaternion(camera.quaternion), sd).normalize();
        }
        fc.crossVectors(wp, fb);
        const off = Math.atan2(fc.length(), wp.dot(fb));
        // nearly all the way each frame; brought back from far (after a spin by hand) no faster than SHOW.most a second
        const turn = Math.min(off * (1 - Math.exp(-dt * SHOW.settle)), SHOW.most * dt);
        if (off > 1e-6 && turn > 0) {
          globe.quaternion.premultiply(dq.setFromAxisAngle(axis.copy(fc).normalize(), turn)).normalize();
          omega.copy(axis).multiplyScalar(turn / Math.max(dt, 1e-3));   // so a finger that grabs it feels it moving
        } else omega.set(0, 0, 0);
      }
    }

    // The zoom and the walk round the car ease toward where the finger, wheel or keys asked for.
    if (zoomGoal > zoomCap()) zoomGoal = zoomCap();
    const ease = calm ? 1 : 1 - Math.exp(-dt * 7);
    zoom += (zoomGoal - zoom) * ease;
    if (Math.abs(zoomGoal - zoom) < 1e-4) zoom = zoomGoal;
    yaw += (yawGoal - yaw) * (calm ? 1 : 1 - Math.exp(-dt * 8));
    menuCamera();

    // How fast the planet is really turning this frame, whatever turned it.
    qd.copy(globe.quaternion).multiply(qInv.copy(qPrev).invert());
    qPrev.copy(globe.quaternion);
    const half = Math.acos(clamp(Math.abs(qd.w), 0, 1)), sinH = Math.sin(half);
    if (sinH > 1e-5) spinV.set(qd.x, qd.y, qd.z).multiplyScalar((qd.w < 0 ? -1 : 1) * 2 * half / (sinH * dt)).clampLength(0, 14);
    else spinV.set(0, 0, 0);
    const speed = spinV.length();

    // Stardust: swept along by the spin, a little behind it, and brighter the faster it goes.
    if (!calm) {
      for (const d of dust) {
        d.w.lerp(tv.copy(spinV).multiplyScalar(d.couple), 1 - Math.exp(-dt * d.rate));
        const a = d.w.length() * dt, op = d.pts.material.uniforms.uOpacity;
        if (a > 1e-6) d.pts.quaternion.premultiply(dq.setFromAxisAngle(axis.copy(d.w).normalize(), a)).normalize();
        op.value += (Math.sqrt(clamp((d.w.length() - 0.45) / 3.2, 0, 1)) - op.value) * (1 - Math.exp(-dt * 6));
        d.pts.visible = op.value > 0.01;
      }
    }

    // A spin the player made: show its speed and tick like a ratchet. The speed is evened out,
    // because a finger moves in steps and some frames see no movement at all.
    spinS += ((closeOn ? 0 : speed) - spinS) * (1 - Math.exp(-dt * 10));   // the planet turning to bring your car round is not a spin
    if (!build && !focus && !closeOn && (dragging ? dragTurn > 0.12 && now - dragT0 > 90 : now < quietUntil) && spinS > (spinning ? 0.35 : 0.9)) {
      spinning = true;
      if (now - spinShown > 90) { spinShown = now; onSpin(spinS); }
      tickAcc += spinS * dt;
      if (tickAcc > 0.45) { tickAcc = 0; onSpinTick(spinS, dragging); }
    } else if (spinning) { spinning = false; onSpinEnd(); }

    if (cur && !build && !bareShow) { if (calm) restLaps(dt); else duel(dt); }
  }
  // The first screen's show: your car and the AI's drift in tandem, as at a drift event: the lead drives its own line
  // and the chase follows it close behind (yours starts ahead, on its place on the grid). Both are driven by the AI, in
  // the cars of a race: the same tyres, the same walls, and they knock into each other; both leave smoke and marks.
  // The dice's tuning (tuneOf): both cars live `tempo` times as fast as the car the AI learned to drive, the same
  // drive on the same line in less time (so that much more speed, and its square more grip, pull and braking: it
  // drives them just as well); `top` a little more or less top speed and pull than those tyres are matched to. A lap
  // of yours is told to the page (onLap, with the seconds it took) once it has gone the whole way round: the first
  // time over the line, off the grid, is no lap.
  const tune = { tempo: 1, top: 1, nitro: null, burst: 1, now: 1 };
  // The dice's nitro (tune.nitro): every `every` seconds of the show, `secs` of it at `gain` times the pace (at most
  // tune.burst), eased in and out over NITRO.ease s, with flames out of your car's back while it lasts. now: the pace
  // the show runs at this moment.
  const NITRO = { ease: 0.35, flicker: 0.35, len: 0.045, wide: 0.005 };   // (where the flames come out is each car's own: its exhaust)
  const nitro = { t: 0, left: 0, k: 0 };
  const nitroFx = (() => {
    const g = new T3.Group(), add = (hex, w, l, op) => {
      const m = new T3.MeshBasicMaterial({ color: col(hex), transparent: true, opacity: op, depthWrite: false, blending: T3.AdditiveBlending });
      const cone = new T3.ConeGeometry(w, l, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2);   // its point out behind
      [1, -1].forEach((sd) => { const f = new T3.Mesh(cone, m); f.userData.side = sd; f.renderOrder = 3; g.add(f); });
    };
    add('#ff7a1f', NITRO.wide, NITRO.len, 0.8);               // the flame
    add('#9fdcff', NITRO.wide * 0.55, NITRO.len * 0.6, 0.95); // its hot blue core
    g.visible = false;
    playerCar.children[0].add(g);                              // in the car's own frame, at its size
    return g;
  })();
  // Your car as the car the dice gave you (none: the rotary coupe), its nitro flames out of that car's exhausts.
  function setModel(kind) {
    dressCar(playerCar, kind);
    const at = playerCar.userData.exhaust;
    for (const f of nitroFx.children) f.position.set(f.userData.side * at[0], at[1], at[2]);
  }
  setModel('rotary');
  function nitroStep(dt) {          // gives the pace for this step of the show
    const n = tune.nitro;
    if (!n) { nitro.left = 0; nitro.k = Math.max(0, nitro.k - dt / NITRO.ease); }
    else {
      nitro.t += dt;
      if (nitro.t >= n.every && nitro.left <= 0) { nitro.t = 0; nitro.left = n.secs; onNitro(n.secs); }
      nitro.left = Math.max(0, nitro.left - dt);
      nitro.k = clamp(nitro.k + (nitro.left > 0 ? dt : -dt) / NITRO.ease, 0, 1);
    }
    const gain = n ? n.gain : 1;
    nitroFx.visible = nitro.k > 0.02;
    if (nitroFx.visible) nitroFx.scale.set(1, 1, nitro.k * (1 - NITRO.flicker + Math.random() * NITRO.flicker * 2));
    return Math.min(Math.max(tune.burst, tune.tempo), tune.tempo * (1 + (gain - 1) * nitro.k));
  }
  function lapDone(me) {
    if (me.lap <= car.lapWas) return;
    car.lapWas = me.lap;
    if (me.dist - car.paidAt > cur.L * 0.9) onLap(car.lapT);
    car.paidAt = me.dist; car.lapT = 0;
  }
  // With motion reduced the cars stand still: your laps are counted by the clock, at the pace they would be driven.
  function restLaps(dt) {
    if (!car.me) return;
    const lap = cur.lapTime / TANDEM.pace / tune.tempo;
    car.rest = (car.rest || 0) + dt / lap;
    if (car.rest >= 1) { car.rest -= 1; onLap(lap); }
  }
  function duel(dt) {
    const me = car.me, T = TANDEM;
    if (!me) return;
    car.t += dt;
    car.lapT += dt;
    skids.now.value += dt;
    let apart = cumAt(car.u) - cumAt(me.u);
    apart -= cur.L * Math.round(apart / cur.L);                       // how far the AI's car is ahead of yours, along the road
    const lead = apart > 0 ? car : me, behind = Math.abs(apart), top = cur.vmax * 1.04 * T.pace * tune.top;
    tune.now = nitroStep(dt);
    const ds = dt * tune.now, n = Math.ceil(ds / T.step - 1e-6), h = ds / n;
    for (let k = 0; k < n; k++) {
      for (const c of [car, me]) {
        c.car.pw = tune.top;
        // the lead drives its own line and waits for a chase that has fallen back; the chase follows the same line, as
        // near as `gap`. Neither looks out for the other: the chase keeps its distance by its speed alone
        const keep = c === lead ? -clamp((behind - T.gap) * T.wait, 0, T.ease) : clamp((behind - T.gap) * T.pull, -T.most, T.most);
        const go = aiDrive(c, cur, h, top * (1 + keep), [c], AI_NET, c !== lead && behind < T.near);
        sway(c, h);
        if (go.back) putBackAi(c, cur, [car, me], true);
      }
      carsHit(car, me, cur);
      if (close(car, me)) { locateOn(car, cur); locateOn(me, cur); }
    }
    lapDone(me);
    for (const [c, obj, mk] of [[car, aiCar, 2], [me, playerCar, 0]]) {
      c.slip = c.car.ang;
      showCar(obj, c, false);
      if (Math.abs(c.slip) > T.smoke && Math.abs(c.lat) < HW) rearMarks(c, mk); else skids.lift(mk);
    }
    car.parked = me.u;
    smokeT += dt;
    if (smokeT < T.puff) return;
    smokeT = 0;
    for (const [c, obj] of [[car, aiCar], [me, playerCar]]) {          // a puff off one rear tyre; thinner off yours when the view is behind it
      if (Math.abs(c.slip) < T.smoke) continue;
      tv.set(0, 0, 1).applyQuaternion(obj.quaternion); fb.set(1, 0, 0).applyQuaternion(obj.quaternion);
      const at = obj.position, nn = nrm.copy(at).normalize(), sx = (Math.random() < 0.5 ? -1 : 1) * REAR.wide * R, bk = REAR.back * R;
      emit([at.x - tv.x * bk + fb.x * sx + nn.x * 0.008, at.y - tv.y * bk + fb.y * sx + nn.y * 0.008, at.z - tv.z * bk + fb.z * sx + nn.z * 0.008],
        [nn.x * 0.04 + jitter(0.025), nn.y * 0.04 + jitter(0.025), nn.z * 0.04 + jitter(0.025)], SMOKE, 0.03 + Math.abs(c.slip) * 0.02, 0.8, 1.8, 0, 0.45 * (c === me ? 1 - near * 0.6 : 1));
    }
  }
  /* ---------- disasters, called up from the idea box ----------
     Meteors, a tornado, a volcano, the burning earth and a giant tire (HAZARD). Each is made of 3D things of its own, with shared
     pools of 3D puffs (smoke, dust, fire, spray) and of bits (what is broken, thrown about); it runs its time and takes
     itself away. They break what they reach (trees, rocks and buildings: hzWreck), mark the land (the holes meteors
     leave, char, the tire's print), and reach the cars: knocks and pulls. Their pictures are Gemini's (HZ_TEX). */
  const hz = { list: [], grip: 1, shake: 0, kick: 0, dark: 1, darkNow: 1, glow: 0, glowNow: 0, marks: [], rings: [], regrow: [], dirty: 0, sent: 0, lo: Infinity, hi: -1,
    light: 1, lightNow: 1, sunGrow: 1, sunNow: 1, storm: 0, stormNow: 0, white: 0 };   // (a solar storm: the sun's light, its disc's size, the planet's rim; an asteroid's white flash)
  const hzRoot = new T3.Group();
  globe.add(hzRoot);
  const fireLight = new T3.AmbientLight(0xff8a3c, 0);           // the glow of fires and blasts on everything
  scene.add(fireLight);
  const sunBase = sun.intensity, hzInv = new T3.Quaternion(), hzV = new T3.Vector3(), hzM = new T3.Matrix4(), hzQ = new T3.Quaternion(), hzQ2 = new T3.Quaternion();
  const hzS = new T3.Vector3(), hzP = new T3.Vector3(), hzC = new T3.Color(), hzY = new T3.Vector3(0, 1, 0);
  const HAZE_SEE = 0.3;                                  // how much a fire's or a volcano's smoke hides: a third, so what burns shows through
  const SMOKE_LIGHT = col('#b8b2ab'), DUST_LIGHT = col('#d8c9ae'), DUST = col('#b59a7a'), SOOT = col('#4a4542'), SMOKE_HZ = col('#7d7873'), SPRAY_HZ = col('#e9f5ff'), DIRT = col('#6e5640'), ROCKC = col('#3d3430');
  const VOLC_FIRE = ['#ffe08a', '#ff9a2e', '#ff5a1a'].map(rgb), VOLC_ASH = rgb('#5d5753'), VOLC_SPRAY = rgb('#e8f6ff');   // the volcano's sparks and smoke, as it always was
  const FIRE_HOT = col('#fff1b8'), FIRE_MID = col('#ff8a2a'), FIRE_END = col('#5a2418'), FIRE_BALL = col('#c25a14');   // added up where they overlap, so the ball's own colour is dim

  // Pictures and shapes, made the first time a disaster needs them.
  const HZM = {};
  function hzKit() {
    if (HZM.ready) return HZM;
    const load = (k, rep, srgb = true) => {
      const t = new T3.TextureLoader().load(HZ_TEX[k]);
      if (srgb) t.encoding = T3.sRGBEncoding;
      t.anisotropy = 4;
      if (rep) { t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
      return t;
    };
    HZM.load = load;
    fireU.uBurnt.value = load('burnt', [1, 1], false);
    fireU.uBurnt.value.wrapS = fireU.uBurnt.value.wrapT = T3.RepeatWrapping;
    // the pools: puffs (low many-sided balls that swell, then shrink away) and bits (broken pieces)
    const puffG = new T3.IcosahedronGeometry(1, 1);
    HZM.smoke = hzPool(puffG, std('#ffffff', { roughness: 1, flatShading: true }), 700);
    HZM.haze = hzPool(puffG, std('#ffffff', { roughness: 1, flatShading: true, transparent: true, opacity: HAZE_SEE, depthWrite: false }), 600);   // a fire's smoke: the land shows through it
    HZM.flare = hzPool(puffG, new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: T3.AdditiveBlending }), 420);   // glows, and fades as it darkens
    HZM.bits = hzPool(new T3.DodecahedronGeometry(1, 0), std('#ffffff', { roughness: 0.85, flatShading: true }), 520);
    // meteors: six rocks of their own shapes, in Gemini's meteorite with its cracks glowing
    HZM.rockMat = std('#ffffff', { map: load('meteor', [1, 1]), emissive: col('#ff7a2a'), emissiveMap: load('meteorGlow', [1, 1]), emissiveIntensity: 2.4, roughness: 0.9, flatShading: true });
    HZM.rocks = [];
    for (let k = 0; k < 6; k++) {
      const g = new T3.IcosahedronGeometry(1, k % 2 ? 2 : 1), P = g.attributes.position, rnd = mulberry32(31 + k * 7);
      const lumps = Array.from({ length: 4 + k }, () => [norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), 0.12 + rnd() * 0.3, 0.4 + rnd() * 0.5]);
      const sx = 0.75 + rnd() * 0.6, sy = 0.65 + rnd() * 0.5, sz = 0.8 + rnd() * 0.5;
      for (let i = 0; i < P.count; i++) {
        const v = norm([P.getX(i), P.getY(i), P.getZ(i)]);
        let r = 1;
        for (const [d, a, w] of lumps) { const c = dot(v, d); if (c > 1 - w) r += (c > 1 - w * 0.4 ? -a * 0.8 : a) * (c - (1 - w)) / w; }
        P.setXYZ(i, v[0] * r * sx, v[1] * r * sy, v[2] * r * sz);
      }
      g.computeVertexNormals();
      HZM.rocks.push(g);
    }
    const flameMap = (rep) => { const t = load('flame', rep); t.wrapT = T3.ClampToEdgeWrapping; return t; };
    HZM.trailMap = flameMap([2, 1]);
    HZM.trail = new T3.MeshBasicMaterial({ map: HZM.trailMap, transparent: true, depthWrite: false, side: T3.DoubleSide, blending: T3.AdditiveBlending });
    HZM.trailG = new T3.ConeGeometry(1, 1, 12, 1, true).translate(0, 0.5, 0);   // wide at the rock, its tip back up the way it came (local +Y)
    HZM.halo = new T3.MeshBasicMaterial({ color: col('#ff9a4a'), transparent: true, opacity: 0.35, depthWrite: false, blending: T3.AdditiveBlending });
    HZM.ball = new T3.IcosahedronGeometry(1, 2);
    HZM.ring = new T3.TorusGeometry(1, 0.06, 5, 40).rotateX(Math.PI / 2);   // lying flat, round local Y
    HZM.crater = load('crater');
    // the tornado's funnel: three walls of Gemini's spinning dust, one in another, the inner ones darker
    const T = HAZARD.tornado, pts = [];
    for (let i = 0; i <= 16; i++) { const y = i / 16; pts.push(new T3.Vector2(T.foot + (T.top - T.foot) * Math.pow(y, 1.8) + Math.sin(y * 9) * 0.004, y * T.tall)); }
    HZM.funnel = new T3.LatheGeometry(pts, 32);
    HZM.funnelSpec = [['#e2d6c4', 0.7, [2, 1.3]], ['#b0a291', 0.8, [3, 1.6]], ['#7e7266', 0.92, [2, 1]]];
    HZM.funnelMat = ([c, o, rep]) => {
      const m = new T3.MeshStandardMaterial({ color: col(c), map: load('funnel', rep), roughness: 1, transparent: true, opacity: o, side: T3.DoubleSide, depthWrite: false });
      m.onBeforeCompile = (sh) => {               // it snakes as it turns
        sh.uniforms.uTime = seaTime;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat hy = position.y / ' + T.tall.toFixed(3) + ';\ntransformed.x += sin(hy * 5.0 - uTime * 1.7) * 0.05 * hy * hy;\ntransformed.z += cos(hy * 4.0 - uTime * 1.3) * 0.04 * hy * hy;');
      };
      m.customProgramCacheKey = () => 'hz-funnel';
      return m;
    };
    // fire: flames of three tongues each, in Gemini's wall of fire
    const tongue = (h, r, x, z, turn) => {
      const p = [];
      for (let i = 0; i <= 5; i++) { const y = i / 5; p.push(new T3.Vector2(Math.max(0.001, r * Math.sin(Math.PI * Math.pow(y, 0.7)) * (1 - y * 0.35)), y * h)); }
      return new T3.LatheGeometry(p, 6).rotateY(turn).translate(x, 0, z);
    };
    HZM.flameG = hzJoin([tongue(1, 0.22, 0, 0, 0), tongue(0.72, 0.18, 0.15, 0.05, 1), tongue(0.6, 0.16, -0.12, -0.1, 2)]);
    HZM.flameMap = flameMap([1, 1]);
    // the tire's rubber and its print
    HZM.rubberMap = load('rubber', [10, 1]);
    HZM.sideMap = load('rubber', [8, 1]);
    HZM.tread = load('tread', [1, 1]);
    HZM.disc = new T3.CircleGeometry(1, 20).rotateX(-Math.PI / 2);          // flat, facing up (local Y)
    HZM.lava = new T3.MeshBasicMaterial({ color: col('#ff8a2a') });
    HZM.flow = new T3.MeshBasicMaterial({ color: col('#ff6a1a'), side: T3.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    // the volcano: a rough cone, its top cut off for the crater (each column bumped out or in alike all the way round,
    // so the seam stays shut)
    const RS = 16, HS = 4;
    HZM.cone = new T3.CylinderGeometry(0.2, 1, 1, RS, HS).translate(0, 0.5, 0);
    const cp = HZM.cone.attributes.position, rnd = mulberry32(7), bump = [];
    for (let i = 0; i < RS * HS; i++) bump.push(1 + (rnd() - 0.5) * 0.18);
    for (let y = 1; y < HS; y++) for (let x = 0; x <= RS; x++) { const i = y * (RS + 1) + x, k = bump[y * RS + (x % RS)]; cp.setX(i, cp.getX(i) * k); cp.setZ(i, cp.getZ(i) * k); }
    HZM.cone.computeVertexNormals();
    HZM.coneMat = std('#4f413b', { flatShading: true });
    HZM.side = (s, x, t) => {                  // a point on the cone's side: s from the rim (0) to the foot (1), t across column x
      const f = s * HS, y = Math.min(HS - 1, Math.floor(f)), u = f - y, at = (yy, xx) => new T3.Vector3().fromBufferAttribute(cp, yy * (RS + 1) + xx);
      const v = at(y, x).lerp(at(y + 1, x), u).lerp(at(y, x + 1).lerp(at(y + 1, x + 1), u), t);
      v.x *= 1.05; v.z *= 1.05;                // a little proud of it
      return v;
    };
    HZM.columns = RS;
    HZM.ready = true;
    return HZM;
  }
  function hzJoin(list) {                        // geometries made into one (each keeps its positions, normals and uvs)
    const out = { position: [], normal: [], uv: [] }, idx = [];
    let base = 0;
    for (const g0 of list) {
      const g = g0.index ? g0 : g0;
      for (const k of ['position', 'normal', 'uv']) out[k].push(...g.attributes[k].array);
      if (g.index) idx.push(...Array.from(g.index.array, (i) => i + base));
      else for (let i = 0; i < g.attributes.position.count; i++) idx.push(base + i);
      base += g.attributes.position.count;
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(out.position, 3));
    g.setAttribute('normal', new T3.Float32BufferAttribute(out.normal, 3));
    g.setAttribute('uv', new T3.Float32BufferAttribute(out.uv, 2));
    g.setIndex(idx);
    return g;
  }

  // A pool of copies of one shape, each its own place, size, turn and colour, moved here each frame.
  function hzPool(geom, material, n) {
    const mesh = new T3.InstancedMesh(geom, material, n);
    mesh.instanceMatrix.setUsage(T3.DynamicDrawUsage);
    for (let i = 0; i < n; i++) mesh.setColorAt(i, WHITE);
    mesh.count = 0; mesh.frustumCulled = false;
    hzRoot.add(mesh);
    return { mesh, n, list: [] };
  }
  // a puff: p, v (Vector3s, scene units, a second), s0 its size, s1 grown, c0 to c1 its colour, life, rise (up a second), drag
  function hzPuff(pool, p, v, s0, s1, c0, c1, life, rise = 0, drag = 1.2) {
    if (pool.list.length >= pool.n) pool.list.shift();
    pool.list.push({ p: p.clone(), v: v.clone(), s0, s1, c0, c1, life, rise, drag, t: 0, spin: Math.random() * TAU, q: new T3.Quaternion().setFromAxisAngle(hzS.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), Math.random() * TAU) });
  }
  function puffsStep(pool, dt, lit) {
    const mesh = pool.mesh;
    pool.list = pool.list.filter((f) => (f.t += dt) < f.life);
    pool.list.forEach((f, i) => {
      const k = f.t / f.life;
      f.v.multiplyScalar(Math.exp(-f.drag * dt));
      hzP.copy(f.p).normalize();
      f.v.addScaledVector(hzP, f.rise * dt);
      f.p.addScaledVector(f.v, dt);
      const s = (f.s0 + (f.s1 - f.s0) * (1 - (1 - k) * (1 - k))) * (1 - smooth(0.6, 1, k));
      hzM.compose(f.p, f.q, hzS.setScalar(Math.max(1e-4, s)));
      mesh.setMatrixAt(i, hzM);
      hzC.copy(f.c0).lerp(f.c1, smooth(0, 0.8, k));
      if (lit !== undefined) hzC.multiplyScalar(lit);
      mesh.setColorAt(i, hzC);
    });
    mesh.count = pool.list.length;
    if (mesh.count) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }
  // a bit: thrown (v) from p, falls to the planet and bounces, lies a while, then shrinks away; or (`whirl`) carried
  // round a tornado, up its funnel, till it is flung out
  function hzBit(p, v, size, colour, life = hzRand(4, 7), whirl = null) {
    const pool = HZM.bits;
    if (pool.list.length >= pool.n) pool.list.shift();
    const d = hzS.copy(p).normalize();
    pool.list.push({ p: p.clone(), v: v.clone(), s: size, c: colour.clone(), life, t: 0, g: R + hzFloor([d.x, d.y, d.z]), n: 0,
      q: new T3.Quaternion().setFromAxisAngle(hzS.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), Math.random() * TAU),
      w: new T3.Vector3(jitter(12), jitter(12), jitter(12)), whirl, ang: Math.random() * TAU, up: 0.02, rest: 0 });
  }
  const bitQ = new T3.Quaternion(), bitE = new T3.Euler();
  function bitsStep(dt) {
    const pool = HZM.bits, mesh = pool.mesh;
    pool.list = pool.list.filter((b) => (b.t += dt) < b.life);
    pool.list.forEach((b, i) => {
      if (b.whirl && !b.whirl.done && b.whirl.obj) {           // round and up the funnel
        const h = b.whirl, H = HAZARD.tornado, y = b.up, size = h.size;
        b.ang += dt * (5.5 - 3 * y);
        b.up += dt * hzRand(0.08, 0.3);
        const rr = (H.foot + (H.top - H.foot) * Math.pow(y, 1.8)) * size * 1.35 + 0.01;
        const a = Math.cos(b.ang) * rr, c = Math.sin(b.ang) * rr;
        hzP.set(a, y * H.tall * size, c).applyQuaternion(h.obj.quaternion).add(h.obj.position);
        hzP.lerp(b.p, Math.exp(-dt * 5));
        b.v.copy(hzP).sub(b.p).divideScalar(Math.max(dt, 1e-3));
        b.p.copy(hzP);
        b.t = Math.min(b.t, 1);
        if (b.up > 0.92 || Math.random() < dt * 0.12) {         // flung out
          b.whirl = null;
          b.v.multiplyScalar(0.55).addScaledVector(hzS.copy(b.p).normalize(), 0.15);
          b.life = b.t + hzRand(4, 7);
        }
      } else if (!b.rest) {
        hzP.copy(b.p).normalize();
        b.v.addScaledVector(hzP, -0.9 * dt);                    // the planet's pull
        b.p.addScaledVector(b.v, dt);
        if ((b.n++ & 7) === 0) b.g = R + hzFloor([hzP.x, hzP.y, hzP.z]);
        const r = b.p.length(), floor = b.g + b.s * 0.5;
        if (r < floor) {                                         // lands: bounces, a little less each time, then lies
          b.p.multiplyScalar(floor / r);
          const vn = b.v.dot(hzP);
          b.v.addScaledVector(hzP, -vn * 1.45).multiplyScalar(0.55);
          b.w.multiplyScalar(0.5);
          const sank = !space && b.g < R + SEA + 1e-4;              // (fallen in the sea)
          if (b.v.length() < 0.03 || sank) { b.rest = 1; b.life = Math.min(b.life, b.t + (sank ? 0.6 : hzRand(3, 6))); }
        }
        bitQ.setFromEuler(bitE.set(b.w.x * dt, b.w.y * dt, b.w.z * dt));
        b.q.multiply(bitQ);
      }
      const k = b.t / b.life, s = b.s * (1 - smooth(0.8, 1, k));
      hzM.compose(b.p, b.q, hzS.setScalar(Math.max(1e-4, s)));
      mesh.setMatrixAt(i, hzM);
      mesh.setColorAt(i, b.c);
    });
    mesh.count = pool.list.length;
    if (mesh.count) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }

  // What stands on the land, broken: the trees, bushes, rocks and buildings within `reach` (radians) of p go, each in a
  // few bits of its own colours. how: 'blast' (thrown out from p), 'whirl' (to tornado h), 'roll' (thrown along `dir`).
  const HZ_GONE = new T3.Matrix4().makeScale(1e-4, 1e-4, 1e-4);
  function hzWreck(p, reach, how, h, dir) {
    const c = Math.cos(reach);
    let n = 0;
    const throwBits = (q, size, colours, count) => {
      const at = new T3.Vector3(q[0], q[1], q[2]).multiplyScalar(R + hzFloor(q) + size * 0.6), up = new T3.Vector3(q[0], q[1], q[2]);
      for (let i = 0; i < count; i++) {
        const v = new T3.Vector3(jitter(0.25), jitter(0.25), jitter(0.25)).addScaledVector(up, hzRand(0.2, 0.5));
        if (how === 'blast') { const out = new T3.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(); v.addScaledVector(out, hzRand(0.3, 0.8)); }
        if (how === 'roll' && dir) v.add(new T3.Vector3(dir[0], dir[1], dir[2]).multiplyScalar(hzRand(0.4, 1)));
        hzBit(at.clone().add(new T3.Vector3(jitter(size), jitter(size), jitter(size))), v, size * hzRand(0.35, 0.6), colours[i % colours.length], hzRand(4, 7), how === 'whirl' ? h : null);
      }
      n++;
    };
    for (const set of sets) {
      let any = false;
      set.items.forEach((it, i) => {
        if (it.gone || it.under || dot(it.d.p, p) < c) return;
        it.gone = true; any = true;
        set.mesh.setMatrixAt(i, HZ_GONE);
        hz.regrow.push({ set, i, it, t: 0 });
        const kind = it.d.type, small = kind === 'tuft' || kind === 'flowers';
        if (small) return;
        const tree = kind !== 'rock' && kind !== 'bush';
        const colours = tree ? [it.c, it.c, col('#6b4a32')] : [it.c];
        throwBits(it.d.p, 0.012 * (it.d.s || 1) * (tree ? 1.4 : 1), colours, tree ? 4 : 2);
      });
      if (any) set.mesh.instanceMatrix.needsUpdate = true;
    }
    if (built) {
      const g = built.geometry, pos = g.attributes.position, foot = g.attributes.aFoot, cl = g.attributes.color;
      for (const sp of built.userData.spans) {
        const [d, from, cnt] = sp;
        if (sp[3] || dot(d.p, p) < c) continue;
        sp[3] = 1;
        hz.regrow.push({ sp, mesh: built, saved: pos.array.slice(from * 3, (from + cnt) * 3), t: 0 });   // to stand again later
        const colours = [0.2, 0.5, 0.8].map((f) => { const j = from + Math.floor(cnt * f); return new T3.Color(cl.getX(j), cl.getY(j), cl.getZ(j)); });
        for (let i = from; i < from + cnt; i++) pos.setXYZ(i, foot.getX(i), foot.getY(i), foot.getZ(i));
        hz.lo = Math.min(hz.lo, from); hz.hi = Math.max(hz.hi, from + cnt);
        throwBits(d.p, 0.016 * sizeOf(d), colours, 6);
      }
    }
    return n;
  }

  // The land marked: a hole (dent: its depth goes into the land's own shape, so it stays as the land changes round it),
  // and a scar (char) on its corners. Both are sent to the graphics card a few times a second at most.
  function dentAt(p) {
    let h = 0;
    for (const d of dents) {
      const c = p[0] * d.p[0] + p[1] * d.p[1] + p[2] * d.p[2];
      if (c < d.out) continue;
      const x = Math.acos(Math.min(1, c)) / d.r;
      h += x < 1 ? -d.deep * (1 - x * x) + 0.25 * d.deep * x * x * x * x : 0.25 * d.deep * Math.exp(-((x - 1) / 0.32) * ((x - 1) / 0.32));
    }
    return h;
  }
  const hzOnly = new Uint8Array(BALL.verts.length);
  function hzDent(p, r, deep) {
    dents.push({ p, r, deep, out: Math.cos(r * 2.2) });
    const c = Math.cos(r * 2.3), V = BALL.verts;
    let lo = V.length, hi = 0;
    hzOnly.fill(0);
    for (let i = 0; i < V.length; i++) if (V[i][0] * p[0] + V[i][1] * p[1] + V[i][2] * p[2] > c) { hzOnly[i] = 1; lo = Math.min(lo, i); hi = i + 1; }
    if (hi > lo) shapeGround(cur.st, lo, hi, hzOnly);
    hz.dirty |= 3;
  }
  function hzScar(p, r, k) {
    const c = Math.cos(r), V = BALL.verts, S = ground.scar;
    for (let i = 0; i < V.length; i++) {
      const d = V[i][0] * p[0] + V[i][1] * p[1] + V[i][2] * p[2];
      if (d > c) S[i] = Math.max(S[i], k * smooth(c, c + (1 - c) * 0.5, d));
    }
    hz.dirty |= 1;
  }
  function groundSend(now) {
    if (!hz.dirty || now - hz.sent < 0.2) return;
    if (hz.dirty & 2) { ballNormals(ground.land, ground.normal); sendGround(); }
    ground.landG.attributes.aScar.needsUpdate = true;
    hz.dirty = 0; hz.sent = now;
  }

  // A mark lying on the ground (a crater's scorch, the tire's print): a sheet that follows the land, fading at the end
  // of its life.
  function hzMark(mesh, life, hot) {
    hzRoot.add(mesh);
    hz.marks.push({ m: mesh, t: 0, life, hot, o: mesh.material.opacity });
    while (hz.marks.length > 40) { const k = hz.marks.shift(); hzRoot.remove(k.m); if (!k.shared) k.m.geometry.dispose(); k.m.material.dispose(); }
  }
  function hzSheet(p, w, map, colour, opacity) {   // a square of mesh lying on the land round p, w across, showing `map` (finer the bigger it is, so it keeps to the round of the land)
    const n = Math.max(8, Math.ceil(w / 0.08)), t1 = hzPerp(p), t2 = cross(p, t1), yaw = Math.random() * TAU, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const a = add(scale(t1, cs), scale(t2, sn)), b = cross(p, a), pos = [], uv = [], idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const q = norm(add(p, add(scale(a, (i / n - 0.5) * w / R), scale(b, (j / n - 0.5) * w / R)))), r = R + hzFloor(q) + 0.004;
      pos.push(q[0] * r, q[1] * r, q[2] * r); uv.push(i / n, j / n);
      if (i && j) { const k = j * (n + 1) + i; idx.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1); }
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return new T3.Mesh(g, new T3.MeshBasicMaterial({ map, color: colour, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: T3.DoubleSide }));
  }

  const hzO = new T3.Vector3(), hzD = new T3.Vector3(), hzE = new T3.Vector3();
  function hzScreen(ny, nx = 0) {               // the ground at (nx, ny) on the picture (-1 to 1), if the planet is there
    hzD.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    globe.getWorldPosition(hzO).sub(camera.position);
    const b = hzO.dot(hzD), c2 = hzO.lengthSq() - b * b;
    if (b <= 0 || c2 > R * R) return null;
    hzD.multiplyScalar(b - Math.sqrt(R * R - c2)).sub(hzO).applyQuaternion(hzInv.copy(globe.quaternion).invert()).normalize();
    return [hzD.x, hzD.y, hzD.z];
  }
  function hzThin(at) {                          // in a race: how much of something at `at` (in the world) to show; it thins as it comes in front of the view
    if (mode !== 'race') return 1;
    hzE.copy(at).normalize();
    return (1 - smooth(Math.cos(0.9 / R), Math.cos(0.64 / R), hzE.dot(nW))) * smooth(0.25, 0.5, at.distanceTo(camera.position));
  }
  const hzRand = (a, b) => a + Math.random() * (b - a);
  const hzSign = () => (Math.random() < 0.5 ? -1 : 1);
  const hzPerp = (p) => norm(cross(p, Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  function hzAround(c, r) {                      // somewhere within r (radians) of c
    const t = hzPerp(c), b = cross(c, t), a = Math.random() * TAU, d = r * Math.sqrt(Math.random());
    return norm(add(c, add(scale(t, Math.cos(a) * d), scale(b, Math.sin(a) * d))));
  }
  const hzGap = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));
  const hzWet = (p) => !space && groundAt(p) < SEA;   // (the Moon has no sea: its low plains and its holes are dry)
  const hzFloor = (p) => (space ? groundAt(p) : Math.max(groundAt(p), SEA));   // the top of what is there: the land, or the sea over it
  const hzAt = (p, up = 0, out = new T3.Vector3()) => out.set(p[0], p[1], p[2]).multiplyScalar(R + hzFloor(p) + up);
  const hzCars = () => (mode === 'race' ? [pl, ...rivals] : car.me ? [car, car.me] : []).filter((o) => o && o.p && o.car);
  function hzFront() {                           // the middle of the face in view, on the ball
    hzInv.copy(globe.quaternion).invert();
    hzV.copy(camera.position).normalize().applyQuaternion(hzInv);
    return [hzV.x, hzV.y, hzV.z];
  }
  function hzFocus(ahead = 0) {                  // where to set one: ahead of your car in a race; else the face in view, toward your car
    if (mode === 'race') return ahead ? norm(add(pl.p, scale(pl.h, ahead))) : pl.p;
    const front = hzFront(), me = car.me && car.me.p;
    return me && dot(front, me) > 0.8 ? norm(lerp(front, me, 0.5)) : front;
  }
  function hzFace() {                            // anywhere on the land you can see (in a race, round you and ahead)
    if (mode === 'race') return hzAround(hzFocus(hzRand(0.05, 0.3)), 0.45);
    for (let i = 0; i < 6; i++) { const q = hzScreen(hzRand(-0.5, 0.85), hzRand(-0.95, 0.95)); if (q) return q; }   // above the name card
    return hzAround(hzFront(), 0.6);
  }
  function hzKnock(o, from, reach, push, spin, pull) {   // a car within reach of `from` pushed off it (or, pull, toward it), and turned
    const d = hzGap(o.p, from);
    if (d >= reach) return 0;
    const k = 1 - d / reach, top = cur.vmax || 0.2;
    let away = sub(o.p, from);
    away = sub(away, scale(o.p, dot(away, o.p)));
    const n = Math.hypot(away[0], away[1], away[2]);
    away = n > 1e-6 ? scale(away, (pull ? -1 : 1) / n) : o.h;
    const l = cross(o.p, o.h);
    o.car.vx += dot(away, o.h) * push * top * k;
    o.car.vy += dot(away, l) * push * top * k;
    o.car.r += hzSign() * spin * k;
    return k;
  }

  function hzFlows(n) {                          // lava running down the cone from the crater: thin strips on its side
    const K = hzKit(), pos = [], idx = [], steps = 8;
    for (let k = 0; k < n; k++) {
      const x = (Math.random() * K.columns) | 0, len = hzRand(0.5, 0.9), w0 = hzRand(0.14, 0.2);
      for (let i = 0; i <= steps; i++) {
        const w = w0 * (1 - 0.6 * i / steps), mid = 0.5 + Math.sin(i * 1.3 + k) * 0.1, base = pos.length / 3;
        const a = K.side(len * i / steps, x, mid - w), b = K.side(len * i / steps, x, mid + w);
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        if (i) idx.push(base - 2, base - 1, base, base - 1, base + 1, base);
      }
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }
  function volcSplat(p, size, colour, life, glow) {   // a splash of lava on the ground, cooling and fading
    const m = new T3.Mesh(hzKit().disc, new T3.MeshBasicMaterial({ color: col(colour), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    surfaceQuat(p, Math.random() * TAU, m.quaternion);
    hzAt(p, 0.003, m.position);
    m.scale.set(size * R, 1, size * R * hzRand(0.75, 1));
    hzRoot.add(m);
    hz.marks.push({ m, t: 0, life, o: 0.8, glow: glow ? col(glow) : null, base: col(colour), shared: true });   // shared: its shape is the kit's
  }
  function volcBurst(p, size, wet) {                // sparks and smoke where something comes down (a spray on the sea)
    const at = hzAt(p, 0.004), n = p;
    for (let i = 0; i < 14; i++) emit([at.x, at.y, at.z], [n[0] * hzRand(0.2, 0.6) + jitter(0.3), n[1] * hzRand(0.2, 0.6) + jitter(0.3), n[2] * hzRand(0.2, 0.6) + jitter(0.3)],
      wet ? VOLC_SPRAY : VOLC_FIRE[i % 3], size * hzRand(0.8, 1.4), hzRand(0.5, 0.9), 0.4, 2.4, 1);
    for (let i = 0; i < 5; i++) emit([at.x + n[0] * 0.02, at.y + n[1] * 0.02, at.z + n[2] * 0.02], [n[0] * 0.1 + jitter(0.05), n[1] * 0.1 + jitter(0.05), n[2] * 0.1 + jitter(0.05)],
      wet ? VOLC_SPRAY : VOLC_ASH, size * 1.6, hzRand(1.6, 2.6), 3, 0, wet ? 0.5 : 0.45);
  }


  // Meteors: big rocks of all shapes come in burning from space, all over the face you see, and each leaves a hole: a
  // blast of fire, smoke and thrown rock, what stood there broken, and a scorched crater that glows, then cools.
  function hzMeteors(h) {
    const H = HAZARD.meteors, K = hzKit();
    h.rocks = []; h.next = 0.15;
    h.step = (dt) => {
      if (h.t < h.life - H.fall - 0.3 && (h.next -= dt) <= 0) {
        h.next = H.every / h.power * hzRand(0.4, 1.4);
        const hit = hzFace(), big = Math.random() < H.giant[0];
        const size = (big ? H.giant[1] : hzRand(H.size[0], H.size[1])) * (0.8 + 0.25 * h.power);
        const side = scale(hzPerp(hit), hzRand(0.35, 0.7) * hzSign()), from = norm(add(hit, add(side, scale(cross(hit, side), hzRand(-0.3, 0.3)))));
        const g = new T3.Group(), rock = new T3.Mesh(K.rocks[(Math.random() * K.rocks.length) | 0], K.rockMat);
        rock.scale.setScalar(size); rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        const trail = new T3.Mesh(K.trailG, K.trail), halo = new T3.Mesh(K.ball, K.halo);
        trail.scale.set(size * 1.25, size * 11, size * 1.25);
        halo.scale.setScalar(size * 1.7);
        g.add(rock, trail, halo);
        const a = new T3.Vector3(from[0], from[1], from[2]).multiplyScalar(R + H.high), b = hzAt(hit);
        g.position.copy(a);
        basisQuat(norm([a.x - b.x, a.y - b.y, a.z - b.z]), hzPerp(hit), g.quaternion);   // its trail streams back up the way it came
        hzRoot.add(g);
        h.rocks.push({ g, rock, a, b, p: hit, t: 0, size, fall: H.fall * hzRand(0.85, 1.2) });
      }
      for (const r of h.rocks) {
        r.t += dt;
        const k = Math.min(1, r.t / r.fall), q = r.g.position;
        q.lerpVectors(r.a, r.b, k * k * 0.35 + k * 0.65);
        r.rock.rotation.x += dt * 2.5; r.rock.rotation.z += dt * 1.8;
        hzPuff(K.smoke, q, hzV.set(jitter(0.02), jitter(0.02), jitter(0.02)), r.size * 0.45, r.size * 1.5, SMOKE_LIGHT, SMOKE_HZ, hzRand(1.2, 2), 0.02, 0.6);
        if (Math.random() < 0.6) hzPuff(K.flare, q, hzV.set(jitter(0.05), jitter(0.05), jitter(0.05)), r.size * 1.1, r.size * 0.3, FIRE_HOT, FIRE_MID, hzRand(0.25, 0.45), 0, 2);
        if (k < 1) continue;
        r.done = true;
        hzRoot.remove(r.g);
        hzImpact(r.p, r.size, h);
      }
      h.rocks = h.rocks.filter((r) => !r.done);
      K.trailMap.offset.x += dt * 1.5;
      return h.t < h.life || h.rocks.length > 0;
    };
    h.end = () => { h.rocks.forEach((r) => hzRoot.remove(r.g)); h.rocks = []; };
  }
  function hzImpact(p, size, h) {                 // a meteor comes down at p
    const H = HAZARD.meteors, K = hzKit(), wet = hzWet(p), at = hzAt(p), up = new T3.Vector3(p[0], p[1], p[2]), big = size / H.size[1];
    // the blast: a ball of fire swelling out, fire and smoke thrown up, a ring running out over the ground
    for (let i = 0; i < 12; i++) {
      const v = new T3.Vector3(jitter(1), jitter(1), jitter(1)).normalize().multiplyScalar(hzRand(0.1, 0.35) * big).addScaledVector(up, hzRand(0.05, 0.3) * big);
      if (wet) hzPuff(K.smoke, at, v.addScaledVector(up, 0.3 * big), size * 0.8, size * 2.2, SPRAY_HZ, SPRAY_HZ, hzRand(0.9, 1.6), -0.25, 1.6);
      else hzPuff(K.flare, at, v, size * 1.3, size * hzRand(2.4, 3.6), i < 3 ? FIRE_HOT : FIRE_BALL, FIRE_END, hzRand(0.7, 1.3), 0.04, 2.2);
    }
    for (let i = 0; i < 12; i++) {
      const v = new T3.Vector3(jitter(0.12), jitter(0.12), jitter(0.12)).addScaledVector(up, hzRand(0.06, 0.2) * big);
      hzPuff(K.smoke, at, v, size * 0.7, size * hzRand(1.8, 2.8), wet ? SPRAY_HZ : SMOKE_LIGHT, wet ? SPRAY_HZ : SOOT, hzRand(2.5, 4.5), wet ? -0.02 : 0.03, 0.8);
    }
    const ring = new T3.Mesh(K.ring, new T3.MeshBasicMaterial({ color: wet ? SPRAY_HZ : col('#ffb36a'), transparent: true, opacity: 0.9, depthWrite: false, blending: wet ? T3.NormalBlending : T3.AdditiveBlending }));
    surfaceQuat(p, 0, ring.quaternion); ring.position.copy(hzAt(p, 0.006));
    hzRoot.add(ring);
    hz.rings.push({ m: ring, t: 0, r: size * 7 });
    // rock thrown out of it
    for (let i = 0; i < (wet ? 0 : 10 + Math.round(big * 6)); i++) {
      const v = new T3.Vector3(jitter(0.5), jitter(0.5), jitter(0.5)).multiplyScalar(big).addScaledVector(up, hzRand(0.3, 0.7) * Math.sqrt(big));
      hzBit(at.clone().addScaledVector(up, size * 0.5), v, size * hzRand(0.15, 0.35), i % 3 ? ROCKC : col('#ff8a3a'));
    }
    hz.glow = Math.max(hz.glow, 0.45 * Math.min(1.6, big));
    hz.kick = Math.max(hz.kick, 0.55 * Math.min(1.6, big));
    rumble(hzRand(45, 70), 0.6, 0.08);
    const reach = size * H.crater / R;
    for (const o of hzCars()) hzKnock(o, p, reach * H.reach, H.knock, H.spin);
    if (wet) return;
    hzWreck(p, reach * 1.6, 'blast');
    hzDent(p, reach, size * H.deep);
    hzScar(p, reach * 1.5, 0.9);
    const mark = hzSheet(p, reach * R * 2.9, K.crater, new T3.Color(1, 1, 1), 1);
    hzMark(mark, H.mark, true);
  }

  // A tornado: a funnel of spinning dust from a dark cloud, snaking over the land near you; it tears up what it passes,
  // trees, rocks and buildings whirled up it in bits and flung out, dust round its foot, and pulls in and spins a car.
  function hzTornado(h) {
    const H = HAZARD.tornado, K = hzKit();
    h.p = mode === 'race' ? hzAround(hzFocus(0.16), 0.03) : hzAround(hzScreen(H.screen) || hzFocus(), 0.04);
    h.dir = hzPerp(h.p); h.spin = 0; h.size = 0.001; h.home = h.p;
    h.obj = new T3.Group();
    h.mats = K.funnelSpec.map(K.funnelMat);
    h.walls = h.mats.map((m, i) => { const w = new T3.Mesh(K.funnel, m); w.scale.set(1 - i * 0.2, 1 - i * 0.03, 1 - i * 0.2); w.renderOrder = 3 - i; h.obj.add(w); return w; });
    // the cloud it hangs from: puffs in a turning wheel
    h.cloudMat = std('#7a7e86', { roughness: 1, flatShading: true, transparent: true, depthWrite: false });
    h.cloud = new T3.Group();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, rr = i < 4 ? 0.03 : hzRand(0.1, 0.24), puff = new T3.Mesh(geo.puff, h.cloudMat);
      puff.position.set(Math.cos(a * (i < 4 ? 4 : 1)) * rr, hzRand(-0.02, 0.03), Math.sin(a * (i < 4 ? 4 : 1)) * rr);
      const s = hzRand(0.9, 1.5) * (i < 4 ? 1.3 : 1); puff.scale.set(s * 2.6, s * 1.6, s * 2.6);
      h.cloud.add(puff);
    }
    h.cloud.position.y = H.tall * 1.02;
    h.obj.add(h.cloud);
    hzRoot.add(h.obj);
    const q = new T3.Quaternion(), lean = new T3.Quaternion(), ax = new T3.Vector3(1, 0, 0), foot = new T3.Vector3(), top = new T3.Vector3(), near = new T3.Vector3();
    let scarT = 0;
    h.step = (dt) => {
      const goal = mode === 'race' ? hzFocus(0.1) : h.home, to = sub(goal, scale(h.p, dot(goal, h.p))), side = cross(h.p, h.dir);   // on the first screen it roams where it is seen from the side
      const want = Math.atan2(dot(to, side), dot(to, h.dir) + 1e-6) * (mode === 'race' ? 0.6 : 1.2) + jitter(H.turn);
      h.dir = norm(add(h.dir, scale(side, clamp(want, -1.5, 1.5) * dt)));
      h.p = norm(add(h.p, scale(h.dir, H.speed * (0.8 + 0.2 * h.power) * dt)));
      h.dir = norm(sub(h.dir, scale(h.p, dot(h.dir, h.p))));
      const k = Math.min(1, h.t / H.grow) * Math.min(1, (h.life - h.t) / H.grow), size = Math.max(0.001, k) * (0.75 + 0.25 * h.power);
      h.size = size;
      h.spin += dt * 6;
      surfaceQuat(h.p, 0, q);
      h.obj.quaternion.copy(q).multiply(lean.setFromAxisAngle(ax, Math.sin(h.t * 1.1) * 0.1));
      h.walls.forEach((w, i) => { w.rotation.y = h.spin * (1 + i * 0.6); });
      h.cloud.rotation.y = h.spin * 0.12;
      h.mats.forEach((m, i) => { m.map.offset.y -= dt * (0.35 + i * 0.25); m.map.offset.x += dt * (0.3 + i * 0.2); });
      hzAt(h.p, -0.004, h.obj.position);
      h.obj.scale.setScalar(size);
      let show = 1;
      if (mode === 'race') {                     // in a race it thins as it comes between the view and your car
        h.obj.getWorldPosition(foot); top.set(0, H.tall, 0); h.obj.localToWorld(top);
        const d = near.copy(camera.position).sub(foot), along = clamp(d.dot(top.sub(foot)) / Math.max(1e-6, top.lengthSq()), 0, 1);
        show = smooth(0.18, 0.42, d.distanceTo(top.multiplyScalar(along)));
      }
      h.mats.forEach((m, i) => { m.opacity = K.funnelSpec[i][1] * show; });
      h.obj.getWorldPosition(foot); top.set(0, 1, 0).applyQuaternion(h.obj.getWorldQuaternion(hzQ2));
      const down = -top.dot(near.copy(foot).sub(camera.position).normalize());   // 1: seen from right above, where the cloud would hide the funnel
      h.cloudMat.opacity = show * (1 - 0.8 * smooth(0.45, 0.85, down));
      // dust whirled round its foot, and what it passes torn up into it
      const at = h.obj.position, up = new T3.Vector3(h.p[0], h.p[1], h.p[2]), t1 = hzPerp(h.p), t2 = cross(h.p, t1);
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU, rr = H.foot * size * hzRand(1.5, 4);
        const off = new T3.Vector3().addScaledVector(hzV.set(t1[0], t1[1], t1[2]), Math.cos(a) * rr).addScaledVector(hzS.set(t2[0], t2[1], t2[2]), Math.sin(a) * rr);
        const sw = new T3.Vector3().addScaledVector(hzV.set(t1[0], t1[1], t1[2]), -Math.sin(a)).addScaledVector(hzS.set(t2[0], t2[1], t2[2]), Math.cos(a)).multiplyScalar(0.35 * size).addScaledVector(up, 0.05 * size);
        hzPuff(K.smoke, at.clone().add(off), sw, 0.01 * size, hzRand(0.022, 0.045) * size, DUST_LIGHT, DUST, hzRand(1, 1.8), 0.03, 1.5);
      }
      if (Math.random() < dt * 6) hzBit(at.clone().addScaledVector(up, 0.01), new T3.Vector3(), hzRand(0.005, 0.011), Math.random() < 0.5 ? DIRT : DUST, 6, h);
      if (k > 0.5) hzWreck(h.p, H.wreck * size, 'whirl', h);
      if ((scarT -= dt) <= 0) { scarT = 0.25; hzScar(h.p, H.wreck * size * 0.9, 0.22); }
      for (const o of hzCars()) {
        const got = hzKnock(o, h.p, H.reach * size, H.pull * dt * 4, 0, true);
        if (got) { o.car.r += H.spin * got * dt * (o.car.r >= 0 ? 1 : -1); o.car.vx *= 1 - 0.6 * got * dt; }
      }
      if (Math.random() < dt * 1.5) rumble(hzRand(30, 45), 0.8, 0.03 * k);
      return h.t < h.life;
    };
    h.end = () => {
      hzRoot.remove(h.obj); h.mats.forEach((m) => { m.map.dispose(); m.dispose(); }); h.cloudMat.dispose();
      h.done = true;
    };
  }

  // The burning earth: fire catches in a few places on the face you see, small at first; it spreads ever faster and jumps
  // to new places all round the planet, till (about half a minute in) the whole of it burns. Behind its front the land
  // is char and the trees and buildings black; it smokes, then dies down, and the land greens again.
  let hzFlames = null;
  function hzFire(h) {
    const H = HAZARD.fire, K = hzKit(), U = fireU.uFireAt.value, pace = H.pace * (0.75 + 0.25 * h.power);
    const first = hzFocus(), land = (q) => { for (let i = 0; i < 12 && hzWet(q); i++) q = hzAround(q, 0.3); return q; };
    const spots = [];
    for (let i = 0; i < FIRE_AT; i++) {
      const p = i === 0 ? land(hzAround(first, 0.1)) : i < H.start ? land(hzAround(first, 0.5)) : land(norm([jitter(2), jitter(2), jitter(2)]));
      const when = i < H.start ? i * 1.5 : H.jumps[(i - H.start) % H.jumps.length] * (1.15 - 0.15 * h.power);
      U[i].set(p[0], p[1], p[2], when);
      spots.push({ p, when });
    }
    const caught = (q) => { let t = 1e6; for (const s of spots) t = Math.min(t, s.when + Math.sqrt(Math.max(0, hzGap(q, s.p) - 0.015) / pace)); return t; };
    // the flames: copies over the land (not the sea, not the road), each lit when the front reaches it
    if (!hzFlames || hzFlames.cur !== cur) {
      if (hzFlames) { hzRoot.remove(hzFlames.mesh); hzFlames.mesh.geometry.dispose(); }
      const pts = [], N = H.flames * 2, golden = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < N && pts.length < H.flames; i++) {
        const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), a = golden * i;
        const q = norm([Math.cos(a) * r + jitter(0.01), y, Math.sin(a) * r + jitter(0.01)]);
        if (hzWet(q)) continue;
        let onRoad = false;
        for (let j = 0; j < M && !onRoad; j += 6) onRoad = dot(q, cur.P[j]) > Math.cos((HW + 0.012) * 1.2);
        if (!onRoad) pts.push(q);
      }
      const g = K.flameG.clone(), m = new T3.MeshBasicMaterial({ map: K.flameMap, color: col('#ffd9a8'), transparent: true, depthWrite: false, side: T3.DoubleSide, blending: T3.AdditiveBlending });   // they glow
      const mesh = new T3.InstancedMesh(g, m, pts.length);
      pts.forEach((q, i) => { mesh.setMatrixAt(i, hzM.compose(hzAt(q, -0.002), surfaceQuat(q, Math.random() * TAU, hzQ), hzS.setScalar(1))); });
      g.setAttribute('aIgnite', new T3.InstancedBufferAttribute(new Float32Array(pts.length), 1));
      g.setAttribute('aSeed', new T3.InstancedBufferAttribute(Float32Array.from(pts, () => Math.random()), 1));
      g.setAttribute('aSize', new T3.InstancedBufferAttribute(new Float32Array(pts.length), 1));
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, fireU, { uTime: seaTime, uBurn: { value: H.burn } });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uFire;\nuniform float uTime;\nuniform float uBurn;\nattribute float aIgnite;\nattribute float aSeed;\nattribute float aSize;')
          .replace('#include <begin_vertex>', ['#include <begin_vertex>',
            'float life = uFire.x - aIgnite;',
            'float on = step(0.0, life) * step(life, uBurn) * uFire.y;',
            'float grow = smoothstep(0.0, 2.5, life) * (1.0 - smoothstep(uBurn - 4.0, uBurn, life));',
            'float s = aSize * grow * on;',
            'float lick = 1.0 + 0.3 * sin(uTime * 9.0 + aSeed * 40.0) + 0.15 * sin(uTime * 15.0 + aSeed * 17.0);',
            'transformed.y *= s * lick;',
            'transformed.xz *= s * (1.1 - 0.1 * lick);',
            'transformed.x += sin(uTime * 3.0 + aSeed * 9.0 + position.y * 6.0) * 0.12 * position.y * s;'].join('\n'));
      };
      m.customProgramCacheKey = () => 'hz-flames';
      mesh.frustumCulled = false;
      hzRoot.add(mesh);
      hzFlames = { mesh, pts, cur };
    }
    const F = hzFlames, ign = F.mesh.geometry.attributes.aIgnite, big = F.mesh.geometry.attributes.aSize;
    F.pts.forEach((q, i) => { const t = caught(q); ign.array[i] = t; big.array[i] = H.size * hzRand(0.7, 1.3) * (0.55 + 0.9 * smooth(4, 30, t)) * (0.85 + 0.15 * h.power); });
    ign.needsUpdate = big.needsUpdate = true;
    F.mesh.visible = true;
    const order = F.pts.map((_, i) => i).sort((a, b) => ign.array[a] - ign.array[b]);   // by when each catches
    const from = (t) => { let lo = 0, hi = order.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ign.array[order[m]] < t) lo = m + 1; else hi = m; } return lo; };
    const end = h.life - H.fade;
    fireU.uFire.value.set(0, 1, 1, pace);
    let smokeT = 0;
    h.step = (dt) => {
      const u = fireU.uFire.value, t = h.t;
      u.x = t;
      u.y = 1 - smooth(end - 4, end, t);
      u.z = 1 - smooth(end, h.life, t);
      K.flameMap.offset.x += dt * 0.12;
      // how much of the face in view burns just now, from a sample of the flames
      const front = hzFront();
      let burning = 0, seen = 0;
      for (let j = 0; j < 40; j++) {
        const i = (Math.random() * F.pts.length) | 0, q = F.pts[i];
        if (dot(q, front) < 0.3) continue;
        seen++;
        const life = t - ign.array[i];
        if (life > 0 && life < H.burn) burning++;
      }
      const share = seen ? burning / seen : 0;
      h.share = (h.share || 0) + (share * u.y - (h.share || 0)) * Math.min(1, dt * 2);
      hz.glow = Math.max(hz.glow, h.share * 0.55);
      hz.dark = Math.min(hz.dark, 1 - h.share * 0.25);   // the smoke dims the day a little, never so much the land is lost
      // smoke going up from the flames you can see, and sparks
      smokeT += dt * (4 + 40 * h.share);
      while (smokeT > 1) {
        smokeT -= 1;
        const a = from(t - H.burn), b = from(t - 0.5);                 // one of the flames burning now
        if (b <= a) break;
        const i = order[a + ((Math.random() * (b - a)) | 0)], q = F.pts[i];
        if (dot(q, front) < 0.15) continue;
        const at = hzAt(q, 0.02), up = hzV.set(q[0], q[1], q[2]);
        const s = big.array[i];
        hzPuff(K.haze, at, up.clone().multiplyScalar(0.05).add(new T3.Vector3(jitter(0.02), jitter(0.02), jitter(0.02))), s * 0.35, s * hzRand(1.1, 1.8), SMOKE_HZ, SOOT, hzRand(3, 5), 0.02, 0.5);
        if (Math.random() < 0.5) hzPuff(K.flare, at, up.clone().multiplyScalar(hzRand(0.08, 0.16)).add(new T3.Vector3(jitter(0.04), jitter(0.04), jitter(0.04))), 0.003, 0.001, FIRE_HOT, FIRE_MID, hzRand(0.8, 1.6), 0.02, 0.3);
      }
      if (Math.random() < dt * (0.5 + h.share * 3)) rumble(hzRand(70, 110), 0.5, 0.02 + 0.03 * h.share);
      return t < h.life;
    };
    h.end = () => { fireU.uFire.value.set(0, 0, 0, pace); if (hzFlames) hzFlames.mesh.visible = false; };
  }

  // A giant tire: it drops out of the sky, rolls twice round the whole planet over everything in its way (all of it
  // broken, thrown out from under it), leaving its print pressed into the land, then bounces off into space.
  function hzTire(h) {
    const H = HAZARD.tire, K = hzKit(), Ro = H.size * (0.85 + 0.15 * h.power), W = H.wide * (0.85 + 0.15 * h.power), Ri = Ro * 0.58;
    // its path: a great circle through the face you see (or your car in a race), across it
    let C, D, A;
    const at = (th) => add(scale(C, Math.cos(th)), scale(D, Math.sin(th)));
    const aim = () => {
      if (mode === 'race') {                     // in a race it comes down beside the road ahead of you (kept ahead as it falls) and rolls across in front
        C = norm(add(pl.p, scale(pl.h, 0.22)));
        const s = cross(pl.p, pl.h);
        D = norm(sub(s, scale(C, dot(s, C))));
      } else {                                   // on the first screen high on the face, going up and across the picture, away over the planet's edge, so its side and tread both show
        C = hzScreen(0.2) || hzFocus();
        hzV.set(0.6, 0.8, 0).applyQuaternion(camera.quaternion).applyQuaternion(hzInv.copy(globe.quaternion).invert());
        D = norm(sub([hzV.x, hzV.y, hzV.z], scale(C, hzV.x * C[0] + hzV.y * C[1] + hzV.z * C[2])));
      }
      A = norm(cross(C, D));
    };
    aim();
    const th0 = mode === 'race' ? -0.2 : -0.14, laps = H.laps * TAU, roll = h.life - H.drop - H.leave;
    // the tire: tread, sidewalls and its lugs, in Gemini's rubber
    const rubber = std('#bdbdc4', { map: K.rubberMap, roughness: 0.6, side: T3.DoubleSide }), side = std('#a9a9b0', { map: K.sideMap, roughness: 0.55, side: T3.DoubleSide });
    const lugM = std('#3c3c41', { roughness: 0.7, flatShading: true }), beadM = std('#1f1f22', { roughness: 0.9, side: T3.DoubleSide });
    const tire = new T3.Group();
    const band = new T3.Mesh(new T3.CylinderGeometry(Ro * 0.97, Ro * 0.97, W * 0.92, 56, 1, true), rubber);   // round its axle, local Y
    const wallPts = (s) => { const p = []; for (let i = 0; i <= 8; i++) { const f = i / 8; p.push(new T3.Vector2(Ri + (Ro * 0.97 - Ri) * f, s * (W * 0.38 + Math.sin(f * Math.PI) * W * 0.1 + f * f * W * 0.08))); } return p; };
    const wallA = new T3.Mesh(new T3.LatheGeometry(wallPts(1), 56), side), wallB = new T3.Mesh(new T3.LatheGeometry(wallPts(-1), 56), side);
    const bead = new T3.Mesh(new T3.CylinderGeometry(Ri, Ri, W * 0.76, 40, 1, true), beadM);
    const lugs = [], nLug = 30;
    for (let i = 0; i < nLug; i++) for (const s of [-1, 1]) {   // the tread's blocks, in two rows that meet in a chevron
      const a = (i + (s > 0 ? 0.5 : 0)) / nLug * TAU;
      lugs.push(new T3.BoxGeometry(Ro * 0.2, W * 0.44, Ro * 0.09).rotateZ(s * 0.55).translate(0, s * W * 0.21, Ro * 0.985).rotateY(a).toNonIndexed());
    }
    const lugG = hzJoin(lugs);
    lugG.computeVertexNormals();
    const lugMesh = new T3.Mesh(lugG, lugM);
    for (const o of [band, wallA, wallB, bead, lugMesh]) { o.castShadow = true; tire.add(o); }
    hzRoot.add(tire);
    h.mats = [rubber, side, lugM, beadM];
    h.geos = [band.geometry, wallA.geometry, wallB.geometry, bead.geometry, lugG];
    // its print: a band all the way round, shown as it goes
    const S = 900, pos = new Float32Array((S + 1) * 6), wet = new Float32Array((S + 1) * 2), uv = [], ang = [], idx = [], half = W * 0.5 / R;
    for (let s = 0; s <= S; s++) {
      for (const k of [0, 1]) { uv.push(k, s / S * TAU * R / (W * 1.1)); ang.push(s / S * TAU); }
      if (s) { const b = s * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
    }
    const pg = new T3.BufferGeometry();
    pg.setAttribute('position', new T3.BufferAttribute(pos, 3)); pg.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
    pg.setAttribute('aAng', new T3.Float32BufferAttribute(ang, 1)); pg.setAttribute('aWet', new T3.BufferAttribute(wet, 1));
    pg.setIndex(idx);
    const lay = () => {                          // the print laid along the path as it is now, on the land
      for (let s = 0; s <= S; s++) {
        const q = at(th0 + s / S * TAU);
        for (const k of [0, 1]) {
          const e = norm(add(q, scale(A, (k ? 1 : -1) * half))), gh = groundAt(e), r = R + Math.max(gh, SEA) + 0.005, j = s * 2 + k;
          pos[j * 3] = e[0] * r; pos[j * 3 + 1] = e[1] * r; pos[j * 3 + 2] = e[2] * r; wet[j] = gh < SEA ? 1 : 0;
        }
      }
      pg.attributes.position.needsUpdate = pg.attributes.aWet.needsUpdate = true;
      pg.computeBoundingSphere();
    };
    lay();
    const reveal = { value: 0 }, printMat = new T3.MeshBasicMaterial({ map: K.load('tread', [1, 1]), color: col('#4a3a2e'), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: T3.DoubleSide });
    printMat.onBeforeCompile = (sh) => {
      sh.uniforms.uReveal = reveal;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAng;\nattribute float aWet;\nvarying float vAng;\nvarying float vWet;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAng = aAng;\nvWet = aWet;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uReveal;\nvarying float vAng;\nvarying float vWet;')
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\nif (vAng > uReveal || vWet > 0.5) discard;');
    };
    printMat.customProgramCacheKey = () => 'hz-print';
    const print = new T3.Mesh(pg, printMat);
    hzRoot.add(print);
    h.print = print;
    let g = 0, th = th0, spin = 0, dustT = 0, boomT = 0, lastWreck = th0;
    const up3 = new T3.Vector3();
    h.step = (dt) => {
      const t = h.t;
      let height = 0, phase;
      if (t < H.drop) {                          // falling out of the sky onto its path, and a bounce
        const k = t / H.drop;
        if (mode === 'race' && !h.landed) aim();
        height = k < 0.75 ? (1 - k / 0.75) ** 2 * H.high : Math.sin((k - 0.75) / 0.25 * Math.PI) * Ro * 0.4;
        phase = 'drop';
        if (k >= 0.75 && !h.landed) { h.landed = true; if (mode === 'race') lay(); hz.kick = Math.max(hz.kick, 1.2); rumble(40, 1.2, 0.1); hzWreck(at(th0), half * 2.2, 'blast'); }
      } else if (t < H.drop + roll) {            // rolling: slow to start, then on round at its pace
        const k = (t - H.drop) / roll;
        th = th0 + laps * (k < 0.08 ? (k * k) / 0.16 : k - 0.04) / 0.96;
        phase = 'roll';
      } else {                                   // off into space
        const k = (t - H.drop - roll) / H.leave;
        th = th0 + laps + k * 0.8;
        height = k * k * H.high * 1.4;
        phase = 'leave';
      }
      const q = at(th), gq = Math.max(groundAt(q), SEA, groundAt(norm(add(q, scale(A, half)))), groundAt(norm(sub(q, scale(A, half)))));
      g += (gq - g) * Math.min(1, dt * 10);
      h.at = q;
      up3.set(q[0], q[1], q[2]);
      tire.position.copy(up3).multiplyScalar(R + g + Ro + height);
      spin = (th - th0) * R / Ro + (phase === 'drop' ? t * 3 : 0);   // rolling: its round the ground it has gone over
      basisQuat(A, q, hzQ);                      // its axle along the path's axis, local Z out from the planet
      hzQ2.setFromAxisAngle(hzY, spin);
      tire.quaternion.copy(hzQ).multiply(hzQ2);
      if (phase !== 'roll') {
        reveal.value = Math.max(reveal.value, Math.min(TAU, th - th0));
        if (phase === 'leave') tire.scale.setScalar(Math.max(0.001, 1 - smooth(0.6, 1, (t - H.drop - roll) / H.leave)));
        return t < h.life;
      }
      reveal.value = Math.max(reveal.value, Math.min(TAU, th - th0));
      // under it: everything broken and thrown out ahead and aside; cars knocked flying; dust and clods up behind
      const fwd = norm(cross(A, q));
      for (let s = lastWreck; s <= th; s += half * 0.8) hzWreck(at(s), half * 1.15, 'roll', null, scale(fwd, 0.6));
      lastWreck = th;
      for (const o of hzCars()) hzKnock(o, q, half * 1.6, H.knock, H.spin);
      if ((dustT -= dt) <= 0) {
        dustT = 0.03;
        const wetHere = groundAt(q) < SEA;
        for (const k of [-1, 1]) {
          const e = norm(add(q, scale(A, k * half * hzRand(0.5, 1.1)))), base = hzAt(e, 0.004);
          const v = new T3.Vector3(-fwd[0], -fwd[1], -fwd[2]).multiplyScalar(hzRand(0.15, 0.35)).addScaledVector(up3, hzRand(0.15, 0.4)).add(new T3.Vector3(A[0], A[1], A[2]).multiplyScalar(k * hzRand(0.05, 0.2)));
          hzPuff(K.smoke, base, v, 0.02, hzRand(0.05, 0.09), wetHere ? SPRAY_HZ : DUST, wetHere ? SPRAY_HZ : DUST, hzRand(1.2, 2.2), wetHere ? -0.1 : 0.02, 1.4);
          if (!wetHere && Math.random() < 0.5) hzBit(base, v.multiplyScalar(1.6), hzRand(0.005, 0.012), DIRT, hzRand(2, 4));
        }
      }
      // it shakes the ground as it passes near
      const near = dot(q, hzFocus());
      hz.shake = Math.max(hz.shake, 0.55 * smooth(0.6, 0.98, near));
      if ((boomT -= dt) <= 0) { boomT = 0.35; rumble(hzRand(32, 45), 0.5, 0.03 + 0.06 * smooth(0.5, 0.95, near)); }
      return t < h.life;
    };
    h.end = () => {
      hzRoot.remove(tire);
      h.mats.forEach((m) => m.dispose()); h.geos.forEach((gg) => gg.dispose());
      if (h.print) { hzRoot.remove(h.print); hzMark(h.print, H.printFade, false); h.print = null; }   // its print stays a while, then fades
    };
  }

  // A volcano: a mountain pushes up out of the land beside the road, throws lava, and smokes; the lava lands in
  // glowing splashes that cool, and knocks a car it lands by. Then it sinks away again.
  // Where it rises is chosen by rule, near where you look: on dry land (its middle and round its foot), its foot clear
  // of the road and of everything built (buildings, streets and lanes, fields, a city's blocks), so it never comes up
  // under a village or a farm; of the places that are, the highest ground, then the nearest. If none near is, it looks
  // further out; failing that, the clearest place it found.
  function hzVolcano(h) {
    const H = HAZARD.volcano, K = hzKit(), racing = mode === 'race', c = racing ? hzFocus(0.14) : hzScreen(H.screen) || hzFocus();
    const need = H.wide * (0.85 + 0.2 * h.power) * 1.15 / R;   // its foot, in radians, and a little
    const built = [];                                      // what stands: each place and how far round it it reaches
    for (const d of cur.decor) if (BUILT[d.type]) built.push([d.p, d.rad || 0.01]);
    for (const w of cur.ways) for (const p of w.pts) built.push([p, w.w + w.walk]);
    for (const f of cur.fields) built.push([f.p, Math.hypot(f.a, f.b)]);
    for (const cy of (cur.cities || []).concat(cur.airports || [])) for (const p of cy.cover) built.push([p, cy.cr]);
    const dryFoot = (p) => { const t = hzPerp(p), b = cross(p, t); return [0, 1, 2, 3].every((k) => !hzWet(norm(add(p, scale(k % 2 ? b : t, (k < 2 ? 1 : -1) * need * 0.5))))); };
    let best = null;
    for (const reach of [H.away[1], H.away[1] * 1.7]) {
      for (let i = 0; i < 40; i++) {
        const p = hzAround(c, reach), d = hzGap(p, c);
        if ((racing && (d < H.away[0] * 0.6 || dot(sub(p, pl.p), pl.h) < 0)) || hzWet(p)) continue;   // (in a race, ahead of you)
        let road = 9, town = 9;
        for (let j = 0; j < M; j += 4) road = Math.min(road, hzGap(p, cur.P[j]));
        for (const [q, r] of built) town = Math.min(town, hzGap(p, q) - r);
        const ok = road >= need && town >= need && dryFoot(p);
        const score = ok ? 10 + groundAt(p) * 12 - d * 2 : Math.min(road, need) * 4 + Math.min(town, need) * 4 - d;
        if (!best || score > best.score) best = { p, score, ok };
      }
      if (best && best.ok) break;
    }
    h.p = (best || { p: hzAround(c, H.away[1]) }).p;
    h.mesh = new T3.Mesh(K.cone, K.coneMat);
    h.glow = new T3.Mesh(K.disc, HZM.lava);                // the crater, glowing, just over the cone's flat top
    h.glow.position.y = 1.004; h.glow.scale.set(0.18, 1, 0.18);
    h.mesh.add(h.glow);
    h.flows = new T3.Mesh(hzFlows(H.flows), HZM.flow);
    h.mesh.add(h.flows);
    surfaceQuat(h.p, Math.random() * TAU, h.mesh.quaternion);
    hzRoot.add(h.mesh);
    h.bombs = []; h.next = 0; h.smoke = 0;
    const base = hzAt(h.p, -0.01), up = new T3.Vector3(h.p[0], h.p[1], h.p[2]);
    h.step = (dt) => {
      const rise = smooth(0, H.rise, h.t) * (1 - smooth(h.life - H.sink, h.life, h.t)), wide = H.wide * (0.85 + 0.2 * h.power), tall = H.tall * (0.85 + 0.2 * h.power);
      h.mesh.scale.set(wide, Math.max(0.001, tall), wide);
      h.mesh.position.copy(base).addScaledVector(up, -tall * (1 - rise));
      const erupting = h.t > H.rise && h.t < h.life - H.sink - 1;
      if (h.t < H.rise) hz.shake = Math.max(hz.shake, 0.35 * h.power);
      const crater = new T3.Vector3().copy(h.mesh.position).addScaledVector(up, tall * rise);
      if (erupting && (h.next -= dt) <= 0) {
        h.next = H.every / h.power * hzRand(0.5, 1.5);
        const s = hzPerp(h.p), b = cross(h.p, s), a = Math.random() * TAU, side = hzRand(0.2, 1) * H.side;
        const v = up.clone().multiplyScalar(hzRand(H.throw[0], H.throw[1])).add(new T3.Vector3(...add(scale(s, Math.cos(a) * side), scale(b, Math.sin(a) * side))));
        const m = new T3.Mesh(K.ball, HZM.lava);
        m.scale.setScalar(hzRand(0.011, 0.02)); m.position.copy(crater);
        hzRoot.add(m);
        h.bombs.push({ m, v });
      }
      if (rise > 0.6 && (h.smoke -= dt) <= 0) {   // a column of smoke, from as soon as it is up
        h.smoke = 0.07;
        emit([crater.x, crater.y, crater.z], [up.x * 0.26 + jitter(0.05), up.y * 0.26 + jitter(0.05), up.z * 0.26 + jitter(0.05)], VOLC_ASH, hzRand(0.06, 0.1), hzRand(2.6, 3.6), 3.5, 0, HAZE_SEE);
        emit([crater.x, crater.y, crater.z], [up.x * 0.3 + jitter(0.08), up.y * 0.3 + jitter(0.08), up.z * 0.3 + jitter(0.08)], VOLC_FIRE[(Math.random() * 3) | 0], 0.025, 0.5, 1, 1.5, 1);
      }
      for (const bm of h.bombs) {
        const q = bm.m.position, len = q.length();
        bm.v.addScaledVector(q, -H.fall * dt / len);
        q.addScaledVector(bm.v, dt);
        if (Math.random() < 0.7) emit([q.x, q.y, q.z], [0, 0, 0], VOLC_FIRE[(Math.random() * 3) | 0], 0.022, 0.35, 0.8, 0, 0.9);
        const p = [q.x / len, q.y / len, q.z / len];
        if (bm.v.dot(q) > 0 || len > R + Math.max(groundAt(p), SEA) + 0.004) continue;
        bm.done = true;
        hzRoot.remove(bm.m);
        const wet = hzWet(p);
        volcBurst(p, 0.025, wet);
        if (!wet) volcSplat(p, H.splat * hzRand(0.6, 1.2), '#2e2420', H.cool, '#ff7a22');
        for (const o of hzCars()) hzKnock(o, p, H.reach, H.knock, H.spin);
      }
      h.bombs = h.bombs.filter((bm) => !bm.done);
      return h.t < h.life || h.bombs.length > 0;
    };
    h.end = () => { h.bombs.forEach((bm) => hzRoot.remove(bm.m)); hzRoot.remove(h.mesh); h.flows.geometry.dispose(); };
  }


  /* ---------- the Moon's own disasters (HAZARD: quake, asteroid, flare, collapse, vents, crash) ----------
     The Moon has no air, so nothing there burns or blows, and the grey dust and rock they throw up flies in clean arcs
     and falls straight back down. All made in 3D here, their marks on the land drawn here too (no pictures). */
  const MOON_DUST = col('#cbc7be'), MOON_DUST_DARK = col('#8e8a83'), MOON_ROCK = col('#7a766f'), MOON_DEEP = col('#141519'), MOON_TORN = col('#5d5a55');
  const SPARK_BLUE = rgb('#cdeeff'), SPARK_HOT = rgb('#ffc070'), STORM_HALO = col('#8fd3ff'), STORM_SUN = col('#d4ecff'), GAS_GLOW = col('#eafcff'), GAS_END = col('#7cc6ff');
  const SHIP_BITS = [col(SCENE.base), col(SCENE.foil), col(SCENE.solar), col(SCENE.steel), col(SCENE.stripe)];
  const whiteLight = new T3.AmbientLight(0xfff4e6, 0);           // an asteroid's flash, white over everything
  scene.add(whiteLight);
  const hzRoadGap = (p) => { let d = 9; for (let j = 0; j < M; j += 4) d = Math.min(d, hzGap(p, cur.P[j])); return d; };   // how far from the road (radians)
  const hzAlong = (p, d, s) => norm(add(scale(p, Math.cos(s)), scale(d, Math.sin(s))));      // s radians on from p, setting off along d
  const hzTangent = (p) => { const t = hzPerp(p), b = cross(p, t), a = Math.random() * TAU; return add(scale(t, Math.cos(a)), scale(b, Math.sin(a))); };   // any way along the land at p
  // Where the cars will be in about `secs` (in a race yours; on the first screen the two going round, which the view
  // follows), as a place on the road: so what comes is in front of you, when you get there.
  function hzRoadAhead(secs) {
    const o = mode === 'race' ? pl : car.me;
    if (!o || !cur.ds) return -1;
    let t = 0, j = o.i;                          // at the pace the road is driven (its speeds, as the AI takes it)
    for (let n = 0; t < secs && n < M; n++) { t += cur.ds[j] / Math.max(0.05, cur.v ? cur.v[j] : (cur.vmax || 0.2) * 0.8); j = (j + 1) % M; }
    return j;
  }
  const hzLead = (secs) => { const j = hzRoadAhead(secs); return j < 0 ? hzFocus() : cur.P[j]; };
  // A start beside the road where you will be in `secs`, `off` (radians) out from its edge on either side, and a way
  // on with the road, turned out from it by up to `turn`.
  function hzBeside(secs, off, turn) {
    const j = hzRoadAhead(secs);
    if (j < 0) { const A = hzAround(hzFocus(), 0.15); return { A, D: hzTangent(A) }; }
    const side = hzSign(), A = norm(add(cur.P[j], scale(cur.B[j], side * (HW + off * hzRand(0.8, 1.4)))));
    const D = norm(add(cur.T[j], scale(cur.B[j], side * hzRand(0, turn))));
    return { A, D: norm(sub(D, scale(A, dot(D, A)))) };
  }
  function hzDust(p, n, speed, size, spread = 0.5, upward = 1) {   // moon dust thrown up at p: out and up, and straight back down
    const at = hzAt(p, 0.004), up = new T3.Vector3(p[0], p[1], p[2]);
    for (let i = 0; i < n; i++) {
      const s = speed * hzRand(0.6, 1.1), v = new T3.Vector3(jitter(1), jitter(1), jitter(1)).multiplyScalar(s * spread).addScaledVector(up, s * upward);
      const rise = Math.max(0.02, v.dot(up)), life = hzRand(0.9, 1.3) * (0.5 + rise * 3);
      hzPuff(HZM.smoke, at, v, size * 0.5, size * hzRand(1.1, 1.8), MOON_DUST, MOON_DUST_DARK, life, -2 * rise / life, 0);
    }
  }
  function hzMoonKit() {                         // the marks the Moon's disasters leave, drawn here: a hole's dark, a shadow, a pale ring, a young crater's rays
    const K = hzKit();
    if (K.moon) return K.moon;
    const canvasMap = (draw, n) => {
      const c = document.createElement('canvas');
      c.width = c.height = n;
      draw(c.getContext('2d'), n);
      const t = new T3.CanvasTexture(c);
      t.encoding = T3.sRGBEncoding;
      return t;
    };
    K.moon = {
      hole: disc([[0, 'rgba(9,10,13,1)'], [0.5, 'rgba(12,13,16,0.97)'], [0.74, 'rgba(46,46,50,0.55)'], [1, 'rgba(60,60,62,0)']]),
      shadow: disc([[0, 'rgba(0,0,0,0.8)'], [0.55, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]),
      ring: disc([[0, 'rgba(255,255,255,0)'], [0.42, 'rgba(255,255,255,0.06)'], [0.68, 'rgba(255,255,255,0.6)'], [0.82, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]),
      rays: canvasMap((x, n) => {               // a dark floor, a bright rim, and pale rays of dust thrown out all round
        const c = n / 2, rnd = mulberry32(977);
        x.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 28; k++) {
          const a = (k + rnd() * 0.6) / 28 * TAU, len = c * (0.5 + rnd() * 0.5), w = 0.025 + rnd() * 0.07;
          const g = x.createLinearGradient(c, c, c + Math.cos(a) * len, c + Math.sin(a) * len);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          x.fillStyle = g;
          x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a - w) * len, c + Math.sin(a - w) * len); x.lineTo(c + Math.cos(a + w) * len, c + Math.sin(a + w) * len); x.closePath(); x.fill();
        }
        x.globalCompositeOperation = 'source-over';
        const rim = x.createRadialGradient(c, c, 0, c, c, c * 0.36);
        rim.addColorStop(0, 'rgba(36,36,40,0.92)'); rim.addColorStop(0.66, 'rgba(70,69,70,0.75)'); rim.addColorStop(0.84, 'rgba(248,246,240,0.95)'); rim.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = rim; x.fillRect(0, 0, n, n);
      }, 512),
      rock: std('#7d7871', { roughness: 0.95, flatShading: true })   // an asteroid: plain grey stone, no fire (no air to burn in)
    };
    return K.moon;
  }
  // A ribbon over the land along a line of points (a crack, a trench), each point's half-width given: shown up to a share
  // of its length (`upto`) at a share of its width (`open`), laid again (`lay`) as the land under it sinks.
  function hzRibbon(pts, widths, colour, opacity) {
    const n = pts.length, pos = new Float32Array(n * 6), idx = [];
    for (let i = 1; i < n; i++) { const b = i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new T3.Mesh(g, new T3.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: T3.DoubleSide }));
    m.frustumCulled = false;
    const sides = pts.map((p, i) => norm(cross(p, norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])))));
    const rb = { m, pts, upto: 0, open: 0,
      lay() {
        const last = Math.round(rb.upto * (n - 1));
        for (let i = 0; i < n; i++) {
          const k0 = Math.min(i, last), w = i <= last ? widths[i] * rb.open : 0;
          for (const k of [0, 1]) {
            const e = norm(add(pts[k0], scale(sides[k0], (k ? 1 : -1) * w))), r = R + hzFloor(e) + 0.003, j = (i * 2 + k) * 3;
            pos[j] = e[0] * r; pos[j + 1] = e[1] * r; pos[j + 2] = e[2] * r;
          }
        }
        g.attributes.position.needsUpdate = true;
      } };
    rb.lay();
    hzRoot.add(m);
    return rb;
  }

  // A moonquake: the ground shakes hard for a while; cracks run out over the land near you, jagged, and open, the land
  // sinking along them, what stands on them broken; dust and stones jump all over the face you see, and the cars bounce
  // and slew about. The cracks stay a while, then fade; the hollows they leave stay.
  function hzQuake(h) {
    const K = hzKit(), H = HAZARD.quake;
    h.cracks = [];
    const crack = (p, d, len) => {                 // a jagged line from p, setting off along d
      const seg = len / H.steps, fine = Math.max(2, Math.round(seg / 0.008)), pts = [p];
      for (let st = 0; st < H.steps; st++) {
        d = norm(add(d, scale(cross(p, d), jitter(0.75))));   // a jag
        for (let j = 1; j <= fine; j++) pts.push(hzAlong(p, d, seg * j / fine));
        const np = pts[pts.length - 1];
        d = norm(add(scale(p, -Math.sin(seg)), scale(d, Math.cos(seg))));   // the way on, at the new point
        p = np;
      }
      return pts;
    };
    for (let k = 0; k < H.cracks; k++) {           // one after another, each beside the road a little before you get there, running on with it
      const len = hzRand(H.len[0], H.len[1]) * (0.8 + 0.2 * h.power);
      let pts = null, most = -1;
      for (let i = 0; i < 8 && most < HW + H.wide * 1.5; i++) {   // (as clear of the road as it can be all along)
        const { A, D } = hzBeside(1.6 + k * H.every, 0.03, 0.35), line = crack(A, D, len);
        let near = 9;
        for (let j = 0; j < line.length; j += 3) near = Math.min(near, hzRoadGap(line[j]));
        if (near > most) { most = near; pts = line; }
      }
      const n = pts.length, widths = pts.map((_, i) => H.wide * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * (i + 0.5) / n), 0.6)) * hzRand(0.7, 1.3));
      h.cracks.push({ rb: hzRibbon(pts, widths, MOON_DEEP, 0.94), at: 0.3 + k * H.every, n, sunk: 0, relay: 0 });
    }
    let jolt = 0, spurt = 0;
    h.step = (dt) => {
      const env = smooth(0, 1.2, h.t) * (1 - smooth(h.life - 3, h.life, h.t)), pulse = 0.7 + 0.3 * Math.sin(h.t * 9) * Math.sin(h.t * 2.3);
      hz.shake = Math.max(hz.shake, H.shake * h.power * env * pulse);
      for (const ck of h.cracks) {
        const u = clamp((h.t - ck.at) / H.open, 0, 1);
        if (u <= 0) continue;
        const was = ck.rb.upto;
        ck.rb.upto = 1 - (1 - u) * (1 - u);
        ck.rb.open = Math.min(1, u * 1.8);
        const tip = Math.floor(ck.rb.upto * (ck.n - 1));
        for (; ck.sunk <= tip; ck.sunk++) {        // the land sinks along it as it runs; what stands there breaks; dust and stones jump
          if (ck.sunk % 3) continue;
          const q = ck.rb.pts[ck.sunk], up = new T3.Vector3(q[0], q[1], q[2]);
          hzDent(q, H.wide * 1.9, H.deep * (0.8 + 0.2 * h.power));
          hzWreck(q, H.reach, 'blast');
          hzDust(q, 3, 0.3, 0.02, 0.4);
          if (Math.random() < 0.6) hzBit(hzAt(q, 0.01), up.multiplyScalar(hzRand(0.2, 0.4)).add(new T3.Vector3(jitter(0.08), jitter(0.08), jitter(0.08))), hzRand(0.006, 0.014), MOON_ROCK, hzRand(3, 5));
          for (const o of hzCars()) hzKnock(o, q, H.reach * 1.6, H.knock * 2, H.spin);
        }
        if (ck.rb.upto > was || u < 1) { if ((ck.relay -= dt) <= 0) { ck.relay = 0.12; ck.rb.lay(); } }
        else if (!ck.done) { ck.done = true; ck.rb.lay(); }
      }
      // the ground jumps all over the face you see
      spurt -= dt * 26 * env * h.power;
      while (spurt < 0) {
        spurt += 1;
        const q = hzFace();
        hzDust(q, 1, hzRand(0.1, 0.25), hzRand(0.01, 0.02), 0.3);
        if (Math.random() < 0.12) hzBit(hzAt(q, 0.006), new T3.Vector3(q[0], q[1], q[2]).multiplyScalar(hzRand(0.15, 0.3)).add(new T3.Vector3(jitter(0.05), jitter(0.05), jitter(0.05))), hzRand(0.006, 0.013), MOON_ROCK, hzRand(2, 4));
      }
      // the cars bounce and slew
      if ((jolt -= dt) <= 0) {
        jolt = hzRand(0.15, 0.35);
        const top = cur.vmax || 0.2;
        for (const o of hzCars()) { o.car.vx += jitter(H.knock * top * env); o.car.vy += jitter(H.knock * top * env); o.car.r += jitter(H.spin * env); }
      }
      if (Math.random() < dt * 3) rumble(hzRand(25, 40), 0.7, 0.05 * env);
      return h.t < h.life;
    };
    h.end = () => { for (const ck of h.cracks) { ck.rb.lay(); hzMark(ck.rb.m, H.mark, false); } h.cracks = []; };
  }

  // An asteroid: one big grey rock comes in out of the black, slowly at first, its shadow on the land growing darker
  // where it will land; then a white flash, a shock running out over the ground that throws the cars, a curtain of
  // dust thrown out all round in arcs, rocks flung far, everything near broken, and a new crater with pale rays round it.
  function hzAsteroid(h) {
    const H = HAZARD.asteroid, K = hzKit(), MK = hzMoonKit(), size = H.size * (0.85 + 0.15 * h.power), reach = size * H.crater / R;
    const c = hzLead(H.come);
    let best = null;
    for (let i = 0; i < 40; i++) {                 // by the road where you will be when it lands, as far off it as its crater needs
      const p = hzAround(c, 0.22), score = Math.min(hzRoadGap(p), reach * 1.15) * 10 - hzGap(p, c);
      if (!best || score > best.score) best = { p, score };
    }
    const p = best.p, b = hzAt(p, size * 0.3), a = new T3.Vector3(), sx = hzRand(-0.55, 0.55);
    const from = () => {                           // it comes in over the top of the picture, toward you (wherever the planet has turned)
      const far = hzRoot.localToWorld(hzV.copy(b)).distanceTo(camera.position) * 0.85;
      hzD.set(sx, 1.35, 0.5).unproject(camera).sub(camera.position).normalize();
      return hzRoot.worldToLocal(a.copy(camera.position).addScaledVector(hzD, far));
    };
    const rock = new T3.Mesh(K.rocks[(Math.random() * K.rocks.length) | 0], MK.rock);
    rock.scale.setScalar(size); rock.castShadow = true;
    rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const shade = hzSheet(p, reach * R * 2.6, MK.shadow, new T3.Color(1, 1, 1), 0);
    hzRoot.add(rock, shade);
    const gone = () => { hzRoot.remove(rock, shade); shade.geometry.dispose(); shade.material.dispose(); };
    h.step = (dt) => {
      if (!h.hit) {
        const k = Math.min(1, h.t / H.come), e = k * k * 0.55 + k * 0.45;
        rock.position.lerpVectors(from(), b, e);
        rock.rotation.x += dt * 0.5; rock.rotation.y += dt * 0.35;
        shade.material.opacity = 0.6 * smooth(0.15, 1, k);
        hz.shake = Math.max(hz.shake, 0.3 * smooth(0.6, 1, k));
        if (Math.random() < dt * 3 * k) rumble(hzRand(28, 40), 0.6, 0.04 * k);
        if (k >= 1) { h.hit = true; gone(); hzStrike(p, size, reach); }
        return true;
      }
      return h.t < h.life;
    };
    h.end = () => { if (!h.hit) gone(); };
  }
  function hzStrike(p, size, reach) {
    const H = HAZARD.asteroid, K = hzKit(), MK = hzMoonKit(), at = hzAt(p), up = new T3.Vector3(p[0], p[1], p[2]), t1 = hzPerp(p), t2 = cross(p, t1);
    for (let i = 0; i < 16; i++) {                 // the flash
      const v = new T3.Vector3(jitter(1), jitter(1), jitter(1)).normalize().multiplyScalar(hzRand(0.15, 0.5)).addScaledVector(up, hzRand(0.1, 0.4));
      hzPuff(K.flare, at, v.multiplyScalar(0.6), size * 0.5, size * hzRand(1.2, 2), i < 6 ? FIRE_HOT : GAS_GLOW, FIRE_END, hzRand(0.45, 0.9), 0, 2.5);
    }
    hz.white = Math.max(hz.white, 0.9); hz.glow = Math.max(hz.glow, 0.7); hz.kick = Math.max(hz.kick, 1.5);
    for (const [r, hex] of [[reach * R * 1.3, '#ffffff'], [reach * R * 2.2, '#ffe2bd']]) {   // the shock, running out over the ground
      const ring = new T3.Mesh(K.ring, new T3.MeshBasicMaterial({ color: col(hex), transparent: true, opacity: 0.9, depthWrite: false, blending: T3.AdditiveBlending }));
      surfaceQuat(p, 0, ring.quaternion); ring.position.copy(hzAt(p, 0.008));
      hzRoot.add(ring);
      hz.rings.push({ m: ring, t: 0, r });
    }
    for (let i = 0; i < 120; i++) {               // the curtain of dust thrown out all round, in arcs
      const a = Math.random() * TAU, dir = add(scale(t1, Math.cos(a)), scale(t2, Math.sin(a))), q = norm(add(p, scale(dir, reach * hzRand(0.2, 0.7))));
      const s = hzRand(0.2, 0.45), v = new T3.Vector3(dir[0], dir[1], dir[2]).multiplyScalar(s).addScaledVector(up, s * hzRand(0.7, 1.3)), life = hzRand(1.4, 2.4);
      hzPuff(K.smoke, hzAt(q, 0.01), v, 0.01, hzRand(0.02, 0.04), MOON_DUST, MOON_DUST_DARK, life, -2 * v.dot(up) / life, 0);
    }
    for (let i = 0; i < H.bits; i++) {             // rocks flung far
      const a = Math.random() * TAU, dir = add(scale(t1, Math.cos(a)), scale(t2, Math.sin(a)));
      const v = new T3.Vector3(dir[0], dir[1], dir[2]).multiplyScalar(hzRand(0.3, 1)).addScaledVector(up, hzRand(0.4, 0.9));
      hzBit(at.clone().addScaledVector(up, size * 0.4), v, size * hzRand(0.06, 0.15), i % 4 ? MOON_ROCK : MOON_DUST_DARK, hzRand(5, 8));
    }
    for (const o of hzCars()) hzKnock(o, p, reach * H.reach, H.knock, H.spin);
    hzWreck(p, reach * 1.35, 'blast');
    hzDent(p, reach, size * H.deep);
    hzMark(hzSheet(p, reach * R * H.rays * 2, MK.rays, new T3.Color(1, 1, 1), 0.95), H.mark, false);
    rumble(32, 2.2, 0.16); rumble(55, 1.2, 0.1);
  }

  // A solar storm: the sun swells and burns white, and its particles stream past the planet in glowing streaks, its
  // rim glowing with them; sparks jump on everything built, the lights flicker, and the cars' electrics glitch (a jolt of
  // the wheel, a stutter, sparks), their grip a little less while it lasts.
  function hzFlare(h) {
    const H = HAZARD.flare, K = hzKit(), n = H.streaks;
    const shape = new T3.BoxGeometry(1, 1, 1), m = new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: T3.AdditiveBlending });
    const mesh = new T3.InstancedMesh(shape, m, n), tints = ['#ffe08a', '#7fd8ff', '#ffffff', '#9fe7ff', '#ffb26a'].map(col);
    mesh.frustumCulled = false;
    const flow = Array.from({ length: n }, (_, i) => { mesh.setColorAt(i, tints[i % tints.length]); return { a: Math.random() * TAU, r: R * hzRand(1.04, 2.6), s: hzRand(-5, 5), len: hzRand(0.3, 1.1), w: hzRand(0.005, 0.012), v: H.speed * hzRand(0.7, 1.3) }; });
    scene.add(mesh);
    const lit = [mat.scenery, mat.built, mat.bridge].filter((mm) => mm && mm.userData.glow), built0 = cur.decor.filter((d) => BUILT[d.type]);
    const sd = new T3.Vector3(), e1 = new T3.Vector3(), e2 = new T3.Vector3(), sq = new T3.Quaternion(), zAx = new T3.Vector3(0, 0, 1), sp = new T3.Vector3();
    let sparkT = 0, glitchT = H.glitch, flick = 0;
    h.step = (dt) => {
      const env = smooth(0, H.grow, h.t) * (1 - smooth(h.life - 3, h.life, h.t)), boil = 0.85 + 0.15 * Math.sin(h.t * 7) * Math.sin(h.t * 3.1);
      hz.sunGrow = Math.max(hz.sunGrow, 1 + (H.sun - 1) * env * boil);
      hz.light = Math.max(hz.light, 1 + (H.light - 1) * env * boil);
      hz.storm = Math.max(hz.storm, env);
      hz.grip = Math.min(hz.grip, 1 - (1 - H.grip) * env);
      // its particles, streaming past from the sun
      sd.copy(sunDir.value).normalize();
      e1.set(0, 1, 0); if (Math.abs(sd.y) > 0.9) e1.set(1, 0, 0);
      e1.cross(sd).normalize(); e2.crossVectors(sd, e1);
      sq.setFromUnitVectors(zAx, sp.copy(sd).negate());
      m.opacity = 0.85 * env;
      for (let i = 0; i < n; i++) {
        const x = flow[i];
        x.s -= x.v * dt * (0.4 + 0.6 * env);
        if (x.s < -5) { x.s += 10; x.a = Math.random() * TAU; x.r = R * hzRand(1.04, 2.6); }
        sp.copy(sd).multiplyScalar(x.s).addScaledVector(e1, Math.cos(x.a) * x.r).addScaledVector(e2, Math.sin(x.a) * x.r);
        mesh.setMatrixAt(i, hzM.compose(sp, sq, hzS.set(x.w, x.w, x.len)));
      }
      mesh.instanceMatrix.needsUpdate = true;
      // sparks jump on what is built, on the face you see
      sparkT -= dt * env * h.power;
      const front = hzFront();
      for (let tries = 0; sparkT < 0 && tries < 6; tries++) {
        sparkT += H.sparks * hzRand(0.5, 1.5);
        const d = built0[(Math.random() * built0.length) | 0];
        if (!d || dot(d.p, front) < 0.35) continue;
        const q = hzAround(d.p, (d.rad || 0.01) * 0.7), at = hzAt(q, hzRand(0.01, 0.05) * sizeOf(d));
        for (let j = 0; j < 8; j++) emit([at.x, at.y, at.z], [jitter(0.25), jitter(0.25), jitter(0.25)], SPARK_BLUE, 0.006, hzRand(0.2, 0.45), 0.2, 1.5, 1);
        hzPuff(K.flare, at, hzV.set(0, 0, 0), 0.01, 0.035, GAS_GLOW, GAS_END, 0.25, 0, 2);
      }
      // the lights flicker
      if ((flick -= dt) <= 0) {
        flick = hzRand(0.05, 0.16);
        const k = Math.random() < 0.5 * env ? hzRand(0, 0.25) : 1;
        for (const mm of lit) mm.userData.glow.value.copy(mm.userData.glowBase).multiplyScalar(k);
      }
      // the cars' electrics glitch
      if ((glitchT -= dt) <= 0) {
        glitchT = H.glitch * hzRand(0.5, 1.5) / h.power;
        for (const o of hzCars()) {
          o.car.r += jitter(H.spin) * env;
          o.car.vx *= 1 - H.push * env;
          const q = hzAt(o.p, 0.012);
          for (let j = 0; j < 6; j++) emit([q.x, q.y, q.z], [jitter(0.2), jitter(0.2), jitter(0.2)], SPARK_BLUE, 0.005, 0.3, 0.2, 1.5, env);
        }
        rumble(hzRand(220, 380), 0.06, 0.015 * env);
      }
      if (Math.random() < dt * 1.2 * env) rumble(hzRand(140, 200), 0.3, 0.012);
      return h.t < h.life;
    };
    h.end = () => { scene.remove(mesh); shape.dispose(); m.dispose(); mesh.dispose(); for (const mm of lit) mm.userData.glow.value.copy(mm.userData.glowBase); };
  }

  // A lava tube caves in: along a line near you (off the road), the ground shakes and trickles dust over one place, then
  // drops away into a dark hole with a burst of dust up out of it and the rock round its edge tumbling in; then the next,
  // and the next. A car on an edge is pulled toward the hole. The hollows stay; their dark fades after a while.
  function hzCollapse(h) {
    const H = HAZARD.collapse, K = hzKit(), MK = hzMoonKit();
    const n = H.pits[0] + Math.floor(Math.random() * (H.pits[1] - H.pits[0] + 1)), clear = (q, r) => hzRoadGap(q) > HW + r * 1.25;
    let when = H.warn, side = hzSign();
    h.pits = [];
    for (let k = 0; k < n; k++) {                  // the tube runs beside the road ahead: each piece gives way just before you get there
      const size = hzRand(H.size[0], H.size[1]) * (0.85 + 0.15 * h.power), j = hzRoadAhead(when + H.ahead);
      let p = null;
      for (let i = 0; i < 6 && !p; i++) {
        const q = j < 0 ? hzAround(hzFocus(), 0.15) : norm(add(cur.P[j], scale(cur.B[j], side * (HW + size * hzRand(1.35, 1.8)))));
        if (clear(q, size)) p = q; else if (i === 2) side = -side;
      }
      if (p) h.pits.push({ p, at: when, size, stage: 0 });
      when += H.every * hzRand(0.75, 1.25) / Math.sqrt(h.power);
    }
    h.step = (dt) => {
      let busy = false;
      for (const pt of h.pits) {
        const { p } = pt;
        if (pt.stage === 0 && h.t > pt.at - H.warn) pt.stage = 1;
        if (pt.stage === 1) {                      // the ground trembles over it, dust trickling up
          hz.shake = Math.max(hz.shake, 0.3);
          if (Math.random() < dt * 14) hzDust(hzAround(p, pt.size * 0.8), 1, hzRand(0.08, 0.16), 0.012, 0.3);
          if (h.t >= pt.at) {
            pt.stage = 2; pt.open = h.t;
            const up = new T3.Vector3(p[0], p[1], p[2]), t1 = hzPerp(p), t2 = cross(p, t1);
            hzWreck(p, pt.size * 1.2, 'blast');
            hzDent(p, pt.size, H.deep * (0.85 + 0.15 * h.power));
            hzScar(p, pt.size * 0.9, 0.5);
            hzMark(hzSheet(p, pt.size * R * 2.3, MK.hole, new T3.Color(1, 1, 1), 1), H.mark, false);
            const at = hzAt(p, 0.01);
            for (let i = 0; i < 30; i++) {           // a column of dust blown up out of it
              const s = hzRand(0.2, 0.55), life = hzRand(1.4, 2.4), v = new T3.Vector3(jitter(0.1), jitter(0.1), jitter(0.1)).addScaledVector(up, s);
              hzPuff(K.smoke, at, v, 0.01, hzRand(0.018, 0.035), MOON_DUST, MOON_DUST_DARK, life, -2 * v.dot(up) / life, 0);
            }
            for (let i = 0; i < 10; i++) {           // the rock round its edge, tumbling in
              const a = i / 10 * TAU, dir = add(scale(t1, Math.cos(a)), scale(t2, Math.sin(a))), q = norm(add(p, scale(dir, pt.size * 0.9)));
              hzBit(hzAt(q, 0.012), new T3.Vector3(-dir[0], -dir[1], -dir[2]).multiplyScalar(hzRand(0.05, 0.15)).addScaledVector(up, 0.08), hzRand(0.007, 0.016), MOON_ROCK, hzRand(3, 5));
              hzDust(q, 1, 0.15, 0.018, 0.5);
            }
            hz.kick = Math.max(hz.kick, 0.75);
            rumble(hzRand(28, 38), 1, 0.1);
            for (const o of hzCars()) hzKnock(o, p, pt.size * H.reach, H.pull, 2, true);
          }
        }
        if (pt.stage === 2 && h.t < pt.open + 1.5) for (const o of hzCars()) hzKnock(o, p, pt.size * H.reach, H.pull * dt * 2, 0, true);   // the edge gives way under a car
        if (pt.stage < 2) busy = true;
      }
      return h.t < h.life || busy;
    };
  }

  // Gas vents: the ground splits open in a few places near you, by the road, and each blows a jet of gas and grey dust
  // high up, in bursts; the dust falls straight back in a clean fountain and leaves a pale ring round the vent, the gas
  // glows where it comes out. A car beside one blowing is thrown about.
  function hzVents(h) {
    const H = HAZARD.vents, K = hzKit(), MK = hzMoonKit();
    const n = H.n[0] + Math.floor(Math.random() * (H.n[1] - H.n[0] + 1)), want = HW + 0.025;
    h.vents = [];
    for (let k = 0; k < n; k++) {                  // by the road ahead, one after another: each first blows a little before you get there
      const when = 0.6 + k * H.every, c = hzLead(when + H.ahead);
      let best = null;
      for (let i = 0; i < 20; i++) {
        const p = hzAround(c, H.spread), road = hzRoadGap(p);
        if (road < HW + 0.012 || h.vents.some((v) => hzGap(v.p, p) < 0.05)) continue;
        const score = -Math.abs(road - want) * 10 - hzGap(p, c);
        if (!best || score > best.score) best = { p, score };
      }
      if (best) h.vents.push({ p: best.p, next: when + jitter(0.3), on: 0, jet: 0, marked: false,
        lean: scale(hzTangent(best.p), hzRand(0, 0.18)), u: hzRand(H.up[0], H.up[1]) * (0.85 + 0.15 * h.power) });
    }
    h.step = (dt) => {
      const going = h.t < h.life - 2;
      for (const v of h.vents) {
        if (v.on > 0) {
          v.on -= dt;
          const at = hzAt(v.p, 0.004), up = new T3.Vector3(v.p[0], v.p[1], v.p[2]);
          for (v.jet += dt * 70; v.jet > 1; v.jet -= 1) {
            const s = v.u * hzRand(0.75, 1.05), life = 2 * s / H.grav * hzRand(0.95, 1.05);
            const vel = up.clone().add(new T3.Vector3(v.lean[0] + jitter(0.07), v.lean[1] + jitter(0.07), v.lean[2] + jitter(0.07))).multiplyScalar(s);
            hzPuff(K.smoke, at, vel, 0.007, hzRand(0.014, 0.026), MOON_DUST, MOON_DUST_DARK, life, -H.grav, 0);
          }
          if (Math.random() < dt * 20) hzPuff(K.flare, at, up.clone().multiplyScalar(v.u * 0.4), 0.014, 0.032, GAS_GLOW, GAS_END, hzRand(0.3, 0.6), 0, 1);
          for (const o of hzCars()) hzKnock(o, v.p, H.reach, H.knock * dt * 3, H.spin * dt * 3);
          if (Math.random() < dt * 4) rumble(hzRand(150, 260), 0.25, 0.02);
        } else if (going && (v.next -= dt) <= 0) {
          v.on = hzRand(H.burst[0], H.burst[1]); v.next = hzRand(H.rest[0], H.rest[1]);
          if (!v.marked) {                         // it splits open: a dark mouth, a pale ring of the dust it throws
            v.marked = true;
            hzWreck(v.p, 0.02, 'blast');
            const stay = h.life - h.t + 40;
            hzMark(hzSheet(v.p, 0.16, MK.ring, col('#ece8e0'), 0.85), stay, false);
            hzMark(hzSheet(v.p, 0.035, MK.hole, new T3.Color(1, 1, 1), 1), stay, false);
          }
          hz.kick = Math.max(hz.kick, 0.35);
          hzDust(v.p, 10, 0.3, 0.02, 0.8, 0.5);
          rumble(hzRand(40, 60), 0.4, 0.05);
        }
      }
      return h.t < h.life || h.vents.some((v) => v.on > 0);
    };
  }

  // A cargo ship crash-lands: it comes in low and lame, wobbling, an engine coughing fire; hits, and skids a long way,
  // slowing, gouging a trench, breaking what is in its way, throwing dust, sparks and pieces of itself; and where it
  // stops it blows up. The wreck lies burnt and smoking a while, then is taken away; the trench fades after.
  function hzCrash(h) {
    const H = HAZARD.crash, K = hzKit();
    let best = null;
    for (let i = 0; i < 12 && !(best && best.near >= HW + H.wide * 1.25); i++) {   // its skid: beside the road where you will be when it comes down, on with
      const { A, D } = hzBeside(H.come + 0.6, H.wide * 1.6, 0.12);                  // the road (and just in front of you), as clear of it as it can be
      let near = 9;
      for (let k = 0; k <= 8; k++) near = Math.min(near, hzRoadGap(hzAlong(A, D, H.skid * k / 8)));
      if (!best || near > best.near) best = { A, D, near };
    }
    const { A, D } = best, pathAt = (s) => hzAlong(A, D, s), dirAt = (s) => norm(add(scale(A, -Math.sin(s)), scale(D, Math.cos(s))));
    const shipMat = std('#ffffff', { vertexColors: true, roughness: 0.6 }), ship = new T3.Mesh(geo.cargoShip, shipMat);
    ship.castShadow = true;
    hzRoot.add(ship);
    const from = hzAlong(A, D, -0.7), a = new T3.Vector3(from[0], from[1], from[2]).multiplyScalar(R + H.high), b = hzAt(A, 0.02);
    const steps = Math.max(8, Math.round(H.skid / 0.008)), pts = [], widths = [];
    for (let k = 0; k <= steps; k++) { pts.push(pathAt(H.skid * k / steps)); widths.push(H.wide * (0.45 + 0.55 * Math.min(1, k / 4)) * hzRand(0.85, 1.15)); }
    const trench = hzRibbon(pts, widths, MOON_TORN, 0.9);
    trench.open = 1;
    const slew = hzSign() * hzRand(0.2, 0.5), tail = new T3.Vector3(), back = new T3.Vector3();
    let relay = 0, torn = 0, smokeT = 0, broke = false;
    h.step = (dt) => {
      const t = h.t;
      if (t < H.come) {                            // coming in, low and lame
        const k = t / H.come, e = k * (0.6 + 0.4 * k);
        ship.position.lerpVectors(a, b, e);
        const up = ship.position.clone().normalize(), dir = b.clone().sub(a).normalize();
        basisQuat([up.x, up.y, up.z], [dir.x, dir.y, dir.z], ship.quaternion);
        ship.rotateX(0.18); ship.rotateZ(Math.sin(t * 4.5) * 0.25 * (0.4 + 0.6 * k) + Math.sin(t * 1.3) * 0.1);
        tail.set(0, 0.04, -0.13).applyQuaternion(ship.quaternion).add(ship.position);
        back.set(0, 0, -1).applyQuaternion(ship.quaternion);
        if (Math.sin(t * 13) + Math.sin(t * 5.3) > 0.3) hzPuff(K.flare, tail, back.clone().multiplyScalar(0.25).add(new T3.Vector3(jitter(0.04), jitter(0.04), jitter(0.04))), 0.02, 0.05, FIRE_HOT, FIRE_MID, 0.25, 0, 2);   // the engine coughing
        if (Math.random() < 0.4) hzPuff(K.smoke, tail, new T3.Vector3(jitter(0.03), jitter(0.03), jitter(0.03)), 0.01, 0.035, SMOKE_LIGHT, SMOKE_HZ, 1, 0, 1);   // gas leaking from it
        hz.shake = Math.max(hz.shake, 0.25 * smooth(0.75, 1, k));
        if (Math.random() < dt * 4 * k) rumble(hzRand(45, 70), 0.3, 0.03 * k);
        return true;
      }
      if (t < H.come + H.slide) {                  // down: skidding, slowing, tearing the ground
        if (!h.down) { h.down = true; hz.kick = Math.max(hz.kick, 1.1); rumble(36, 1, 0.12); hzDust(A, 16, 0.35, 0.018, 0.9); }
        const k = (t - H.come) / H.slide, s = H.skid * (1 - (1 - k) * (1 - k)), q = pathAt(s), f = dirAt(s), speed = 1 - k;
        ship.position.copy(hzAt(q, 0.006));
        basisQuat(q, f, ship.quaternion);
        ship.rotateY(slew * k); ship.rotateZ(0.22 + Math.sin(t * 7) * 0.05 * speed);
        trench.upto = s / H.skid;
        if ((relay -= dt) <= 0) { relay = 0.1; trench.lay(); }
        for (; torn <= trench.upto * steps; torn++) {
          const pq = pts[torn];
          if (torn % 2 === 0 && hzRoadGap(pq) > HW + H.wide) hzDent(pq, H.wide * 1.7, H.deep);
          hzWreck(pq, H.wide * 1.6, 'roll', null, scale(f, 0.5));
        }
        const side = cross(q, f);
        for (const j of [-1, 1]) if (Math.random() < 0.8) hzDust(norm(add(q, scale(side, j * H.wide * 1.2))), 1, 0.35 * speed + 0.06, 0.016, 0.45);
        const under = hzAt(q, 0.006);
        if (Math.random() < 0.8 * speed) for (let j = 0; j < 3; j++) emit([under.x, under.y, under.z], [-f[0] * 0.3 + jitter(0.12), -f[1] * 0.3 + jitter(0.12), -f[2] * 0.3 + jitter(0.12)], SPARK_HOT, 0.006, hzRand(0.25, 0.5), 0.2, 1.4, 1);
        if (Math.random() < dt * 8 * speed) hzBit(under.clone().addScaledVector(new T3.Vector3(q[0], q[1], q[2]), 0.02), new T3.Vector3(-f[0], -f[1], -f[2]).multiplyScalar(hzRand(0.1, 0.3)).addScaledVector(new T3.Vector3(q[0], q[1], q[2]), hzRand(0.15, 0.35)), hzRand(0.006, 0.014), SHIP_BITS[(Math.random() * SHIP_BITS.length) | 0], hzRand(4, 6));
        if (!broke && k > 0.45) {                  // a wing tears off
          broke = true;
          for (let j = 0; j < 10; j++) hzBit(under.clone().addScaledVector(new T3.Vector3(side[0], side[1], side[2]), 0.05), new T3.Vector3(side[0], side[1], side[2]).multiplyScalar(hzRand(0.15, 0.4)).addScaledVector(new T3.Vector3(q[0], q[1], q[2]), hzRand(0.2, 0.45)), hzRand(0.01, 0.022), SHIP_BITS[j % SHIP_BITS.length], hzRand(5, 7));
          rumble(70, 0.4, 0.06);
        }
        for (const o of hzCars()) hzKnock(o, q, H.reach, H.knock * dt * 4, H.spin * dt * 2);
        hz.shake = Math.max(hz.shake, 0.45 * speed);
        if (Math.random() < dt * 6) rumble(hzRand(30, 45), 0.4, 0.05 * speed);
        return true;
      }
      if (!h.boom) {                               // it blows up where it stops
        h.boom = true; trench.upto = 1; trench.lay();
        const q = pathAt(H.skid), at = hzAt(q, 0.03), up = new T3.Vector3(q[0], q[1], q[2]);
        for (let i = 0; i < 18; i++) {
          const v = new T3.Vector3(jitter(1), jitter(1), jitter(1)).normalize().multiplyScalar(hzRand(0.08, 0.3)).addScaledVector(up, hzRand(0.05, 0.25));
          hzPuff(K.flare, at, v, 0.06, hzRand(0.14, 0.24), i < 5 ? FIRE_HOT : FIRE_BALL, FIRE_END, hzRand(0.6, 1.2), 0.02, 2.2);
        }
        for (let i = 0; i < 26; i++) {
          const v = new T3.Vector3(jitter(0.6), jitter(0.6), jitter(0.6)).addScaledVector(up, hzRand(0.3, 0.7));
          hzBit(at, v, hzRand(0.008, 0.022), SHIP_BITS[i % SHIP_BITS.length], hzRand(5, 8));
        }
        const ring = new T3.Mesh(K.ring, new T3.MeshBasicMaterial({ color: col('#ffb36a'), transparent: true, opacity: 0.9, depthWrite: false, blending: T3.AdditiveBlending }));
        surfaceQuat(q, 0, ring.quaternion); ring.position.copy(hzAt(q, 0.008));
        hzRoot.add(ring);
        hz.rings.push({ m: ring, t: 0, r: 0.5 });
        hz.glow = Math.max(hz.glow, 1.3); hz.kick = Math.max(hz.kick, 1.3);
        hzWreck(q, H.reach * 1.2, 'blast');
        hzScar(q, H.reach, 0.8);
        for (const o of hzCars()) hzKnock(o, q, H.reach * 2, H.knock, H.spin);
        rumble(30, 1.8, 0.16); rumble(60, 0.8, 0.08);
        shipMat.color.set('#4b4845');              // burnt, and crumpled down onto the ground
        ship.scale.set(1.05, 0.65, 0.9);
        ship.position.copy(hzAt(q, 0.002));
      }
      const left = h.life - t;                     // the wreck lies smoking, then is taken away
      if ((smokeT -= dt) <= 0) {
        smokeT = 0.15;
        const up = ship.position.clone().normalize();
        hzPuff(K.smoke, ship.position, up.clone().multiplyScalar(0.06).add(new T3.Vector3(jitter(0.02), jitter(0.02), jitter(0.02))), 0.02, 0.06, SMOKE_HZ, SOOT, 2.5, 0.01, 0.6);
        if (Math.random() < 0.5) hzPuff(K.flare, ship.position, up.clone().multiplyScalar(0.04), 0.012, 0.03, FIRE_HOT, FIRE_MID, 0.5, 0, 1);
      }
      if (left < 2) ship.scale.set(1.05, 0.65, 0.9).multiplyScalar(Math.max(0.001, left / 2));
      return t < h.life;
    };
    h.end = () => { hzRoot.remove(ship); shipMat.dispose(); hzMark(trench.m, H.mark, false); };
  }

  const HZ_MAKE = { meteors: hzMeteors, tornado: hzTornado, volcano: hzVolcano, fire: hzFire, tire: hzTire, quake: hzQuake, asteroid: hzAsteroid, flare: hzFlare, collapse: hzCollapse, vents: hzVents, crash: hzCrash };
  function hzStart(kind, power = 1) {
    if (!HZ_MAKE[kind] || !cur || !ground) return false;
    if (space && kind !== 'tire' && !HZ_TIMELINE.moon.includes(kind)) return false;   // on the Moon no fire, volcano or wind
    if (!space && kind !== 'meteors' && HZ_TIMELINE.moon.includes(kind)) return false;   // and on an earth none of the Moon's own
    if (kind === 'fire') hz.list = hz.list.filter((o) => { if (o.kind !== 'fire') return true; hzEnd(o); return false; });   // one fire at a time: a new one takes over
    while (hz.list.length >= HAZARD.most) hzEnd(hz.list.shift());
    const h = { kind, power: clamp(power, 0.5, 1.8), t: 0, life: HAZARD[kind].secs * (kind === 'tire' ? 1 : 0.75 + 0.25 * clamp(power, 0.5, 1.8)) };
    HZ_MAKE[kind](h);
    hz.list.push(h);
    return true;
  }
  function hzEnd(h) { if (h && h.end) h.end(); }
  function hzClear() {                           // every disaster ends (what they broke and the holes they left stay)
    hz.list.forEach(hzEnd); hz.list = [];
    hz.rings.forEach((g) => { hzRoot.remove(g.m); g.m.material.dispose(); }); hz.rings = [];
    if (HZM.ready) for (const pool of [HZM.smoke, HZM.haze, HZM.flare, HZM.bits]) { pool.list = []; pool.mesh.count = 0; }
    hz.shake = hz.kick = hz.glow = hz.white = 0; hz.dark = 1;
    globe.position.set(0, 0, 0);
  }
  function hzWipe() {                            // and everything they left behind, for a new planet
    hzClear();
    hz.marks.forEach((k) => { hzRoot.remove(k.m); if (!k.shared) k.m.geometry.dispose(); k.m.material.dispose(); }); hz.marks = [];
    dents.length = 0; hz.dirty = 0; hz.regrow = [];
    if (hzFlames) { hzRoot.remove(hzFlames.mesh); hzFlames.mesh.geometry.dispose(); hzFlames.mesh.material.dispose(); hzFlames = null; }
  }
  function hazardFrame(dt, calm) {
    hz.grip = 1; hz.shake = 0; hz.dark = wx.now.dim;   // the weather's own dimming, and any smoke's under it
    hz.light = 1; hz.sunGrow = 1; hz.storm = 0;
    for (const h of hz.list) {
      h.t += dt;
      try { if (!h.step(dt)) h.done = true; } catch (e) { h.done = true; if ('debug' in DEV) console.error(e); }   // one that goes wrong ends; the picture goes on
    }
    hz.list = hz.list.filter((h) => { if (h.done) { try { hzEnd(h); } catch (e) { if ('debug' in DEV) console.error(e); } } return !h.done; });
    if (HZM.ready) {
      const lit = clamp(hemi.intensity / hemiDay, 0.3, 1);
      puffsStep(HZM.smoke, dt, lit); puffsStep(HZM.haze, dt, lit); puffsStep(HZM.flare, dt); bitsStep(dt);
    }
    for (const k of hz.marks) {                    // the marks cool and fade
      k.t += dt;
      const f = k.t / k.life;
      if (k.hot) k.m.material.color.setScalar(1 - 0.45 * smooth(0, 0.3, f));
      if (k.glow) k.m.material.color.copy(k.glow).lerp(k.base, smooth(0, 0.35, f));
      k.m.material.opacity = k.o * (1 - smooth(k.glow ? 0.6 : 0.7, 1, f));
      if (f >= 1) { hzRoot.remove(k.m); if (!k.shared) k.m.geometry.dispose(); k.m.material.dispose(); k.done = true; }
    }
    if (hz.marks.some((k) => k.done)) hz.marks = hz.marks.filter((k) => !k.done);
    for (const g of hz.rings) {                    // the blasts' rings run out over the ground
      g.t += dt;
      const k = Math.min(1, g.t / 0.7);
      g.m.scale.setScalar(Math.max(1e-3, g.r * (1 - (1 - k) ** 3)));
      g.m.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { hzRoot.remove(g.m); g.m.material.dispose(); g.done = true; }
    }
    if (hz.rings.some((g) => g.done)) hz.rings = hz.rings.filter((g) => !g.done);
    hzRegrow(dt);
    if (built && hz.hi > 0) {                      // the buildings broken this frame, sent in one go
      const pos = built.geometry.attributes.position;
      pos.updateRange.offset = hz.lo * 3; pos.updateRange.count = (hz.hi - hz.lo) * 3; pos.needsUpdate = true;
    }
    hz.lo = Infinity; hz.hi = -1;
    if (ground && ground.landG.attributes.aScar) groundSend(performance.now() / 1000);
    // the planet shakes (not for reduced motion), the light dims under smoke, and fires and blasts glow on everything
    hz.kick *= Math.exp(-dt * 5);
    const shake = calm ? 0 : HAZARD.shake * Math.min(1.6, hz.shake + hz.kick);
    if (shake > 1e-4) globe.position.set(jitter(shake), jitter(shake), jitter(shake * 0.5));
    else if (globe.position.x || globe.position.y || globe.position.z) globe.position.set(0, 0, 0);
    hz.darkNow += (hz.dark - hz.darkNow) * (1 - Math.exp(-dt * 1.5));
    const ease = 1 - Math.exp(-dt * 3);
    hz.lightNow += (hz.light - hz.lightNow) * ease; hz.sunNow += (hz.sunGrow - hz.sunNow) * ease; hz.stormNow += (hz.storm - hz.stormNow) * ease;
    sun.intensity = sunBase * hz.darkNow * hz.lightNow;
    if (hz.sunNow > 1.001) sunDisc.scale.multiplyScalar(hz.sunNow);                 // a solar storm: the sun swells, the planet's rim glows
    if (hz.stormNow > 0.001) { halo.material.color.lerp(STORM_HALO, 0.75 * hz.stormNow); sun.color.lerp(STORM_SUN, 0.55 * hz.stormNow); }   // its light hard and blue-white
    whiteLight.intensity = calm ? 0 : hz.white;
    hz.white *= Math.exp(-dt * 3);
    hemi.intensity *= hz.darkNow;
    hz.glowNow += (hz.glow - hz.glowNow) * (1 - Math.exp(-dt * 6));
    hz.glow *= Math.exp(-dt * 2.5);
    fireLight.intensity = calm ? 0 : hz.glowNow * 1.2;
  }

  /* ---------- the weather, the hour and the place, set from the idea box ----------
     The weather (WEATHER) eases from one kind to the next: the shadows of clouds drifting over the land, the light dimming,
     rain and snow (drops the graphics card lets fall over the face in view, or round you in a race), snow settling on
     the land (weatherU), a shell of fog over the land that thickens the further you look through it, and in a storm,
     lightning with its flash and thunder. The hour is reached with the sun hurrying round to it; the place (forest,
     Japan, the open sea) with the change the first screen makes anyway, and kept until you ask for another. */
  const wx = { kind: 'clear', power: 1, want: Object.assign({}, WEATHER.kinds.clear), now: Object.assign({}, WEATHER.kinds.clear), time: 0, flash: 0, boltT: 2, bolts: [], thunder: [], clock: null, hold: null, picked: false, held: false, heldPlace: null, raceArea: null, placeWant: null, quiet: false };
  const wxC = new T3.Vector3(0, 1, 0), wxE1 = new T3.Vector3(1, 0, 0), wxE2 = new T3.Vector3(0, 0, 1), wxF = new T3.Vector3(), wxV = new T3.Vector3(), wxQ = new T3.Quaternion();
  const flashLight = new T3.AmbientLight(0xdfe8ff, 0);               // a strike lights up everything for a moment
  scene.add(flashLight);
  function wxSet(kind, power = 1) {
    const k = WEATHER.kinds[kind];
    if (!k || (space && kind !== 'clear')) return false;   // the Moon has no air: no weather
    const p = clamp(power, 0.5, 1.6);
    wx.kind = kind; wx.power = p;
    wx.want = Object.assign({}, k, { rain: k.rain * p, snow: k.snow * p, fog: k.fog * (0.7 + 0.3 * p) });
    if (k.bolts) wx.boltT = 1.2;
    return true;
  }
  // Rain and snow: each drop a little quad the vertex shader places, in the planet's own frame (the drops are hung on
  // the globe, so they turn with it): `all` over the whole planet, each falling to the ground under it; `near`, in a box
  // round your car that goes with you, each drop fixed where it falls until the box leaves it behind. A streak is drawn
  // between where the drop is and a little up its path, at least a few pixels wide on the screen, so a thin one never
  // shimmers away; a flake is a soft round spot.
  function wxDropsGeo(n, near) {
    const g = new T3.BufferGeometry(), drop = new Float32Array(n * 16), seed = new Float32Array(n * 8), corner = new Float32Array(n * 8), idx = new Uint16Array(n * 6);
    for (let i = 0; i < n; i++) {
      let a, b, c;
      if (near) { a = Math.random(); b = Math.random(); c = Math.random(); } else {   // near: anywhere in the box; all: anywhere round the planet
        const z = Math.random() * 2 - 1, ph = Math.random() * TAU, rr = Math.sqrt(1 - z * z);
        a = rr * Math.cos(ph); b = z; c = rr * Math.sin(ph);
      }
      const ph = Math.random(), amt = Math.random();
      for (let k = 0; k < 4; k++) { drop.set([a, b, c, ph], (i * 4 + k) * 4); seed.set([amt, R + SEA], (i * 4 + k) * 2); corner.set([k & 1 ? 1 : -1, k >> 1], (i * 4 + k) * 2); }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    }
    g.setAttribute('position', new T3.BufferAttribute(new Float32Array(n * 12), 3));   // placed by the shader
    g.setAttribute('aDrop', new T3.BufferAttribute(drop, 4));
    g.setAttribute('aSeed', new T3.BufferAttribute(seed, 2));   // which of them show (by how many are asked for), and the ground under each
    g.setAttribute('aCorner', new T3.BufferAttribute(corner, 2));
    g.setIndex(new T3.BufferAttribute(idx, 1));
    return g;
  }
  const wxRes = new T3.Vector2(), wxBoxC = new T3.Vector3(), WX_AXIS = new T3.Vector3(0.3, 1, 0.2).normalize();   // the wind blows round this axis of the planet
  function wxDropsMat(snow, near, hex) {
    return new T3.ShaderMaterial({
      defines: Object.assign(snow ? { SNOW: 1 } : {}, near ? { NEAR: 1 } : {}),
      uniforms: { uTime: { value: 0 }, uTop: { value: 0.2 }, uFall: { value: 1 }, uLen: { value: 0.05 }, uWide: { value: 0.003 }, uPx: { value: 1 }, uSway: { value: 0 }, uWind: { value: 0 }, uAmt: { value: 0 },
        uColor: { value: col(hex) }, uAlpha: { value: 0.6 }, uRes: { value: wxRes }, uAxis: { value: WX_AXIS }, uBoxC: { value: wxBoxC }, uBox: { value: 1 }, uLift: { value: R }, uBottom: { value: R } },
      transparent: true, depthWrite: false, side: T3.DoubleSide,   // a streak's corners may come round either way
      vertexShader: [
        'attribute vec4 aDrop; attribute vec2 aSeed; attribute vec2 aCorner;',
        'uniform float uTime; uniform float uTop; uniform float uFall; uniform float uLen; uniform float uWide; uniform float uPx; uniform float uSway; uniform float uWind; uniform float uAmt;',
        'uniform vec2 uRes; uniform vec3 uAxis; uniform vec3 uBoxC; uniform float uBox; uniform float uLift; uniform float uBottom;',
        'varying vec2 vUv; varying float vFade;',
        'void main() {',
        '  vUv = aCorner; vFade = 0.0;',
        '  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);',                       // not drawn, unless placed below
        '  if (aSeed.x > uAmt) return;',
        '#ifdef NEAR',
        '  vec3 q = uBoxC + (fract(aDrop.xyz - uBoxC / uBox) - 0.5) * uBox, dir = normalize(q), off = q - uBoxC;',   // fixed to the planet; the box round you picks it
        '  off -= dir * dot(off, dir);',
        '  float edge = 1.0 - smoothstep(0.3, 0.48, length(off) / uBox), lo = uBottom, hi = uLift + uTop;',
        '#else',
        '  vec3 dir = aDrop.xyz;',
        '  float edge = 1.0, lo = aSeed.y, hi = aSeed.y + uTop;',
        '#endif',
        '  float k = fract(aDrop.w - uTime * uFall / (hi - lo)), h = (hi - lo) * k;',   // k: 1 up top, 0 on the ground
        '  vec3 wind = cross(uAxis, dir) * uWind, base = dir * (lo + h) + wind * h;',
        '#ifdef SNOW',
        '  vec3 e1 = normalize(cross(dir, abs(dir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), e2 = cross(dir, e1);',
        '  base += (e1 * sin(uTime * 1.3 + aSeed.x * 40.0) + e2 * cos(uTime * 1.1 + aDrop.w * 30.0)) * uSway;',
        '#endif',
        '  vec4 c0 = projectionMatrix * modelViewMatrix * vec4(base, 1.0);',
        '  if (c0.w < 0.03) return;',
        '  float scl = projectionMatrix[1][1] * uRes.y * 0.5 / c0.w;',      // screen pixels to a unit, there
        '  vec2 toPx = 2.0 / uRes;',
        '#ifdef SNOW',
        '  float s = clamp(uWide * scl, uPx, uPx * 3.0) * 0.5;',
        '  gl_Position = c0;',
        '  gl_Position.xy += vec2(aCorner.x, aCorner.y * 2.0 - 1.0) * s * toPx * c0.w;',
        '#else',
        '  vec3 axis = normalize(dir + wind);',
        '  vec4 c1 = projectionMatrix * modelViewMatrix * vec4(base + axis * uLen, 1.0);',
        '  if (c1.w < 0.03) return;',
        '  vec2 d = (c1.xy / c1.w - c0.xy / c0.w) / toPx;',
        '  float L = length(d), w = clamp(uWide * scl, uPx, uPx * 5.0) * 0.5;',
        '  vec2 dn = L > 0.01 ? d / L : vec2(0.0, 1.0), nrm = vec2(-dn.y, dn.x);',
        '  vec4 c = aCorner.y > 0.5 ? c1 : c0;',
        '  gl_Position = c;',
        '  gl_Position.xy += (nrm * aCorner.x + dn * (aCorner.y * 2.0 - 1.0)) * w * toPx * c.w;',
        '#endif',
        '  vFade = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.75, 1.0, k)) * edge * smoothstep(0.03, 0.15, c0.w);',   // in from above, out on the ground, soft at the box's edge and right by the lens
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor; uniform float uAlpha;',
        'varying vec2 vUv; varying float vFade;',
        'void main() {',
        '#ifdef SNOW',
        '  float a = 1.0 - smoothstep(0.3, 1.0, length(vec2(vUv.x, vUv.y * 2.0 - 1.0)));',
        '#else',
        '  float a = (1.0 - vUv.x * vUv.x) * mix(1.0, 0.3, vUv.y);',   // a streak, brightest at its foot
        '#endif',
        '  a *= uAlpha * vFade;',
        '  if (a < 0.004) discard;',
        '  gl_FragColor = vec4(uColor, a);',
        '}'
      ].join('\n')
    });
  }
  const WX_RAIN = '#a9bdd2';                    // blue-grey: a streak shows over the bright land as well as the sea
  let wxRain = null, wxSnow = null, wxRainNear = null, wxSnowNear = null, wxFog = null, wxGroundOf = null, wxGroundAt = 0, wxGroundAfter = false;
  function wxMakeDrops() {
    const all = wxDropsGeo(WEATHER.all.n, false), near = wxDropsGeo(WEATHER.near.n, true);
    wxRain = new T3.Mesh(all, wxDropsMat(false, false, WX_RAIN));
    wxSnow = new T3.Mesh(all, wxDropsMat(true, false, '#ffffff'));
    wxRainNear = new T3.Mesh(near, wxDropsMat(false, true, WX_RAIN));
    wxSnowNear = new T3.Mesh(near, wxDropsMat(true, true, '#ffffff'));
    for (const m of [wxRain, wxSnow, wxRainNear, wxSnowNear]) { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; globe.add(m); }
  }
  // the ground under each of the drops over the whole planet, where they end (again when the land has changed)
  function wxGround() {
    const a = wxRain.geometry.attributes.aDrop.array, s = wxRain.geometry.attributes.aSeed;
    for (let i = 0, n = WEATHER.all.n; i < n; i++) {
      const j = i * 16, gr = R + Math.max(groundAt([a[j], a[j + 1], a[j + 2]]), SEA) - 0.001;
      for (let k = 0; k < 4; k++) s.array[i * 8 + k * 2 + 1] = gr;
    }
    s.needsUpdate = true;
  }
  // fog: a shell over the land; how much it hides is how far the look goes through it, to the ground or out again
  function wxMakeFog() {
    const top = R + WEATHER.fogTop;
    wxFog = new T3.Mesh(new T3.SphereGeometry(top, 96, 64), new T3.ShaderMaterial({
      uniforms: { uColor: { value: new T3.Color() }, uAmt: { value: 0 }, uDense: { value: 4 }, uIn: { value: R + SEA }, uOut: { value: top } },
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: [
        'uniform vec3 uColor; uniform float uAmt; uniform float uDense; uniform float uIn; uniform float uOut;',
        'varying vec3 vW;',
        'void main() {',
        '  vec3 o = cameraPosition, d = normalize(vW - o);',
        '  float b = dot(o, d), c = dot(o, o), hOut = b * b - (c - uOut * uOut), hIn = b * b - (c - uIn * uIn);',
        '  float t0 = -b - sqrt(max(hOut, 0.0)), t1 = hIn > 0.0 ? -b - sqrt(hIn) : -b + sqrt(max(hOut, 0.0));',
        '  float a = (1.0 - exp(-uDense * max(t1 - t0, 0.0))) * uAmt;',
        '  gl_FragColor = vec4(uColor, a);',
        '}'
      ].join('\n')
    }));
    wxFog.renderOrder = 5; wxFog.visible = false; wxFog.frustumCulled = false;
    scene.add(wxFog);
  }
  // a lightning strike somewhere in view: a jagged channel from the clouds with a branch or two, its glow, a flash on
  // everything, and the thunder a moment after
  const boltCore = new T3.MeshBasicMaterial({ color: col('#f4f7ff'), transparent: true, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide });
  const boltGlow = new T3.MeshBasicMaterial({ color: col('#7f9cff'), transparent: true, opacity: 0.3, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide });
  function wxRibbon(lines, w) {
    const pos = [], sd = new T3.Vector3(), seg = new T3.Vector3(), vw = new T3.Vector3();
    for (const line of lines) for (let i = 0; i + 1 < line.pts.length; i++) {
      const a = line.pts[i], b = line.pts[i + 1], ww = w * line.w * (1 - 0.5 * i / line.pts.length);
      seg.subVectors(b, a); vw.subVectors(a, camera.position);
      sd.crossVectors(seg, vw).normalize().multiplyScalar(ww);
      pos.push(a.x - sd.x, a.y - sd.y, a.z - sd.z, a.x + sd.x, a.y + sd.y, a.z + sd.z, b.x + sd.x, b.y + sd.y, b.z + sd.z,
        a.x - sd.x, a.y - sd.y, a.z - sd.z, b.x + sd.x, b.y + sd.y, b.z + sd.z, b.x - sd.x, b.y - sd.y, b.z - sd.z);
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(new Float32Array(pos), 3));
    return g;
  }
  function wxBolt(down) {
    const P = (key) => WEATHER.all[key] + (WEATHER.near[key] - WEATHER.all[key]) * down;
    const reach = P('spread') * 0.6;
    const dir = wxC.clone().addScaledVector(wxE1, hzRand(-1, 1) * reach).addScaledVector(wxE2, hzRand(-0.6, 1) * reach).normalize();
    wxV.copy(dir).applyQuaternion(wxQ.copy(globe.quaternion).invert());
    if (wxV.dot(hzS.copy(camera.position).normalize().applyQuaternion(wxQ)) < 0.15) return;   // only on the side you see
    const ground = R + Math.max(groundAt([wxV.x, wxV.y, wxV.z]), SEA), top = R + P('strike'), n = 16, step = (top - ground) / n;
    const walk = (from, r0, count, lean, wig) => {
      const pts = [], o1 = from.clone();
      let a = 0, b = 0;
      for (let i = 0; i <= count; i++) {
        pts.push(dir.clone().multiplyScalar(r0 - step * i).add(o1).addScaledVector(wxE1, a).addScaledVector(wxE2, b));
        a += hzRand(-1, 1) * wig + lean[0]; b += hzRand(-1, 1) * wig + lean[1];
      }
      return pts;
    };
    const main = walk(new T3.Vector3(), top, n, [0, 0], step * 0.7);
    const end = main[n].clone(), want = dir.clone().multiplyScalar(ground);   // drawn over so it lands on the spot
    main.forEach((p, i) => p.addScaledVector(want.clone().sub(end), i / n));
    const lines = [{ pts: main, w: 1 }];
    for (let k = 0, kn = 1 + (Math.random() < 0.6 ? 1 : 0); k < kn; k++) {
      const at = 3 + ((Math.random() * 7) | 0), from = main[at].clone().sub(dir.clone().multiplyScalar(top - step * at));
      lines.push({ pts: walk(from, top - step * at, 4 + ((Math.random() * 4) | 0), [hzRand(-1, 1) * step * 0.6, hzRand(-1, 1) * step * 0.6], step * 0.5), w: 0.55 });
    }
    const w = (0.0035 + 0.0025 * down) * (0.8 + 0.4 * Math.random()), g = new T3.Group();
    g.add(new T3.Mesh(wxRibbon(lines, w), boltCore), new T3.Mesh(wxRibbon(lines, w * 7), boltGlow));
    g.children.forEach((m) => { m.frustumCulled = false; m.renderOrder = 7; });
    scene.add(g);
    wx.bolts.push({ g, t: 0 });
    wx.flash = 1;
    wx.thunder.push(0.25 + Math.random() * 1.1);
  }
  // the hour: the sun hurries round (forward) to it, where you look, and then keeps it there (wherever you look, as
  // the planet turns) till it is let go
  function wxHour(h) {                          // the clock goes on to this hour, and is held there
    const d = ((h - heav.hour) % 24 + 24) % 24;
    wx.hold = h; heav.stop = true;
    if (d < 0.1 || d > 23.9) return 'same';
    wx.clock = { from: heav.hour, by: d, t: 0, secs: reduceMotion.matches ? 0 : 1.2 + 2.4 * d / 24 };
    return 'now';
  }
  function wxHourFree() { wx.hold = null; heav.stop = !!wx.clock; return 'now'; }
  // the place: in a race, the country the AI grows next (a road you drew keeps its own till the race is over); on the
  // first screen, the sea comes in or goes back, or the country turns, as it does by itself (which it then no longer does)
  function wxPlace(kind) {
    if (!['forest', 'japan', 'ocean'].includes(kind) || !cur || space) return 'busy';
    if (mode === 'race' || !(bareShow || build || !cur.decor)) wx.heldPlace = kind;
    if (mode === 'race') {
      wx.held = true;
      if (cur.drawn) { wx.placeWant = kind; return 'later'; }
      if (wx.raceArea !== kind) { wx.raceArea = kind; tell(kind); }
      return 'now';
    }
    if (bareShow || build || !cur.decor) return 'busy';
    wx.held = true;
    if (morph) { wx.placeWant = kind; return 'soon'; }
    return wxGo(kind);
  }
  // the place let go: the country goes its own way again, starting back from the one asked for (the sea goes back, Japan
  // turns back to forest); on the first screen the round of changes picks up after its usual wait
  function wxPlaceFree() {
    const was = wx.heldPlace;
    wx.held = false; wx.heldPlace = null; wx.placeWant = null;
    if (!cur) return 'busy';
    if (mode === 'race') { wx.raceArea = null; return 'now'; }
    if (bareShow || build || !cur.decor) return 'busy';
    morphWait = Math.max(morphWait, MORPH.every);
    const back = was === 'ocean' ? 'land' : was === 'japan' ? 'forest' : null;
    if (!back) return 'same';
    if (morph) { wx.placeWant = back; return 'soon'; }       // what is on its way comes, then goes back
    return wxGo(back);
  }
  function wxGo(kind) {
    if (kind === 'land') { if (seaNow() && landKept && landKept.P === cur.st.P) { floodStart(false); return 'now'; } return 'same'; }
    const sea = seaNow();
    if (kind === 'ocean') { if (sea) return 'same'; floodStart(true); return 'now'; }
    if (sea) {
      if (!landKept || landKept.P !== cur.st.P) return 'busy';
      floodStart(false); wx.placeWant = kind;        // the sea goes back first; the country turns after, if it must
      return 'now';
    }
    const japan = cur.st.sectors.filter((sec) => sec.area === 'japan').length * 2 >= SECTORS;
    if ((kind === 'japan') === japan) return 'same';
    restyleStart(kind);
    return 'now';
  }
  // How far the change of place has got: where it is going, the share done (0 to 1), and about how many seconds are left
  // (on the first screen; in a race, the AI's quarters done). Null when nothing is changing.
  const PLACE_TO = { ocean: 'ocean', land: 'land', japan: 'japan', forest: 'forest' };
  function wxPlaceState() {
    if (!cur) return null;
    if (mode === 'race') {
      const want = wx.raceArea || wx.placeWant;
      if (!want) return null;
      const n = cur.sectors.filter((sec) => sec.area === want).length;
      return n >= SECTORS ? null : { to: want, k: n / SECTORS, quarters: [n, SECTORS], left: null };
    }
    const after = wx.placeWant ? (wx.placeWant === 'land' ? OCEAN.secs : MORPH.secs) : 0;
    if (morph) {
      const secs = morph.secs || MORPH.secs, w = morphAt.value.w;
      const k = morph.sweep ? clamp((w - morphSpan[0]) / (morphSpan[1] - morphSpan[0]), 0, 1) : 0;
      const to = morph.flood ? (morph.toOcean ? 'ocean' : 'land') : morph.to;
      return { to: wx.placeWant || PLACE_TO[to], k, left: Math.ceil((1 - k) * secs + (morph.sweep ? 0 : morph.steps.length / 60) + after) };
    }
    return wx.placeWant ? { to: wx.placeWant, k: 0, left: Math.ceil(after) } : null;
  }
  function wxFrame(dt, calm, down) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 1.6 / WEATHER.ease), now = wx.now, want = wx.want;
    for (const key of ['cover', 'rain', 'snow', 'fog', 'bolts', 'dim']) now[key] += (want[key] - now[key]) * k;
    const sc = weatherU.uSnowCover, settled = Math.min(1, want.snow * 1.4);
    sc.value = calm ? settled : want.snow > 0 ? Math.min(settled, sc.value + dt / WEATHER.settle) : Math.max(0, sc.value - dt / WEATHER.melt);
    if (wx.clock) {                              // the sun on its way to the hour asked for
      const c = wx.clock;
      c.t += dt;
      const e = c.secs ? easeInOut(clamp(c.t / c.secs, 0, 1)) : 1;
      heav.hour = (c.from + c.by * e) % 24;
      if (e >= 1) { wx.clock = null; heav.stop = wx.hold != null; }
    } else if (wx.hold != null) heav.hour = wx.hold;   // the hour held
    if (wx.placeWant && mode !== 'race' && !morph && !bareShow && !build && cur && cur.decor) { const p = wx.placeWant; wx.placeWant = null; wxGo(p); }
    // where the view looks (a little ahead of you in a race): where lightning strikes
    wxC.copy(focusW);
    wxF.set(0, 0, -1).applyQuaternion(camera.quaternion);
    wxF.addScaledVector(wxC, -wxF.dot(wxC));
    if (wxF.lengthSq() > 1e-6) { wxF.normalize(); wxC.addScaledVector(wxF, 0.3 * down).normalize(); } else wxF.set(0, 0, 0);
    wxE1.crossVectors(wxC, Math.abs(wxC.y) < 0.9 ? AY : AX).normalize(); wxE2.crossVectors(wxC, wxE1);
    const lit = clamp(hemi.intensity / hemiDay, 0, 1), shade = 0.3 + 0.7 * smooth(0.1, 0.8, lit);
    if (!calm) wx.time += dt;
    if (now.rain > 0.004 || now.snow > 0.004) {
      if (!wxRain) wxMakeDrops();
      if (ground && wxGroundOf !== ground) { wxGround(); wxGroundOf = ground; }   // a new planet
      else if (ground && morph) { if ((wxGroundAt -= dt) <= 0) { wxGround(); wxGroundAt = 1; wxGroundAfter = true; } }   // the land changing: now and then
      else if (ground && wxGroundAfter) { wxGround(); wxGroundAfter = false; }   // and once when it is done
      renderer.getDrawingBufferSize(wxRes);
      const far = 1 - smooth(0.15, 0.7, down), close = smooth(0.3, 0.85, down);   // the whole planet's from afar, the box's close up
      wxBoxC.copy(wxC).applyQuaternion(wxQ.copy(globe.quaternion).invert());
      const lift = R + (ground ? Math.max(groundAt([wxBoxC.x, wxBoxC.y, wxBoxC.z]), SEA) : SEA);
      wxBoxC.multiplyScalar(lift);
      for (const [m, amt, snow, S, k] of [[wxRain, now.rain, false, WEATHER.all, far], [wxSnow, now.snow, true, WEATHER.all, far], [wxRainNear, now.rain, false, WEATHER.near, close], [wxSnowNear, now.snow, true, WEATHER.near, close]]) {
        m.visible = amt > 0.004 && k > 0.01;
        if (!m.visible) continue;
        const u = m.material.uniforms;
        u.uTime.value = wx.time; u.uTop.value = S.top; u.uFall.value = snow ? S.slow : S.fall; u.uLen.value = S.len;
        u.uWide.value = snow ? S.flake : S.wide; u.uPx.value = (snow ? S.flakePx : S.px) * DPR; u.uSway.value = S.sway; u.uWind.value = S.wind * (snow ? 0.4 : 1);
        u.uAmt.value = Math.min(1, amt * (snow ? S.flakes : 1));
        u.uAlpha.value = (snow ? 0.95 : 0.55 + 0.2 * Math.max(0, amt - 1)) * shade * k;
        if (S === WEATHER.near) { u.uBox.value = S.box; u.uLift.value = lift; u.uBottom.value = R + SEA - 0.03; }
      }
    } else if (wxRain) wxRain.visible = wxSnow.visible = wxRainNear.visible = wxSnowNear.visible = false;
    if (now.fog > 0.003) {
      if (!wxFog) wxMakeFog();
      const u = wxFog.material.uniforms;
      wxFog.visible = true;
      u.uAmt.value = Math.min(1, now.fog); u.uDense.value = (WEATHER.all.fogDense + (WEATHER.near.fogDense - WEATHER.all.fogDense) * down) * Math.max(1, now.fog);
      u.uColor.value.set('#2b3345').lerp(hzC.set('#e9edf1'), smooth(0.12, 0.75, lit));
    } else if (wxFog) wxFog.visible = false;
    weatherU.uCloudShadow.value = now.cover;        // the clouds' shadows drift over the land
    if (!calm) weatherU.uCloudTime.value += dt * 0.006;
    skyU.uCloud.value = now.cover * 0.9;
    sunDisc.material.opacity *= 1 - 0.9 * now.cover;      // the sun and the moon go in behind the cover
    moonBall.material.opacity *= 1 - 0.85 * now.cover;
    // the storm's lightning
    if (now.bolts > 0.5 && !calm && cur) { wx.boltT -= dt; if (wx.boltT <= 0) { wxBolt(down); wx.boltT = hzRand(WEATHER.bolt[0], WEATHER.bolt[1]); } }
    for (const b of wx.bolts) {
      b.t += dt;
      b.g.visible = b.t < 0.05 || (b.t > 0.09 && b.t < 0.24);    // a strike, and a second stroke down the same channel
      boltGlow.opacity = 0.3;
      if (b.t > 0.3) { scene.remove(b.g); b.g.children.forEach((m) => m.geometry.dispose()); b.done = true; }
    }
    if (wx.bolts.some((b) => b.done)) wx.bolts = wx.bolts.filter((b) => !b.done);
    for (let i = wx.thunder.length - 1; i >= 0; i--) {
      if ((wx.thunder[i] -= dt) > 0) continue;
      wx.thunder.splice(i, 1);
      rumble(hzRand(32, 46), 1.8, 0.08); rumble(hzRand(70, 95), 0.35, 0.035);
    }
    wx.flash *= Math.exp(-dt * 9);
    flashLight.intensity = calm ? 0 : wx.flash * 1.1;
    skyU.uFlash.value = calm ? 0 : wx.flash * 0.5;
  }
  // The disasters' own timeline (HZ_TIMELINE): one of the volcano, the burning earth and the tornado now and then, while
  // the planet is quiet; in a test page (#debug), only if asked for: #hz=N, every N seconds
  const hzEvery = 'hz' in DEV ? +DEV.hz : 'debug' in DEV ? 0 : -1;
  let hzNext = hzEvery > 0 ? hzEvery : HZ_TIMELINE.first, hzBag = [], hzLast = null;
  function hzTimeline(dt) {
    if (!hzEvery || hz.list.length || morph || build || bareShow || wx.quiet || !cur || !ground || !cur.decor) return;
    if (mode === 'race' && (rs.phase !== 'go' || rs.paused)) return;
    if ((hzNext -= dt) > 0) return;
    if (!hzBag.length) {
      hzBag = (space ? HZ_TIMELINE.moon : HZ_TIMELINE.kinds).slice().sort(() => Math.random() - 0.5);
      if (hzBag[0] === hzLast) hzBag.push(hzBag.shift());
    }
    hzLast = hzBag.shift();
    hzStart(hzLast, 1);
    hzNext = hzEvery > 0 ? hzEvery : hzRand(HZ_TIMELINE.gap[0], HZ_TIMELINE.gap[1]);
  }
  // What the disasters broke grows back (HZ_TIMELINE.regrow seconds on, once all is quiet again): trees and rocks pop up
  // where they stood, buildings rise from their footings.
  function hzRegrow(dt) {
    if (!hz.regrow.length || hz.list.length) return;
    for (const e of hz.regrow) {
      e.t += dt;
      const k = (e.t - HZ_TIMELINE.regrow) / HZ_TIMELINE.grow;
      if (k <= 0) continue;
      if (e.set) {
        if (!sets.includes(e.set) || e.it.under) { e.done = true; e.it.gone = false; continue; }
        tm.copy(e.it.m).scale(ts.setScalar(Math.max(1e-4, easeOutBack(clamp(k, 0, 1)))));
        e.set.mesh.setMatrixAt(e.i, tm); e.set.mesh.instanceMatrix.needsUpdate = true;
        if (k >= 1) { e.it.gone = false; e.done = true; }
      } else {
        if (e.mesh !== built) { e.done = true; continue; }
        const pos = built.geometry.attributes.position, foot = built.geometry.attributes.aFoot, from = e.sp[1], cnt = e.sp[2], g = smooth(0, 1, k);
        for (let j = 0; j < cnt; j++) {
          const i = from + j, fx = foot.getX(i), fy = foot.getY(i), fz = foot.getZ(i);
          pos.setXYZ(i, fx + (e.saved[j * 3] - fx) * g, fy + (e.saved[j * 3 + 1] - fy) * g, fz + (e.saved[j * 3 + 2] - fz) * g);
        }
        hz.lo = Math.min(hz.lo, from); hz.hi = Math.max(hz.hi, from + cnt);
        if (k >= 1) { e.sp[3] = 0; e.done = true; }
      }
    }
    hz.regrow = hz.regrow.filter((e) => !e.done);
  }

  let costJs = 0, costDraw = 0, costMax = 0;                // for tests: milliseconds a frame spends in our own code, and handing the scene over to draw
  // Auto quality (QUALITY): the gaps between frames, judged a few seconds at a time
  const qGaps = [];
  let qFrom = performance.now() + QUALITY.settle * 1000, qWas = 0, qDone = 'quality' in DEV || qHeld != null;
  function setQuality(k) {
    qLevel = k;
    const q = QUALITY.steps[k];
    DPR = Math.min(window.devicePixelRatio || 1, q.dpr);
    renderer.setPixelRatio(DPR);
    lensDone();
    sun.castShadow = q.shadow > 0;
    if (q.shadow && sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.setScalar(q.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  }
  function qualityFrame(now, gapMs) {
    if (qDone) return;
    if (gapMs > 1000 || document.hidden) { qGaps.length = 0; qFrom = Math.max(qFrom, now + 1000); return; }   // back from elsewhere: start again
    if (now < qFrom) return;
    qGaps.push(gapMs);
    if (now - qFrom < QUALITY.window * 1000) return;
    const mid = qGaps.sort((a, b) => a - b)[qGaps.length >> 1];
    qGaps.length = 0; qFrom = now + 1000;      // the next look once the change has shown
    if (qWas && mid > qWas * QUALITY.gain) {   // the last step did not help: take it back, and leave it there
      setQuality(qLevel - 1); store.set('quality', qLevel); qDone = true; return;
    }
    if (mid <= QUALITY.slow || qLevel >= QUALITY.steps.length - 1) { qWas = 0; return; }
    qWas = mid;
    setQuality(qLevel + 1);
    store.set('quality', qLevel);
  }
  let booting = true, covered = false;          // covered: the garage is over the whole screen; the cars drive on, the planet is not drawn
  function frame(now) {
    const t0 = performance.now();
    const gap = (now - last) / 1000, dt = clamp(gap, 0.001, 0.05);
    qualityFrame(now, now - last);
    last = now;
    const calm = reduceMotion.matches;
    if (mode === 'race') raceFrame(dt, calm, clamp(gap, 0.001, 0.1)); else menuFrame(dt, now, calm);
    if (!calm && cur) blow(dt);
    stepFx(dt);

    globe.updateMatrixWorld(true);
    skyFrame(calm ? 0 : dt, mode === 'race' ? (fly && rs.phase === 'intro' ? easeInOut(clamp(rs.t / rs.intro, 0, 1)) : 1) : near);
    hazardFrame(mode === 'race' ? (rs.paused ? 0 : clamp(gap, 0.001, 0.1)) : dt, calm);   // (in a race, on the race's clock: what comes ahead of you is there when you are)
    wxFrame(mode === 'race' && rs.paused ? 0 : dt, calm, mode === 'race' ? 1 : near);
    hzTimeline(dt);
    if (mode === 'race') {
      drawTag(tagYou, youAt, 0);
      drawTag(tagAi, aiAt, 0);
      rivals.forEach((r, k) => {
        const tg = raceTags[k], inTube = cur.tun[wrap(Math.floor(r.u))] > 0.5;
        tagPoint(r.obj, tg.at);
        const counted = (rs.phase === 'go' && rs.t > 0.7) || rs.phase === 'done';     // not while the count is up: on a short screen it would cover it
        const seen = counted && !inTube && r.down <= 0 && tg.at.y > hudEnd + U * 10 && tg.at.x > U * 8 && tg.at.x < W - U * 8;
        r.tag += ((seen ? tg.at.shown : 0) - r.tag) * (1 - Math.exp(-dt * 12));
        drawTag(tg.el, tg.at, r.tag);
      });
    } else {
      tagPoint(playerCar, youAt);
      tagPoint(aiCar, aiAt);
      // The AI's tag (above its car) steps aside while it would sit on top of yours (below your car).
      if (++frames % 40 === 1) measureTags();
      const gapY = aiAt.y - youAt.y - TAG_GAP * 2;
      const crowded = Math.abs(aiAt.x - youAt.x) < (aiAt.w + youAt.w) / 2 + U * 2 && gapY > -U * 2 && gapY < aiAt.h + youAt.h + U * 2;
      // A tag fades as its car goes down under the info; yours goes once the view is down behind your car.
      const inView = (at) => clamp((winBot - U * 4 - at.y) / (U * 6), 0, 1);
      const youShown = youAt.shown * inView(youAt) * (1 - smooth(0.1, 0.5, near));
      drawTag(tagYou, youAt, youShown);
      const fits = aiAt.x - aiAt.w / 2 > U * 2 && aiAt.x + aiAt.w / 2 < W - U * 2;     // down by the cars, never cut by the stage's side
      drawTag(tagAi, aiAt, crowded || !fits || cur.tun[wrap(Math.floor(car.u))] > 0.5 ? 0 : aiAt.shown * inView(aiAt));
    }
    const t1 = performance.now();
    if (!covered || booting) renderer.render(scene, camera);
    if (booting) { booting = false; requestAnimationFrame(() => stage.classList.remove('is-booting')); }   // the first picture is up: let it all in
    costJs += (t1 - t0 - costJs) * 0.05; costMax = Math.max(costMax, t1 - t0); costDraw += (performance.now() - t1 - costDraw) * 0.05;
    requestAnimationFrame(frame);
  }

  showPlanet(planet, roadless);
  if (roadless) { bareShow = showing = true; zoomGoal = zoom = 0; globe.quaternion.copy(drawnPose(qShow)); qPrev.copy(globe.quaternion); }
  layout();
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(layout); ro.observe(stage); ro.observe(slot); }
  else window.addEventListener('resize', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  requestAnimationFrame(frame);

  return {
    showroom: room,                            // the garage lift and the big reveal (65-room.js)
    cover(on) { if (on !== undefined) covered = !!on; return covered; },   // the garage covers the planet: no need to draw it
    setPaint(hex) { paintHex = hex; dressPlayer(); },
    lookAside(share) { side = share; },        // the first screen's view panned right by this share of its width (the settings beside it)
    holdQuality(k) {                           // the settings: hold a step of QUALITY, or (null) let auto quality choose again
      if (k == null) { setQuality(clamp(store.get('quality', 0) - 1, 0, QUALITY.steps.length - 1)); qDone = 'quality' in DEV; qWas = 0; qGaps.length = 0; qFrom = performance.now() + QUALITY.settle * 1000; return; }
      setQuality(k); qDone = true;
    },
    showNow(data) { bareShow = false; showPlanet(data, false); showDrawn(data); },
    bareNow(data) { showPlanet(data, true); bareShow = showing = true; zoomGoal = 0; globe.quaternion.copy(drawnPose(qShow)); qPrev.copy(globe.quaternion); },
    bare(data, hooks) { focus = null; bareShow = false; showing = true; zoomGoal = 0; build = { phase: 'out', t: 0, step: -1, next: data, hooks, bare: true }; },   // the land alone, popped in
    build(data, hooks) { focus = null; bareShow = false; zoomGoal = Math.min(zoomGoal, ZOOM.rest); showDrawn(data); build = { phase: 'out', t: 0, step: -1, next: data, hooks }; },
    race(hooks, flying) { hzClear(); startRace(hooks, flying); },
    hazard(kind, power) { return hzStart(kind, power); },   // a disaster (HAZARD), near your car: they come on their own timeline; this is for tests
    weather(kind, power) { const ok = wxSet(kind, power); if (ok) wx.picked = true; return ok; },   // the idea box: the weather (WEATHER), the hour on the planet's clock where you look, the place
    weatherFree() { wx.picked = false; return wxSet('clear'); },   // the weather let go: clear skies
    space() { return space; },                   // the planet shown is the Moon
    hour(h) { return wxHour(h); },
    hourFree() { return wxHourFree(); },                      // the hour let go: the day goes on
    place(kind) { return wxPlace(kind); },
    placeFree() { return wxPlaceFree(); },                    // the place let go: back the way it came, then its own round
    placeState() { return wxPlaceState(); },
    chosen() { return { weather: wx.picked ? wx.kind : null, hour: wx.hold, place: wx.heldPlace }; },   // what the idea box has set and holds
    tune(t) { tune.tempo = tune.now = t.tempo; tune.top = t.top; tune.nitro = t.nitro || null; tune.burst = t.burst || t.tempo; },
    nitro() { return { on: nitro.left > 0, k: +nitro.k.toFixed(2), t: +nitro.t.toFixed(1), now: +tune.now.toFixed(3), flames: nitroFx.visible }; },   // for tests
    nitroNow() { if (tune.nitro) nitro.t = tune.nitro.every; },   // for tests: the next burst now
    setFinish(l) { look = l; setModel(l && l.kind ? l.kind : 'rotary'); dressPlayer(); },   // the car the dice gave you: { kind, hex, rough, metal, glow }, or none
    setTrack(k) {                              // the road's look (TRACKS), by the car you drive: laid again at once
      k = TRACKS[k] ? k : 'road';
      if (k === trackKind) return;
      trackKind = k;
      if (cur && road) { layRoad(cur); setRoad(roadU); }
    },
    track() { return { kind: trackKind, dress: road ? road.dressUpto[M] : 0, marks: road ? road.marksUpto[M] : 0, stands: road ? road.stands.slice() : [] }; },   // for tests
    model() { return { kind: playerCar.userData.kind, exhaust: playerCar.userData.exhaust, wheels: playerCar.userData.made.length - 1 }; },   // for tests
    lapShare() { return !cur || !car.me ? 0 : reduceMotion.matches ? clamp(car.rest || 0, 0, 1) : clamp((car.me.dist - car.paidAt) / cur.L, 0, 1); },   // how far round its lap your car is
    air() { return movers.filter((m) => m.plane).map((m) => { const p = v3(m.plane.at).applyQuaternion(m.obj.quaternion); return { kind: m.plane.kind, speed: m.plane.speed, alt: m.plane.alt, at: [p.x, p.y, p.z], t: seaTime.value }; }); },   // where the planes are now, and the world's clock, for tests
    quiet(on) { wx.quiet = !!on; },                          // while you draw, no disaster starts
    weatherState() {                                         // for tests
      const r = (x) => +x.toFixed(2);
      return { kind: wx.kind, power: wx.power, now: Object.fromEntries(Object.entries(wx.now).map(([k, v]) => [k, r(v)])), snow: r(weatherU.uSnowCover.value), bolts: wx.bolts.length, flash: r(wx.flash),
        clock: !!wx.clock, hour: r(heav.hour), hold: wx.hold, held: wx.held, heldPlace: wx.heldPlace, raceArea: wx.raceArea, placeWant: wx.placeWant, next: r(hzNext), regrow: hz.regrow.length,
        drops: wxRain ? { rain: wxRain.visible, snow: wxSnow.visible } : null, fog: !!(wxFog && wxFog.visible), shade: r(weatherU.uCloudShadow.value) };
    },
    weatherSkip() { Object.assign(wx.now, wx.want); weatherU.uSnowCover.value = Math.min(1, wx.want.snow * 1.4); },   // for tests: the weather there at once
    regrowSkip(s) { hz.regrow.forEach((e) => { e.t += s; }); },   // for tests
    hazardState() {                            // for tests: what the disasters have left and have going
      const S = ground && ground.scar;
      return { marks: hz.marks.length, dents: dents.length, rings: hz.rings.length, scar: S ? S.reduce((a, b) => a + (b > 0.05 ? 1 : 0), 0) : 0,
        puffs: HZM.ready ? HZM.smoke.list.length + HZM.haze.list.length + HZM.flare.list.length : 0, haze: HZM.ready ? HZM.haze.list.length : 0, hazeSee: HZM.ready ? HZM.haze.mesh.material.opacity : 0, bits: HZM.ready ? HZM.bits.list.length : 0,
        gone: sets.reduce((a, st) => a + st.items.filter((it) => it.gone).length, 0), built: built ? built.userData.spans.filter((sp) => sp[3]).length : 0,
        maps: HZM.ready ? Object.fromEntries(['crater', 'tread', 'rubberMap', 'flameMap'].map((k) => [k, !!(HZM[k] && HZM[k].image)])) : null,
        fire: fireU.uFire.value.toArray().map((x) => +x.toFixed(3)),
        flames: hzFlames ? { n: hzFlames.mesh.count, vis: hzFlames.mesh.visible, lit: Array.from(hzFlames.mesh.geometry.attributes.aIgnite.array).filter((x) => x < fireU.uFire.value.x && x > fireU.uFire.value.x - 12).length, size: hzFlames.mesh.geometry.attributes.aSize.array[0], parent: !!hzFlames.mesh.parent, mat: hzFlames.mesh.material.type } : null };
    },
    hazardDents() {                            // for tests: where on the picture (-1 to 1) each hole is, and whether it faces us
      return dents.map((d) => { hzV.set(d.p[0], d.p[1], d.p[2]).multiplyScalar(R).applyMatrix4(globe.matrixWorld); const f = hzV.clone().sub(camera.position).dot(hzS.copy(hzV).sub(globe.getWorldPosition(hzP)).normalize()) < 0; hzV.project(camera); return { x: +hzV.x.toFixed(3), y: +hzV.y.toFixed(3), r: +d.r.toFixed(3), facing: f }; });
    },
    hazardImpact(nx, ny, size) { const p = hzScreen(ny, nx); if (p) hzImpact(p, size, null); return !!p; },   // for tests: a meteor comes down there
    hazardSkip(s) { hz.list.forEach((h) => { h.t += s; }); },   // for tests: on through a disaster
    globeQ() { return globe.quaternion.toArray(); },
    raceCam() { return mode === 'race' && pl && pl.cam ? { cam: pl.cam.slice(), p: pl.p.slice(), h: pl.h.slice(), phase: rs.phase } : null; },   // for tests: which way the race's camera looks   // for tests: the planet's turn, and the axis from it to the camera (the middle of the screen)
    viewAxis() { return camera.position.clone().normalize().toArray(); },
    carsOnScreen() {                           // for tests: the two cars of the first screen, between them on the screen, and how far that is from where the camera keeps them
      if (!car.me || mode === 'race') return null;
      const at = (o) => { o.getWorldPosition(wq); wq.project(camera); return [(wq.x + 1) / 2 * W, (1 - wq.y) / 2 * H]; };
      const wq = new T3.Vector3(), a = at(aiCar), b = at(playerCar), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      const gx = fit.cx, gy = winTop + 0.6 * (winBot - winTop);
      return { x, y, off: Math.hypot(x - gx, y - gy), apart: Math.hypot(a[0] - b[0], a[1] - b[1]) };
    },
    hazards() { return hz.list.map((h) => ({ kind: h.kind, t: +h.t.toFixed(1), life: +h.life.toFixed(1), power: h.power, ...(h.at && mode === 'race' ? { gap: +hzGap(h.at, pl.p).toFixed(2), ahead: +dot(sub(h.at, pl.p), pl.h).toFixed(2) } : {}) })); },
    calm() { hzClear(); },
    country(area, quarters = [0, 1, 2, 3]) {                                    // for tests: the quarters remade as this kind of country, at once
      for (const q of quarters) { const pl = cur.plan(q, area); pl.steps.forEach((f) => f()); cur.adopt(pl.st); }
      showPlanet(cur, false);
    },
    morphGo(w) { if (!morph) morphStart(); while (!morph.sweep) morph.steps.shift()(); morphAt.value.w = w; if (w >= morphSpan[1]) morphEnd(); },   // for tests: the front put at w
    morphed() { return { on: !!morph, sweep: !!(morph && morph.sweep), front: +morphAt.value.w.toFixed(3), wait: +morphWait.toFixed(1), japan: cur.st.sectors.filter((sec) => sec.area === 'japan').length, ocean: cur.st.sectors.filter((sec) => sec.area === 'ocean').length, flood: !!(morph && morph.flood), kept: !!landKept, deck: Array.from(cur.E).filter((e) => e > 0.05).length / M, types: cur.decor.reduce((o, d) => ((o[d.type] = (o[d.type] || 0) + 1), o), {}), paddies: cur.fields.filter((f) => f.paddy).length, herds: cur.herds.map((h) => h.kind).join(','), sets: sets.length, kids: world.children.length }; },   // for tests
    show() { const a = cumAt(car.u) - cumAt(car.me.u); return { t: car.t, apart: a - cur.L * Math.round(a / cur.L), ai: [car.lat, car.car.ang, car.v], me: [car.me.lat, car.me.car.ang, car.me.v] }; },   // for tests
    hourTo(h) { heav.hour = ((h % 24) + 24) % 24; sunAt(0); },   // for tests
    zoomTo(z, now) { zoomGoal = clamp(z, 0, zoomCap()); if (now) zoom = zoomGoal; },   // for tests
    face(p, roll) { const c = v3(p).normalize(); globe.quaternion.setFromUnitVectors(c, camera.position.clone().normalize()); if (roll) globe.quaternion.premultiply(dq.setFromAxisAngle(camera.position.clone().normalize(), roll)); qPrev.copy(globe.quaternion); omega.set(0, 0, 0); quietUntil = performance.now() + 1e9; },   // for tests
    aim(p, sy) {                               // for tests: turn the planet so p sits on the screen's centre line, sy of the way down
      this.face(p);
      const o = new T3.Vector3(), d = new T3.Vector3(0, 1 - 2 * (sy == null ? 0.5 : sy), 0.5).unproject(camera).sub(camera.position).normalize();
      globe.getWorldPosition(o); const oc = camera.position.clone().sub(o), b = oc.dot(d), c = oc.lengthSq() - R * R, h = b * b - c;
      if (h < 0) return false;
      const hit = camera.position.clone().addScaledVector(d, -b - Math.sqrt(h)).sub(o).normalize();
      globe.quaternion.setFromUnitVectors(v3(p).normalize(), hit); qPrev.copy(globe.quaternion); return true;
    },
    pick(x, y) {                               // for tests: what is drawn at this point of the screen
      const rc = new T3.Raycaster(), r = canvas.getBoundingClientRect();
      rc.setFromCamera({ x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 }, camera);
      return rc.intersectObjects(scene.children, true).filter((h) => h.object.type !== 'Points').slice(0, 4).map((h) => (Object.keys(geo).find((k) => geo[k] === h.object.geometry) || h.object.type + ':' + h.object.geometry.attributes.position.count + ':' + (h.object.material.name || h.object.material.type) + ':' + (h.object.parent && h.object.parent.type) + ':' + h.object.scale.x.toFixed(2)) + '@' + h.distance.toFixed(3) + (h.instanceId != null ? '#' + h.instanceId : ''));
    },
    inner() { return { scene, globe, world, renderer, camera, crowd }; },   // for tests
    leave() { hzClear(); leaveRace(); },
    pause(on) { rs.paused = on; if (on) { holds.clear(); rs.keys = {}; } },
    keys(k) { rs.keys = k; },
    peek() {                                   // for tests
      return { zoom, near, closeOn, yaw, tilt: tiltNow, raceZoom, rpx: Rpx, fly: !!fly, tun: cur.tun[pl.i], deck: cur.E[pl.i], tally: rs.tally, phase: rs.phase, clock: rs.clock, left: rs.left, gates: rs.gates, lap: pl.lap, u: pl.u, lat: pl.lat, v: pl.v, beta: pl.beta, held: pl.held, steer: pl.car.s, drift: pl.car.drift, drifting: pl.drifting, off: pl.off, down: pl.down, charge: pl.charge, dist: pl.dist,
        gens: cur.sectors.map((s) => s.gen), areas: cur.sectors.map((s) => s.area[0]).join(''), job: job ? job.part + ':' + job.step + (job.scenery ? ':' + job.scenery.length : '') : '', rivals: rivals.map((r) => r.dist), slips: rivals.map((r) => +r.slip.toFixed(2)), rv: rivals.map((r) => [+r.lat.toFixed(3), +r.v.toFixed(3), r.down > 0 ? 1 : 0, r.lap * M + r.u]), px: [aiCar, playerCar, globe].map((o) => { o.getWorldPosition(wp).project(camera); return [Math.round((wp.x + 1) * W / 2), Math.round((1 - wp.y) * H / 2)]; }), duo: [car.car.ang, car.me ? car.me.car.ang : 0].map((x) => +x.toFixed(2)), me: pl.lap * M + pl.u,
        front: camera.position.clone().normalize().applyQuaternion(globe.quaternion.clone().invert()).toArray(), bridges: cur.cells.reduce((n, c) => n + c.bridges.length, 0), tunnels: cur.cells.filter((c) => c.tunnel).length, stepCost, quality: qLevel, dpr: DPR, sun: sunL.toArray(), lights: { kerb: kerbLit ? kerbLit.at.length : 0, floats: nightFloats ? Array.from(nightFloats.geometry.getAttribute('aKind').array).reduce((n, k) => (n[k] = (n[k] || 0) + 1, n), {}) : {} }, costJs: +costJs.toFixed(2), costMax: +costMax.toFixed(1), resetMax: (costMax = 0), costDraw: +costDraw.toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    }
  };
}

