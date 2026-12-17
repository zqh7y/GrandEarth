  /* ---------- the showroom: the garage's lift and the big reveal, in 3D on canvases of their own ----------
     One more renderer, on a canvas off the page, made the first time it is needed; each picture it makes is copied
     onto the canvas it is for (the garage's, the reveal's), so one graphics context serves both. On each the thing
     stands in a white room, on its shadow (the garage), or floats in its tier's light (the reveal), lit as in a studio, its paint and
     metal mirroring soft boxes; it turns slowly by itself till a finger turns it: drag sideways to turn it round, up
     and down to tip it, pinch (or the wheel) to come closer; a flick keeps it turning a moment.
     In the garage the car you drive stands with what is fitted inside it: its engine (and the turbo or blower bolted
     on), its nitro, its wheels on their brakes. Open a slot (service) and the car opens up there: for the engine and the
     turbo its bonnet (or its engine cover) swings up on its hinge, for the nitro its boot lid (a single-seater has no
     room for one at its nose: its body lifts off and turns to glass), and the part rises a little in its bay; for the
     tyres the car goes up on the lift and the wheels come off. A part swapped (swap) goes up and away and the new one drops in, with
     a flash; another car (bay) rolls in. A tap on the car opens the slot under the finger (onPick). */
  const ROOM = {
    fov: 26, dpr: 2, idle: 2.5, turn: 0.4, drag: 0.011, flick: 0.9, tip: [-0.3, 1.2], tipFree: [-1.25, 1.25], zoom: [0.55, 1.5],
    open: 0.65, swap: 0.6, ease: 4, scale: 1.1, rollIn: 0.9, slam: 0.7,
    room: 1, snug: 1.08, edge: 0.045, rise: 0.03, out: 0.024, lean: 0.4
  };
  // idle: s untouched before it turns by itself, at `turn` rad/s; drag: rad a px; flick: how much of a flick's turn is
  // left after 1/60 s; tip: how far down and up it tips (rad; the reveal's, tipFree); zoom: closest and furthest, as a
  // share of what fits; open: s to open up at a slot; swap: s a part takes to go and come; ease: how fast the view goes
  // to a slot it opens; scale: the parts' size in the car; rollIn: s another car takes to roll on; slam: s the reveal's
  // thing takes to come in; room: the garage's car fills its view all but this much (it is held whole at any turn, by
  // its round: roundOf), its arrows to either side keeping `edge` of the view's width each side; rise, out: how much
  // higher it gets opened up (a lid up, the body lifted, the lift) and how far the wheels come out; lean: how far
  // from its middle towards the part of a slot opened up the view looks (all the car still in it); snug: opened up,
  // the car is held by its every corner, with this much room round it
  const FRONT_ENGINE = new Set(['rotary', 'roadster', 'coupe', 'drift', 'gt', 'track', 'v12', 'gtracer']);   // the rest have it behind the seats
  const PM = {                      // the parts' materials: colour, roughness, metalness
    steel: ['#b9bec6', 0.3, 0.85], alu: ['#dfe3e8', 0.28, 0.7], iron: ['#4a4e57', 0.55, 0.5], black: ['#17181c', 0.6, 0.1], carbon: ['#24262c', 0.32, 0.3],
    red: ['#e0301e', 0.4, 0.1], blue: ['#2a6fd6', 0.35, 0.2], gold: ['#d9b44a', 0.25, 0.9], copper: ['#c46a32', 0.3, 0.85], white: ['#f2f3f5', 0.5, 0], yellow: ['#f2c230', 0.45, 0]
  };
  const PARTS = typeof partModels === 'function' ? partModels({ T3, box, slab }) : null;
  const partMat = {}, modelCache = {};
  const pMat = (k) => partMat[k] || (partMat[k] = k === 'glow' ? new T3.MeshBasicMaterial({ color: col('#ff7a1f') }) : std((PM[k] || PM.steel)[0], { roughness: (PM[k] || PM.steel)[1], metalness: (PM[k] || PM.steel)[2] }));
  const easeOut = (k) => 1 - Math.pow(1 - k, 3), easeBack = (k) => { const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const tierHex = (t) => getComputedStyle(document.documentElement).getPropertyValue('--tier-' + t).trim() || '#9aa1ad';
  // A part's shapes merged by material (made once), as a new group of meshes, each meshes' `slot` for a tap.
  function partGroup(key, make, slot) {
    if (!modelCache[key]) {
      const m = make(), geo = {};
      for (const k in m) if (Array.isArray(m[k]) && m[k].length && m[k][0].isBufferGeometry) geo[k] = one(m[k]);   // (size is an array too)
      modelCache[key] = { geo, size: m.size, anchors: m.anchors, rim: m.rim };
    }
    const c = modelCache[key], g = new T3.Group();
    for (const k in c.geo) { const mesh = new T3.Mesh(c.geo[k], pMat(k)); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.slot = slot; g.add(mesh); }
    g.userData.model = c;
    return g;
  }
  const engineOf = (m) => partGroup('engine:' + m, () => PARTS.engine[m](), 'engine');
  const turboOf = (m, eng) => partGroup('turbo:' + m + '@' + eng, () => PARTS.turbo[m](eng ? modelCache['engine:' + eng].anchors : undefined), 'turbo');
  const nitroOf = (m) => partGroup('nitro:' + m, () => PARTS.nitro[m](), 'nitro');
  const wheelPart = (m, r, w) => partGroup('wheel:' + m + ':' + r + ':' + w, () => PARTS.wheel(m, r, w), 'tyres');
  const brakePart = (r) => partGroup('brake:' + r, () => PARTS.brake(r), 'tyres');

  let gl = null, env = null, raf = 0, roomLast = 0;
  // The renderer and the studio's light to mirror (a grey room with soft boxes over it and to its sides), made once.
  function room3d() {
    if (gl) return gl;
    try { gl = new T3.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true }); }
    catch (e) { return null; }
    gl.outputEncoding = T3.sRGBEncoding;
    gl.setPixelRatio(1);
    gl.setClearColor(0x000000, 0);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T3.PCFSoftShadowMap;
    const s = new T3.Scene(), lit = (k) => new T3.MeshBasicMaterial({ color: new T3.Color(k, k, k), side: T3.DoubleSide });
    s.add(new T3.Mesh(new T3.BoxGeometry(8, 5, 8), new T3.MeshBasicMaterial({ color: new T3.Color(0.42, 0.43, 0.45), side: T3.BackSide })));
    const panel = (w, h, k, x, y, z, rx, ry) => { const p = new T3.Mesh(new T3.PlaneGeometry(w, h), lit(k)); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); s.add(p); };
    panel(4, 1.6, 6, 0, 2.4, 0, Math.PI / 2, 0);            // over it
    panel(1.4, 3, 3, 3.9, 0.6, 0.6, 0, -Math.PI / 2);       // to the right
    panel(1.4, 3, 2, -3.9, 0.6, -0.6, 0, Math.PI / 2);      // to the left
    panel(5, 0.5, 2.5, 0, 0.4, -3.9, 0, 0);                 // a strip behind, for an edge of light
    s.add(new T3.Mesh(new T3.BoxGeometry(8, 0.02, 8), new T3.MeshBasicMaterial({ color: new T3.Color(0.9, 0.9, 0.92) })).translateY(-2.4));   // a pale floor
    const pm = new T3.PMREMGenerator(gl);
    env = pm.fromScene(s, 0.04).texture;
    pm.dispose();
    return gl;
  }

  // A view: a scene with its studio lights, a camera, and the thing in it (put), turned by a finger on its canvas.
  function makeView(canvas, o) {
    const scene = new T3.Scene(), camera = new T3.PerspectiveCamera(ROOM.fov, 1, 0.01, 4), turn = new T3.Group(), hold = new T3.Group();
    scene.environment = env;
    scene.add(new T3.HemisphereLight(0xffffff, col('#c9ced6'), 0.35));
    const key = new T3.DirectionalLight(0xffffff, 1.15), rim = new T3.DirectionalLight(0xffffff, 0.7);
    key.position.set(0.32, 0.6, 0.42); rim.position.set(-0.4, 0.3, -0.55);
    if (o.shadow) {
      key.castShadow = true;
      key.shadow.mapSize.setScalar(1024);
      Object.assign(key.shadow.camera, { left: -0.11, right: 0.11, top: 0.11, bottom: -0.11, near: 0.2, far: 1.6 });
      key.shadow.bias = -0.0004; key.shadow.normalBias = 0.0006;
    }
    key.position.multiplyScalar(1.4); rim.position.multiplyScalar(1.4);
    scene.add(key, rim, turn);
    turn.add(hold);
    const v = { canvas, ctx: canvas.getContext('2d'), scene, camera, turn, hold, key, rim, on: false, shadow: !!o.shadow, tips: o.free ? ROOM.tipFree : ROOM.tip,
      yaw: o.yaw || 0.7, pitch: o.pitch || 0.3, zoom: 1, spin: 0, tipV: 0, touched: -1e9, goal: null, focus: new T3.Vector3(), fit: 0.08, anims: [], pick: o.pick || null };
    fingers(v);
    return v;
  }
  // Drag to turn (the car round, the view up and down), pinch or the wheel to come closer, a tap to pick.
  function fingers(v) {
    const el = v.canvas, pts = new Map();
    let tap = null, pinch = 0, lastAt = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      v.touched = performance.now(); v.goal = null; v.spin = v.tipV = 0;
      tap = pts.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
      pinch = pts.size === 2 ? gap() : 0;
      lastAt = performance.now();
      wake();
    });
    const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, now = performance.now(), dt = Math.max(8, now - lastAt) / 1000;
      p.x = e.clientX; p.y = e.clientY; lastAt = now;
      v.touched = now;
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap = null;
      if (pts.size === 2) { const d = gap(); v.zoom = clamp(v.zoom * pinch / d, ROOM.zoom[0], ROOM.zoom[1]); pinch = d; return; }
      v.yaw += dx * ROOM.drag;
      v.pitch = clamp(v.pitch + dy * ROOM.drag, v.tips[0], v.tips[1]);
      v.spin = v.spin * 0.5 + 0.5 * dx * ROOM.drag / dt;   // how fast it is going, for the flick
      v.tipV = v.tipV * 0.5 + 0.5 * dy * ROOM.drag / dt;
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      if (performance.now() - lastAt > 80) v.spin = v.tipV = 0;   // it was held still before letting go: no flick
      if (tap && pts.size === 0 && performance.now() - tap.t < 400 && v.pick) pickAt(v, e.clientX, e.clientY);
      tap = null;
      v.touched = performance.now();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); v.zoom = clamp(v.zoom * Math.exp(e.deltaY * 0.0012), ROOM.zoom[0], ROOM.zoom[1]); v.touched = performance.now(); wake(); }, { passive: false });
  }
  const rc = new T3.Raycaster(), rcAt = new T3.Vector2(), rcP = new T3.Vector3();
  function pickAt(v, x, y) {        // what is under the finger: the slot of the part, or for the body the end its engine (or its nitro) is at
    const r = v.canvas.getBoundingClientRect();
    rcAt.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(rcAt, v.camera);
    const hit = rc.intersectObject(v.hold, true).find((h) => h.object.visible && h.object.userData.slot);
    if (!hit) return;
    let slot = hit.object.userData.slot;
    if (slot === 'body') { v.hold.worldToLocal(rcP.copy(hit.point)); slot = (rcP.z > 0) === (v.car && v.car.front) ? 'engine' : 'nitro'; }
    if (v.pick) v.pick(slot);
  }
  // A short animation: f(k) for k from 0 to 1 over secs, then done().
  const anim = (v, secs, f, done) => { const a = { t: 0, secs: reduceMotion.matches ? 0 : secs, f, done }; v.anims.push(a); f(a.secs ? 0 : 1); if (!a.secs) { v.anims.splice(v.anims.indexOf(a), 1); if (done) done(); } return a; };

  // ---------- the car opened up: its bonnet, its engine cover or its boot lid swings up on a hinge ----------
  // Worked out once for each kind of car, from its own shapes (openingsOf). Its solids are told apart (piecesOf): its
  // big painted shapes are its deck; the rest lie flat on it (stripes, vents), stand up on it (the glass, fins, humps,
  // wings) or keep under it (lamps, grilles). At the engine's end, and at the nitro's, the bay (bayOf) is the biggest
  // box over the deck that keeps inside the side walls and off the wheels, short of the lamps and the glass, and cuts
  // nothing that stands up but what the lid can take along (most of a fin or a hump: cut, and closed where cut). Every
  // shape is cut by the box exactly (cutCar): what is inside is the lid, the rest stays, and the two meet on the same
  // points, so shut it is the car as it was. Open, a dark bay under it, its walls down from the cut's edges. And where
  // a tyre stands up through the body, the body gets an arch over it (archesOf).
  const BAY = { d: 0.0005, gx: 0.042, gz: 0.078, flat: 0.0004, tall: 0.0013, gap: 0.0006, tyre: 0.0016, narrow: 0.0072, least: 0.006,
    long: { engine: 0.02, nitro: 0.012 }, hatch: 0.034, lip: 0.0006, turn: 1.25, arch: [0.0012, 0.0008] };
  // d: the height map's step; gx, gz: half its width and its length; flat: how much the deck may rise or fall across a
  // lid; tall: higher than this over the deck, a thing stands up; gap: kept from what the lid must not cut; tyre: kept
  // from a tyre; narrow: a deck flat across less than this each side is a single-seater's narrow body; least: the
  // narrowest lid, half its width; long: the shortest bay for each part; hatch: the longest lid cut through glass;
  // lip: how thick a lid's edge looks; turn: how far a lid opens, in rad; arch: an arch's height over its tyre, and
  // how round its edges are
  const bayMat = std('#2b2e35', { roughness: 0.7, metalness: 0.25, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const lidIn = std('#3b3f47', { roughness: 0.65, metalness: 0.2, side: T3.BackSide });   // a lid's underside
  const v3a = new T3.Vector3();
  // A shape's separate solids (its triangles that share corners), each with its box and its size.
  function piecesOf(g, mat) {
    const p = g.attributes.position.array, n = p.length / 3, up = new Int32Array(n), seen = new Map(), out = new Map();
    const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const tie = (a, b) => { a = root(a); b = root(b); if (a !== b) up[a] = b; };
    for (let i = 0; i < n; i++) {
      up[i] = i;
      const k = Math.round(p[i * 3] * 1e7) + ' ' + Math.round(p[i * 3 + 1] * 1e7) + ' ' + Math.round(p[i * 3 + 2] * 1e7), j = seen.get(k);
      if (j === undefined) seen.set(k, i); else tie(i, j);
    }
    for (let t = 0; t < n; t += 3) { tie(t, t + 1); tie(t, t + 2); }
    for (let t = 0; t < n; t += 3) { const r = root(t); if (!out.has(r)) out.set(r, []); out.get(r).push(t); }
    return [...out.values()].map((tri) => {
      const box = new T3.Box3();
      for (const t of tri) for (let k = 0; k < 3; k++) box.expandByPoint(v3a.fromArray(p, (t + k) * 3));
      const s = box.getSize(v3a);
      return { mat, g, tri, box, vol: s.x * s.y * s.z };
    });
  }
  // The top (low: the bottom) of some solids seen from above, on a grid; at(x, z): its height there, -1 for nothing.
  function heightMap(list, low) {
    const d = BAY.d, nx = Math.round(2 * BAY.gx / d) + 1, nz = Math.round(2 * BAY.gz / d) + 1, top = new Float32Array(nx * nz).fill(low ? 9 : -1);
    for (const pc of list) {
      const p = pc.g.attributes.position.array;
      for (const t of pc.tri) {
        const ax = p[t * 3], ay = p[t * 3 + 1], az = p[t * 3 + 2], bx = p[t * 3 + 3], by = p[t * 3 + 4], bz = p[t * 3 + 5], cx = p[t * 3 + 6], cy = p[t * 3 + 7], cz = p[t * 3 + 8];
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(den) < 1e-14) continue;                 // seen edge on
        const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + BAY.gx) / d)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) + BAY.gx) / d));
        const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) + BAY.gz) / d)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) + BAY.gz) / d));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = i * d - BAY.gx, z = j * d - BAY.gz;
          const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
          if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
          const y = u * ay + w * by + (1 - u - w) * cy, c = j * nx + i;
          if (low ? y < top[c] : y > top[c]) top[c] = y;
        }
      }
    }
    const at = (x, z) => { const h = top[clamp(Math.round((z + BAY.gz) / d), 0, nz - 1) * nx + clamp(Math.round((x + BAY.gx) / d), 0, nx - 1)]; return h > 1 ? -1 : h; };
    return { at };
  }
  // An arch over each tyre that stands up through the body: a hump of the body just over the tyre, as wide as the tyre
  // is under the body, flat over its top and sloping down into the body at its ends, as the rotary's front wings are.
  function archesOf(axles, H, paint) {
    const out = [], [lift, round] = BAY.arch, d = BAY.d;
    for (const [z0, r, w, tr] of axles) {
      const x0 = tr - w / 2, top = (dz) => r + Math.sqrt(Math.max(0, r * r - dz * dz));    // the tyre's top
      const xs = []; for (let x = x0; x <= tr + w / 2 + 1e-9; x += d) xs.push(x);
      const over = (x, dz) => { const h = H.at(x, z0 + dz); return h > r + 0.005 ? h : -1; };   // the body well over the axle (a single-seater's low pods run into its tyres)
      let poke = 0;
      for (const x of xs) for (let dz = -r; dz <= r + 1e-9; dz += d) { const h = over(x, dz); if (h > 0) poke = Math.max(poke, top(dz) - h); }
      if (poke < 0.0003) continue;
      // out to the body's side there, and in just past the tyre's inner face
      let xo = 0;
      for (const pc of paint) if (pc.box.min.z < z0 && pc.box.max.z > z0 && pc.box.max.y > r + 0.005 && pc.box.min.x < tr) xo = Math.max(xo, pc.box.max.x);
      xo = Math.min(xo, tr + w / 2) - 0.00005;
      if (xo < x0 + 0.002) continue;
      const xi = x0 - lift, Y = 2 * r + lift, a = r * 0.45, ends = [];
      for (const sd of [1, -1]) {     // each end: past where the body covers the tyre again, the slope down clear of it
        let e = a + 0.002;
        const covered = (e) => { for (let dz = e; dz <= r; dz += d) for (const x of xs) { const h = over(x, sd * dz); if (h > 0 && h < top(dz) + 0.0002) return false; } return true; };
        const low = (e) => Math.min(Y, Math.max(r + 0.002, H.at(xi + d, z0 + sd * e) - 0.0003));   // (never up past its own top: by a pillar it would stand up to the roof)
        const clear = (e) => { const h = low(e); for (let dz = a; dz <= e; dz += d / 2) if (Y + (h - Y) * (dz - a) / (e - a) < top(dz) + lift - round) return false; return true; };
        while (e < r * 1.8 && !(covered(e) && clear(e))) e += d;
        ends.push([z0 + sd * e, low(e)]);
      }
      let yb = Y;
      for (let x = xi; x <= xo; x += d) for (let z = ends[1][0]; z <= ends[0][0]; z += d) { const h = H.at(x, z); if (h > 0) yb = Math.min(yb, h); }
      yb = Math.max(0.0095, Math.min(ends[0][1], ends[1][1], yb) - 0.002);
      const pts = [[ends[1][0], yb], [ends[0][0], yb], ends[0], [z0 + a, Y], [z0 - a, Y], ends[1]];
      for (const sd of [1, -1]) out.push(slab(pts, xo - xi, round).translate(sd * (xi + xo) / 2, 0, 0));
    }
    return out;
  }
  // What each solid that is not the deck is to a lid: 'flat' (on the deck: cut through it), 'up' (stands up on it:
  // the lid may take it along) or 'keep' (under it, or the glass: the lid keeps clear).
  function sortOut(pcs, S, hatch) {
    for (const pc of pcs) {
      if (pc.deck || !pc.g) continue;
      const p = pc.g.attributes.position.array;
      let hi = -1, lo = 1, off = false;
      for (const t of pc.tri) for (let k = 0; k < 9; k += 3) {
        const h = S.at(p[t * 3 + k], p[t * 3 + k + 2]);
        if (h < 0) { off = true; continue; }
        const dy = p[t * 3 + k + 1] - h;
        hi = Math.max(hi, dy); lo = Math.min(lo, dy);
      }
      if (hi < 0) for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {   // nothing of it over the deck at its corners: over it in between? (a wing)
        const b = pc.box, h = S.at(b.min.x + (b.max.x - b.min.x) * i / 4, b.min.z + (b.max.z - b.min.z) * j / 4);
        if (h >= 0) { hi = Math.max(hi, b.max.y - h); lo = Math.min(lo, b.min.y - h); }
      }
      pc.is = pc.mat === 'glass' && !hatch ? 'keep' : hi > BAY.tall ? 'up' : !off && lo > -0.0025 ? 'flat' : 'keep';
      const b = pc.box;
      pc.mid = b.min.x < 0 && b.max.x > 0;
      pc.xlo = pc.mid ? 0 : Math.min(Math.abs(b.min.x), Math.abs(b.max.x)); pc.xhi = Math.max(Math.abs(b.min.x), Math.abs(b.max.x));
      pc.thin = b.max.x - b.min.x <= 0.0025;
    }
  }
  // The biggest bay at an end (1: the front, -1: the back) for a slot, over the deck S (B: its bottom; hatch: S is
  // the deck and its glass, D the deck alone): { X, lo, hi, y0, floor } or none.
  function bayOf(S, B, pcs, axles, end, slot, hatch, D) {
    const d = BAY.d, yf = slot === 'engine' ? 0.0075 : 0.009, rows = [];
    for (let z = end * 0.004; Math.abs(z) < BAY.gz; z += end * d) {     // across the car, from the middle out to the end
      const h = S.at(0, z), sl = Math.abs(S.at(0, z + d) - S.at(0, z - d)) / (2 * d);
      let X = 0, whole = 0;
      if (h > yf + 0.008 && sl < 0.9) {   // the deck, flat across, not where it falls away at the end
        for (let x = d; x < BAY.gx && S.at(x, z) > 0 && Math.abs(S.at(x, z) - h) <= BAY.flat; x += d) X = x;
        if (X < BAY.narrow) {             // a narrow piece up from the deck (a single-seater's engine cover): the lid is all of it
          const top = pcs.filter((pc) => pc.deck && pc.box.min.z <= z && pc.box.max.z >= z && pc.box.min.x <= 0 && pc.box.max.x >= 0 && pc.box.max.y >= h - 0.0002).sort((a, b) => a.box.max.x - b.box.max.x)[0];
          const w = top ? Math.max(-top.box.min.x, top.box.max.x) : 0, out = w ? S.at(w + 2 * d, z) : -1;
          X = w > 0.005 && w < BAY.narrow + 0.004 && out > 0 && out < h - 0.002 ? w + 0.00005 : 0;
          if (X) whole = out;
          else for (let x = d; x < BAY.gx && S.at(x, z) > h - 0.0025; x += d) X = x;   // or a round top: cut on its shoulders
        }
        for (const [z0, r, w, tr] of axles) if (Math.abs(z - z0) < r + BAY.tyre) X = Math.min(X, tr - w / 2 - BAY.tyre);
      }
      const bot = X > 0 ? Math.max(B.at(0, z), B.at(X / 2, z), B.at(X, z)) + 0.0003 : 0;   // the bottom under it, for the bay's floor
      const under = hatch ? D.at(0, z) : -1;   // (a hatch takes the deck under its glass along)
      rows.push({ z, X, h: whole || (under > 0 ? Math.min(h, under) : h), whole, bot, ok: X >= BAY.least });
    }
    const axle = (end > 0 ? Math.max : Math.min)(...axles.map((a) => a[0])), long = BAY.long[slot];
    let best = null;
    for (let i = 0; i < rows.length; i++) {
      let X = Infinity, h = Infinity, whole = false, floor = yf;
      for (let j = i; j < rows.length && rows[j].ok; j++) {
        X = Math.min(X, rows[j].X); h = Math.min(h, rows[j].h); whole = whole || !!rows[j].whole; floor = Math.max(floor, rows[j].bot);
        const lo = Math.min(rows[i].z, rows[j].z), hi = Math.max(rows[i].z, rows[j].z);
        if (hi - lo < long || (hatch && hi - lo > BAY.hatch) || end * (lo + hi) / 2 < end * axle - (whole ? 0.016 : 0.012)) continue;
        if (best && !hatch && X * (hi - lo) <= best.score) continue;   // (it can only come out smaller)
        const b = fits(lo, hi, X, h, whole, floor);
        if (b && (!best || b.score > best.score)) best = b;
      }
    }
    return best;
    // The box over [lo, hi], X wide each side of the middle, made to fit what is by it.
    function fits(lo, hi, X, h, whole, floor) {
      const y0 = h - BAY.flat - 0.0012;
      if (y0 < floor + (whole ? 0.002 : 0.004)) return null;
      for (let pass = 0, again = true; again && pass < 4; pass++) {   // a narrower box may leave out what a wider one takes along
        again = false;
        for (const pc of pcs) {
          const b = pc.box;
          if (pc.deck || pc.is === 'flat' || b.max.z < lo - BAY.gap || b.min.z > hi + BAY.gap || b.max.y <= y0 || pc.xlo >= X + BAY.gap) continue;   // (under the lid's cut it shows in the bay)
          const inside = (Math.min(b.max.z, hi) - Math.max(b.min.z, lo)) / Math.max(1e-6, b.max.z - b.min.z);
          if (pc.is === 'up' && pc.thin && !pc.mid && pc.mat !== 'paint' && inside < 0.999) return null;   // a fin of its own colour to one side: no lid cuts it, nor opens by it
          if (pc.is === 'up' && pc.xhi + BAY.gap <= X && b.min.y > y0 - 0.002) {
            if (inside > 0.999) continue;                                         // the lid takes it along
            if (inside >= 0.5 && (pc.mid || pc.thin || pc.xlo - BAY.gap < BAY.narrow)) continue;   // or most of it, cut where it leaves the box
          }
          if (pc.mid || whole) return null;
          X = pc.xlo - BAY.gap; again = true;
          if (X < BAY.least) return null;
        }
      }
      return { X, lo, hi, y0, floor, score: X * (hi - lo) * (hatch ? 1 + 8 * end * (lo + hi) / 2 : 1) };
    }
  }
  // Split a polygon (its points [x, y, z, nx, ny, nz]) where it crosses a plane (axis a at c): [the part below, the part
  // above]. A new point is found from the edge's two ends taken always in the same order, so a neighbour sharing the
  // edge gets the very same point; its normal is the one in between, unchanged in length, so it shades as before.
  function split(poly, a, c) {
    const lo = [], hi = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], dp = p[a] - c, dq = q[a] - c;
      if (dp <= 0) lo.push(p);
      if (dp >= 0) hi.push(p);
      if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
        const f = p[0] < q[0] || (p[0] === q[0] && (p[1] < q[1] || (p[1] === q[1] && p[2] < q[2]))), u = f ? p : q, w = f ? q : p, t = (c - u[a]) / (w[a] - u[a]);
        const m = u.map((v, k) => v + (w[k] - v) * t);
        m[a] = c;
        lo.push(m); hi.push(m);
      }
    }
    return [lo, hi];
  }
  // Cut every shape of a car by its bays' boxes. o.rest[mat]: what stays; each bay's lid[mat], and its liner (walls
  // down from the deck's cut edges, a floor), its lips (the lid's edges, a little thick), its caps (where it cuts
  // something that stands up, closed on both sides).
  function cutCar(pcs, bays, o, S) {
    const bag = () => ({ p: [], n: [] }), rest = {}, caps = new Map();
    const tri = (g, a, b, c) => { for (const q of [a, b, c]) { g.p.push(q[0], q[1], q[2]); g.n.push(q[3], q[4], q[5]); } };
    const fan = (g, poly) => { for (let i = 1; i + 1 < poly.length; i++) tri(g, poly[0], poly[i], poly[i + 1]); };
    const quad = (g, a, b, c, e, n, both) => {       // a b c e, facing n (both: and the other way)
      const pt = (q, m) => [q[0], q[1], q[2], m[0], m[1], m[2]], s = v3a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new T3.Vector3(e[0] - a[0], e[1] - a[1], e[2] - a[2])).dot(new T3.Vector3(...n)) > 0;
      const f = (m) => [pt(a, m), pt(b, m), pt(c, m), pt(e, m)], [A, Bq, C, E] = f(n);
      if (s) { tri(g, A, Bq, C); tri(g, A, C, E); } else { tri(g, A, C, Bq); tri(g, A, E, C); }
      if (both) { const m = n.map((v) => -v), [A2, B2, C2, E2] = f(m); if (s) { tri(g, A2, C2, B2); tri(g, A2, E2, C2); } else { tri(g, A2, B2, C2); tri(g, A2, C2, E2); } }
    };
    const facing = (poly) => {        // how much a polygon faces up (1) or down (-1), from all its points
      let nx = 0, ny = 0, nz = 0;
      poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); });
      return ny / (Math.hypot(nx, ny, nz) || 1);
    };
    for (const b of bays) {
      b.planes = [[0, -b.X, [1, 0, 0]], [0, b.X, [-1, 0, 0]], [2, b.lo, [0, 0, 1]], [2, b.hi, [0, 0, -1]]];
      Object.assign(b, { lid: {}, liner: bag(), lips: bag(), inner: bag() });
    }
    const onPlane = (b, u, w) => b.planes.find(([a, c]) => u[a] === c && w[a] === c);
    for (const pc of pcs) {
      const P = pc.g.attributes.position.array, N = pc.g.attributes.normal.array, r = rest[pc.mat] || (rest[pc.mat] = bag()), cap = pc.is === 'up';
      for (const t of pc.tri) {
        let left = [[0, 1, 2].map((k) => { const i = (t + k) * 3; return [P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2]]; })];
        for (const b of bays) {
          const next = [];
          for (let q of left) {
            const xs = q.map((v) => v[0]), ys = q.map((v) => v[1]), zs = q.map((v) => v[2]);
            if (Math.max(...xs) <= -b.X || Math.min(...xs) >= b.X || Math.max(...zs) <= b.lo || Math.min(...zs) >= b.hi || Math.max(...ys) <= b.y0) { next.push(q); continue; }
            for (const [a, c, below] of [[0, -b.X, 0], [0, b.X, 1], [2, b.lo, 0], [2, b.hi, 1], [1, b.y0, 0]]) {   // in: above -X, below X, ...
              const [l, h] = split(q, a, c), keep = below ? l : h, out = below ? h : l;
              if (out.length > 2) next.push(out);
              q = keep;
              if (q.length < 3) break;
            }
            if (q.length < 3) continue;
            // under the deck, unseen shut, a face goes: not on the lid, to show under it open
            if (!pc.deck && facing(q) < -0.2 && q.every((v) => v[1] <= S.at(v[0], v[2]) + 0.0003)) continue;
            fan(b.lid[pc.mat] || (b.lid[pc.mat] = bag()), q);
            fan(b.inner, q);
            const top = !cap && facing(q) > 0.2;
            for (let i = 0; i < q.length; i++) {
              const u = q[i], w = q[(i + 1) % q.length], pl = onPlane(b, u, w);
              if (!pl) continue;
              if (top) {                     // the deck's cut edge: a wall down from it, and the lid's edge
                quad(b.liner, u, w, [w[0], b.floor, w[2]], [u[0], b.floor, u[2]], pl[2]);
                quad(b.lips, u, w, [w[0], w[1] - BAY.lip, w[2]], [u[0], u[1] - BAY.lip, u[2]], pl[2].map((v) => -v), true);
              } else if (cap && pl[0] === 2) capOf(b, pc, pl, 1).push(u, w);
            }
          }
          left = next;
        }
        for (const q of left) {
          fan(r, q);
          if (cap) for (const b of bays) for (let i = 0; i < q.length; i++) { const pl = onPlane(b, q[i], q[(i + 1) % q.length]); if (pl && pl[0] === 2) capOf(b, pc, pl, 0).push(q[i], q[(i + 1) % q.length]); }
        }
      }
    }
    function capOf(b, pc, pl, lid) { const k = [b, pc, pl, lid]; for (const [kk, v] of caps) if (kk.every((x, i) => x === k[i])) return v; const v = []; caps.set(k, v); return v; }
    for (const [[b, pc, pl, lid], seg] of caps) {      // close what was cut, on each side: a fan round its middle
      if (seg.length < 6) continue;
      const m = [0, 1, 2].map((k) => seg.reduce((s, q) => s + q[k], 0) / seg.length), n = pl[2].map((v) => (lid ? -v : v)), g = lid ? (b.lid[pc.mat] || (b.lid[pc.mat] = bag())) : rest[pc.mat];
      for (let i = 0; i < seg.length; i += 2) quad(g, m, seg[i], seg[i + 1], seg[i + 1], n);
    }
    const geo = (g) => { const out = new T3.BufferGeometry(); out.setAttribute('position', new T3.Float32BufferAttribute(g.p, 3)); out.setAttribute('normal', new T3.Float32BufferAttribute(g.n, 3)); return out; };
    for (const k in rest) o.rest[k] = geo(rest[k]);
    for (const b of bays) {
      const f = [[-b.X, b.floor, b.lo], [b.X, b.floor, b.lo], [b.X, b.floor, b.hi], [-b.X, b.floor, b.hi]];
      quad(b.liner, ...f, [0, 1, 0]);
      for (const k in b.lid) b.lid[k] = geo(b.lid[k]);
      for (const k of ['liner', 'lips', 'inner']) b[k] = geo(b[k]);
    }
  }
  // A car's openings, worked out once for each kind: its paint (with its arches), and (cut: for the garage) what is
  // left of its shapes with its bays cut out (rest), and its bays: { slot, end, z, hinge: [y, z], lid, liner, lips, inner }.
  function openingsOf(kind, cut) {
    const K = carKind(kind), axles = K.axles || K.wheels.map((z) => [z, WHEEL.r, WHEEL.w, K.track]);
    if (!K.open) {
      const own = piecesOf(K.paint, 'paint'), arches = archesOf(axles, heightMap(own), own);
      K.open = { paint: arches.length ? one([K.paint, ...arches]) : K.paint, own, rest: null, bays: {} };
    }
    const o = K.open;
    if (!cut || o.rest) return o;
    const front = FRONT_ENGINE.has(kind), keys = ['paint', ...Object.keys(carMats())], own = o.own, most = Math.max(...own.map((p) => p.vol));
    const deck = own.filter((p) => p.vol >= 0.15 * most), S = heightMap(deck);
    o.rest = { paint: o.paint };
    for (const k of keys) if (K[k] && k !== 'paint') o.rest[k] = K[k];
    let pcs = [];
    for (const k of keys) if (o.rest[k]) pcs.push(...piecesOf(o.rest[k], k));
    for (const pc of pcs) pc.deck = pc.mat === 'paint' && pc.vol >= 0.15 * most && deck.some((q) => q.box.equals(pc.box));
    if (K.pop) for (const sd of [1, -1]) {     // the rotary's lamps: keep clear of them
      const box = new T3.Box3().setFromBufferAttribute(K.pop.lid.attributes.position).applyMatrix4(new T3.Matrix4().makeRotationX(K.pop.tilt)).translate(new T3.Vector3(sd * K.pop.at[0], K.pop.at[1], K.pop.at[2]));
      pcs.push({ mat: 'pop', tri: [], box, is: 'keep', mid: false, xlo: Math.min(Math.abs(box.min.x), Math.abs(box.max.x)), xhi: Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) });
    }
    const B = heightMap(deck, true), bays = [];
    const open = axles.every(([z0, r, w, tr]) => S.at(tr - w / 2 + 0.001, z0) < r + 0.005);   // a single-seater: its nose is too narrow for a nitro bay
    for (const slot of open ? ['engine'] : ['engine', 'nitro']) {
      const end = (slot === 'engine') === front ? 1 : -1;
      sortOut(pcs, S, false);
      let b = bayOf(S, B, pcs, axles, end, slot, false);
      if (!b) {                                // no room but under the glass: a hatch, glass and all
        const withGlass = pcs.filter((pc) => pc.deck || pc.mat === 'glass'), S2 = heightMap(withGlass);
        sortOut(pcs, S2, true);
        b = bayOf(S2, B, pcs.map((pc) => pc.mat === 'glass' ? Object.assign(Object.create(pc), { deck: true }) : pc), axles, end, slot, true, S);
        if (b) Object.assign(b, { hatch: true, S: S2 });
        sortOut(pcs, S, false);
      }
      if (b) bays.push(Object.assign({ S }, b, { slot, end }));
    }
    if (!bays.length) return o;
    // the boxes' sides just off any corner, so no face lies in one
    const near = (c, a) => pcs.some((pc) => { const P = pc.g ? pc.g.attributes.position.array : []; for (const t of pc.tri) for (let k = 0; k < 9; k += 3) if (Math.abs(Math.abs(P[t * 3 + k + a]) - Math.abs(c)) < 2e-6) return true; return false; });
    for (const b of bays) {
      for (const [k, a] of [['X', 0], ['lo', 2], ['hi', 2], ['y0', 1]]) while (near(b[k], a)) b[k] += 3e-6;
    }
    if (bays.some((b) => b.hatch)) for (const pc of pcs) if (pc.mat === 'glass') pc.is = 'flat';
    cutCar(pcs.filter((pc) => pc.g), bays, o, S);
    for (const b of bays) {
      const zh = b.end > 0 ? b.lo : b.hi;  // the hinge: across the deck's top at the lid's cabin end
      let yh = b.y0;
      for (let x = 0; x <= b.X; x += BAY.d) yh = Math.max(yh, b.S.at(x, zh + b.end * BAY.d));
      b.hinge = [yh, zh];
      b.z = (b.lo + b.hi) / 2;
      o.bays[b.slot] = b;
    }
    return o;
  }

  // ---------- the car on the lift ----------
  // The car you drive, built from its model (carKind) with paint of its own, every material its own copy (so it can
  // turn to glass here and nowhere else), on its springs over wheels and brakes from the parts, the engine and the
  // nitro inside, each in its bay under a lid that opens (shut: not cut open, as the reveal shows it).
  // car: { root, lift, shell, inside, engine, turbo, nitro, corners, front, mats, at, bays }.
  function buildCar(st, shut) {
    const K = carKind(st.kind), O = openingsOf(st.kind, !shut), M = Object.assign(carMats(), K.mats), f = DICE.finish[st.tier] || DICE.finish[0];
    const root = new T3.Group(), lift = new T3.Group(), shell = new T3.Group(), inside = new T3.Group();
    root.add(lift); lift.add(shell, inside);
    const paintM = new T3.MeshPhysicalMaterial({ color: col(st.hex), roughness: f.rough, metalness: f.metal, clearcoat: 1, clearcoatRoughness: 0.07 });
    paintM.emissive.copy(paintM.color).multiplyScalar(f.glow || 0);
    const mats = [paintM];
    const put = (shape, m, into = shell) => { const mesh = new T3.Mesh(shape, m); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.slot = 'body'; into.add(mesh); return mesh; };
    const own = { paint: paintM }, bays = {};
    put(shut ? O.paint : O.rest.paint, paintM);
    for (const k in M) if (K[k]) { const m = own[k] = M[k].clone(); mats.push(m); put(shut ? K[k] : O.rest[k], m); }
    if (!shut) for (const s in O.bays) {      // each lid on its hinge, and the bay under it (seen only while it is up)
      const B = O.bays[s], hinge = new T3.Group(), lid = new T3.Group();
      hinge.position.set(0, B.hinge[0], B.hinge[1]);
      lid.position.set(0, -B.hinge[0], -B.hinge[1]);   // (shut, just where it was)
      hinge.add(lid);
      shell.add(hinge);
      for (const k in B.lid) put(B.lid[k], own[k] || paintM, lid);
      const under = put(B.inner, lidIn, lid), lips = put(B.lips, paintM, lid), liner = put(B.liner, bayMat);
      under.castShadow = liner.castShadow = false;
      under.userData.slot = liner.userData.slot = s;
      bays[s] = { hinge, open: [under, lips, liner], end: B.end, k: 0 };
    }
    if (K.pop) for (const sd of [1, -1]) {   // the rotary's lamps, folded down
      const hinge = new T3.Group();
      hinge.position.set(sd * K.pop.at[0], K.pop.at[1], K.pop.at[2]);
      hinge.rotation.x = K.pop.tilt;
      shell.add(hinge);
      put(K.pop.lid, paintM, hinge);
    }
    const axles = K.axles || K.wheels.map((z) => [z, WHEEL.r, WHEEL.w, K.track]), front = FRONT_ENGINE.has(st.kind);
    const zf = Math.max(...axles.map((a) => a[0])), zr = Math.min(...axles.map((a) => a[0]));
    const at = { engine: new T3.Vector3(0, 0.0075, bays.engine ? O.bays.engine.z : front ? zf - 0.003 : zr + 0.019),
      nitro: new T3.Vector3(0, 0.009, bays.nitro ? O.bays.nitro.z : front ? zr - 0.009 : zf + 0.004), tyres: new T3.Vector3(0, 0.014, zf), front };
    const car = { root, lift, shell, inside, engine: null, turbo: null, nitro: null, corners: [], front, mats, at, bays, ghostK: 0, kind: st.kind, parts: {} };
    // the wheels: a corner each, its brake on the hub, its wheel (what slides off) round it
    for (const [z, r, w, track] of axles) for (const sd of [1, -1]) {
      const corner = new T3.Group(), wheel = new T3.Group();
      corner.position.set(sd * track, r, z);
      corner.scale.x = sd;                     // the outer face out on both sides
      corner.add(wheel);
      lift.add(corner);
      car.corners.push({ corner, wheel, r, w, sd, brake: null });
    }
    if (PARTS) { setPart(car, 'engine', st.engine); setPart(car, 'turbo', st.turbo); setPart(car, 'nitro', st.nitro); setPart(car, 'tyres', st.tyres); }
    return car;
  }
  // Put a part in its place in the car (none: take it out); returns what was there.
  function setPart(car, slot, model) {
    let was = null;
    car.parts[slot] = model;
    if (slot === 'tyres') {
      was = car.corners.map((c) => c.wheel.children.slice());
      car.corners.forEach((c) => {
        c.wheel.clear();
        if (!c.brake) { c.brake = brakePart(c.r); c.corner.add(c.brake); }
        if (model) c.wheel.add(wheelPart(model, c.r, c.w));
      });
      return was;
    }
    was = putPart(car, slot, model);
    shown(car);
    return was;
  }
  // A part in a bay with a lid shows while the lid is up, or the body is glass (shut, it would poke through the lid).
  function shown(car) {
    const b = car.bays, see = (s) => !b[s] || b[s].k > 0.001 || car.ghostK > 0.001;
    if (car.engine) car.engine.visible = see('engine');
    if (car.nitro) car.nitro.visible = see('nitro');
  }
  function putPart(car, slot, model) {
    let was = null;
    if (slot === 'engine') {
      was = car.engine;
      if (was) car.inside.remove(was);
      car.engine = model ? engineOf(model) : null;
      if (car.engine) {
        car.engine.position.copy(car.at.engine);
        car.engine.scale.setScalar(ROOM.scale);
        car.inside.add(car.engine);
        if (car.parts.turbo) { car.turbo = turboOf(car.parts.turbo, model); car.engine.add(car.turbo); }   // the turbo goes with it
      }
      return was;
    }
    if (slot === 'turbo') {
      was = car.turbo;
      if (was && was.parent) was.parent.remove(was);
      car.turbo = model && car.engine ? turboOf(model, car.parts.engine) : null;
      if (car.turbo) car.engine.add(car.turbo);
      return was;
    }
    was = car.nitro;
    if (was) car.inside.remove(was);
    car.nitro = model ? nitroOf(model) : null;
    if (car.nitro) {
      car.nitro.position.copy(car.at.nitro);
      car.nitro.rotation.y = Math.PI / 2;      // the bottles across the car
      car.nitro.scale.setScalar(ROOM.scale);
      car.inside.add(car.nitro);
    }
    return was;
  }
  // The floor: none to see (the room is white), only the car's shadow on it, soft, and a faint darker one where the
  // tyres touch, so it stands and does not float.
  let blobTex = null;
  function turntable() {
    const g = new T3.Group(), floor = new T3.Mesh(new T3.PlaneGeometry(0.6, 0.6), new T3.ShadowMaterial({ opacity: 0.16 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    if (!blobTex) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(21,23,27,0.55)'); gr.addColorStop(0.55, 'rgba(21,23,27,0.18)'); gr.addColorStop(1, 'rgba(21,23,27,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      blobTex = new T3.CanvasTexture(c);
    }
    const blob = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.0002;
    blob.scale.set(0.075, 0.13, 1);
    g.add(floor, blob);
    g.userData.blob = blob;
    return g;
  }
  // The lift: four pads that come up under the sills as the car goes up.
  function liftPads(car) {
    const g = new T3.Group(), m = std('#3a3e46', { roughness: 0.5, metalness: 0.4 }), xs = car.corners.length ? Math.max(...car.corners.map((c) => Math.abs(c.corner.position.x))) - 0.008 : 0.016;
    for (const x of [-xs, xs]) for (const z of [car.at.tyres.z - 0.014, car.at.engine.z > 0 ? -0.028 : -0.024]) {
      const p = new T3.Mesh(new T3.CylinderGeometry(0.0022, 0.0028, 1, 10), m);
      p.position.set(x, 0, z);
      p.castShadow = true;
      g.add(p);
    }
    g.visible = false;
    return g;
  }

  // ---------- the views, and drawing them ----------
  let bayV = null, revV = null, frameEl = null;
  function bayView(canvas) {
    if (bayV && bayV.canvas === canvas) return bayV;
    bayV = makeView(canvas, { shadow: true, yaw: -0.75, pitch: 0.32, pick: (slot) => { if (room.onPick) room.onPick(slot); } });
    bayV.table = turntable();
    bayV.turn.add(bayV.table);
    bayV.away = true;              // drawn only while the garage is in view
    canvas.addEventListener('keydown', () => { bayV.touched = performance.now(); });
    return bayV;
  }
  function fitTo(v, obj, pad = 1.08) {          // how big the thing is, for the camera to stand where it fills the view (step: by the view's shape)
    v.scene.updateMatrixWorld(true);
    const b = new T3.Box3().setFromObject(obj), s = b.getBoundingSphere(new T3.Sphere());
    v.fitR = s.radius * pad;
    v.center = s.center.clone();
    v.hold.worldToLocal(v.center);
  }
  const v3p = new T3.Vector3();
  // The garage's car, which turns about its middle: what the view must hold at any turn is the round its corners
  // sweep (r: half its length and width across) and its height (h: half of it), not the ball round it, which leaves
  // it small in a view wider than tall. Measured as it stands, not turned.
  function roundOf(v, obj) {
    const yaw = v.turn.rotation.y;
    v.turn.rotation.y = 0;
    v.scene.updateMatrixWorld(true);
    const b = new T3.Box3().setFromObject(obj), size = b.getSize(new T3.Vector3()), mid = b.getCenter(new T3.Vector3());
    let r = 0;                      // the round: the corner furthest from its middle (its box's corners are mostly air)
    obj.traverseVisible((m) => {
      if (!m.isMesh || !m.geometry.attributes.position) return;
      const p = cornersOf(m.geometry);
      for (let i = 0; i < p.length; i += 3) { v3p.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m.matrixWorld); r = Math.max(r, Math.hypot(v3p.x - mid.x, v3p.z - mid.z)); }
    });
    v.center = v.hold.worldToLocal(mid);
    v.turn.rotation.y = yaw;
    v.scene.updateMatrixWorld(true);
    v.round = { r: r || Math.hypot(size.x, size.z) / 2, h: size.y / 2 };
  }
  // The distance that holds what shows of the car (a lid up, the body lifted, the wheels out, all as they are now),
  // turned as it is, from the camera's tip, looking at `at` (world): every corner of it inside the view's sides (th,
  // tv: the tangents of its half angles across and up). Each shape's corners once (cornersOf: a shape's flat faces
  // repeat them).
  const cornerCache = new WeakMap();
  function cornersOf(geo) {
    let c = cornerCache.get(geo);
    if (c) return c;
    const pos = geo.attributes.position, seen = new Set(), out = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), key = Math.round(x * 1e5) + ',' + Math.round(y * 1e5) + ',' + Math.round(z * 1e5);
      if (!seen.has(key)) { seen.add(key); out.push(x, y, z); }
    }
    c = new Float32Array(out);
    cornerCache.set(geo, c);
    return c;
  }
  function pointsAt(v, at, th, tv) {
    const s = Math.sin(v.pitch), c = Math.cos(v.pitch);
    let d = 0;
    const walk = (o) => {           // what shows, but not a part on its way out or in (swap): it passes
      if (!o.visible || o.userData.away) return;
      if (o.isMesh && o.geometry.attributes.position) {
        const p = cornersOf(o.geometry), e = o.matrixWorld.elements;
        for (let i = 0; i < p.length; i += 3) {
          const x = p[i], y = p[i + 1], z = p[i + 2];
          const X = e[0] * x + e[4] * y + e[8] * z + e[12] - at.x, Y = e[1] * x + e[5] * y + e[9] * z + e[13] - at.y, Z = e[2] * x + e[6] * y + e[10] * z + e[14] - at.z;
          d = Math.max(d, Y * s + Z * c + Math.max(Math.abs(X) / th, Math.abs(Y * c - Z * s) / tv));
        }
      }
      for (const ch of o.children) walk(ch);
    };
    walk(v.car.root);
    return d;
  }
  const fitAt = (v, at) => {        // the distance: the narrower of the view's two angles holds it all (at: where it looks, in the world)
    const vh = ROOM.fov * Math.PI / 360, a = v.canvas.clientWidth / Math.max(1, v.canvas.clientHeight);
    if (!v.round) return v.fitR / Math.sin(Math.min(vh, Math.atan(Math.tan(vh) * a)));
    // the round seen from the tip (pitch) the camera is at: across, every point of it inside the view's sides (less
    // its edges), up and down inside its top and foot. Opened up it is taller (rise) and with the tyres out wider
    // (out), and looked at off its middle (a slot's part): held all the same
    const k = v.openK || 0, f = v.focus, c0 = v.center, tv = Math.tan(vh), th = tv * a * (1 - 2 * ROOM.edge), R = v.round;
    const out = v.openSlot === 'tyres' ? ROOM.out * k : 0, rise = ROOM.rise * k;
    const r = R.r + Math.hypot(f.x - c0.x, f.z - c0.z) + out, h = R.h + Math.abs(f.y - c0.y) + rise;
    const s = Math.sin(v.pitch), c = Math.cos(v.pitch);
    const across = h * Math.abs(s) + r * Math.hypot(c, 1 / th);
    const up = Math.max(h * Math.abs(s + c / tv) + r * Math.abs(c - s / tv), h * Math.abs(s - c / tv) + r * Math.abs(c + s / tv));
    const round = Math.max(across, up);
    if (k < 0.001 || !at || !v.car) return round * ROOM.room;
    // opened up at a slot the car stands still (it turns only under a finger): the view goes from its round over to
    // holding just what shows of it now, from where it looks (a little towards the part)
    return round * ROOM.room + (pointsAt(v, at, th, tv) * ROOM.snug - round * ROOM.room) * k;
  };
  function step(v, dt, now) {
    for (const a of v.anims.slice()) {
      a.t += dt;
      const k = Math.min(1, a.t / a.secs);
      a.f(k);
      if (k >= 1) { v.anims.splice(v.anims.indexOf(a), 1); if (a.done) a.done(); }
    }
    const calm = reduceMotion.matches, free = now - v.touched > ROOM.idle * 1000;
    if (v.goal) {                   // easing to a slot's view
      const g = v.goal, e = 1 - Math.exp(-dt * ROOM.ease);
      let dy = g.yaw - v.yaw; dy -= TAU * Math.round(dy / TAU);
      v.yaw += dy * e; v.pitch += (g.pitch - v.pitch) * e; v.zoom += (g.zoom - v.zoom) * e;
      if (Math.abs(dy) < 0.002 && Math.abs(g.pitch - v.pitch) < 0.002 && Math.abs(g.zoom - v.zoom) < 0.002) v.goal = null;
    } else if (now - v.touched > 30 && (v.spin || v.tipV)) {   // let go of a flick: it goes on, slowing
      const keep = Math.pow(ROOM.flick, dt * 60);
      v.yaw += v.spin * dt; v.pitch = clamp(v.pitch + v.tipV * dt, v.tips[0], v.tips[1]);
      v.spin *= keep; v.tipV *= keep;
      if (Math.abs(v.spin) < 0.01) v.spin = 0;
      if (Math.abs(v.tipV) < 0.01) v.tipV = 0;
    } else if (free && !calm && !v.slot) v.yaw += ROOM.turn * dt * (v.fast || 1);
    if (v.fast) v.fast = Math.max(1, v.fast - dt * 9);   // the reveal's first fast spin dies down
    v.turn.rotation.y = v.yaw;
    v.turn.updateMatrixWorld(true);   // (where the middle is now it has turned)
    // the camera: up by the tip, at its distance, on what it looks at (the slot's part, or the middle)
    const want = v.slotAt || v.center || v.focus;
    v.focus.lerp(want, v.goal || v.slotAt ? 1 - Math.exp(-dt * ROOM.ease) : 1);
    const lookAt = v.focus.clone().applyMatrix4(v.hold.matrixWorld), d = fitAt(v, lookAt) * v.zoom;
    v.camera.position.set(lookAt.x, lookAt.y + Math.sin(v.pitch) * d, lookAt.z + Math.cos(v.pitch) * d);
    v.camera.lookAt(lookAt);
  }
  function draw(v) {
    const w = Math.round(v.canvas.clientWidth * Math.min(window.devicePixelRatio || 1, ROOM.dpr)), h = Math.round(v.canvas.clientHeight * Math.min(window.devicePixelRatio || 1, ROOM.dpr));
    if (!w || !h) return;
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
    const c = gl.domElement;
    if (c.width < w || c.height < h) gl.setSize(Math.max(w, c.width), Math.max(h, c.height), false);
    v.camera.aspect = w / h;
    v.camera.updateProjectionMatrix();
    v.scene.updateMatrixWorld();
    gl.setViewport(0, 0, w, h);
    gl.setScissor(0, 0, w, h);
    gl.setScissorTest(true);
    gl.clear();
    gl.render(v.scene, v.camera);
    v.ctx.clearRect(0, 0, w, h);
    v.ctx.drawImage(c, 0, c.height - h, w, h, 0, 0, w, h);
  }
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, roomLast ? (now - roomLast) / 1000 : 0);
    roomLast = now;
    let any = false;
    for (const v of [bayV, revV]) {
      if (!v || !v.on) continue;
      any = true;
      if (document.hidden || (v.away && !(frameEl || (frameEl = $('#frame'))).classList.contains('is-garage'))) continue;   // out of sight
      v.hold.updateMatrixWorld(true);
      step(v, dt, now);
      draw(v);
    }
    if (any) raf = requestAnimationFrame(loop);
    else roomLast = 0;
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };

  // A flash where a part goes in: a ring of light that grows and fades.
  let flashTex = null;
  function flash(v, at, size, hex) {
    if (!flashTex) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 20, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.9)'); g.addColorStop(0.7, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      flashTex = new T3.CanvasTexture(c);
    }
    const sp = new T3.Sprite(new T3.SpriteMaterial({ map: flashTex, color: col(hex || '#ffffff'), transparent: true, depthWrite: false, depthTest: false, blending: T3.AdditiveBlending }));
    sp.position.copy(at);
    v.hold.add(sp);
    anim(v, 0.55, (k) => { sp.scale.setScalar(size * (0.3 + 1.7 * easeOut(k))); sp.material.opacity = 1 - k; }, () => { v.hold.remove(sp); sp.material.dispose(); });
  }

  // The body: lifted off and see-through (k 0 to 1) while a slot with no lid over it is open.
  function ghost(car, k) {
    car.ghostK = k;
    car.shell.position.y = 0.024 * easeOut(k);
    for (const m of car.mats) {
      m.transparent = k > 0.001;
      m.opacity = 1 - 0.86 * k;
      m.depthWrite = k < 0.5;
    }
  }
  // The wheels off (k 0 to 1) and the car up on the lift, while the tyres are open.
  function wheelsOff(v, car, k) {
    const e = easeOut(k);
    car.lift.position.y = 0.014 * e;
    for (const c of car.corners) c.wheel.position.x = 0.024 * e;   // out from the hub (its corner is turned the right way on each side)
    if (v.pads) {
      v.pads.visible = k > 0.001;
      for (const p of v.pads.children) { const hh = 0.0095 + 0.014 * e; p.scale.y = hh; p.position.y = hh / 2; }
    }
  }
  // A lid up (k 0 to 1) on its hinge at the cabin's end of it, and its bay to see.
  function lidUp(b, k) {
    b.k = k;
    b.hinge.rotation.x = -b.end * BAY.turn * easeOut(k);
    for (const m of b.open) m.visible = k > 0.001;
  }
  function serviceK(v, k) {         // how open the car is at its slot
    const car = v.car, s = v.openSlot;
    v.openK = k;
    if (!car) return;
    const bay = s && car.bays[s === 'turbo' ? 'engine' : s];
    ghost(car, s && s !== 'tyres' && !bay ? k : 0);   // no lid there (a single-seater's nitro): the body lifts off and turns to glass
    for (const n in car.bays) lidUp(car.bays[n], car.bays[n] === bay ? k : 0);
    wheelsOff(v, car, s === 'tyres' ? k : 0);
    const e = easeOut(k);           // the part of the slot up on its hoist (out of its bay a little)
    if (car.engine) car.engine.position.y = car.at.engine.y + (s === 'engine' || s === 'turbo' ? (car.bays.engine ? 0.004 : 0.016) * e : 0);
    if (car.nitro) car.nitro.position.y = car.at.nitro.y + (s === 'nitro' ? (car.bays.nitro ? 0.008 : 0.018) * e : 0);
    shown(car);
  }
  const slotFocus = (car, s) => s === 'tyres' ? new T3.Vector3(0, 0.024, car.at.tyres.z * 0.4) : s === 'nitro' ? car.at.nitro.clone().add(new T3.Vector3(0, 0.022, 0)) : car.at.engine.clone().add(new T3.Vector3(0, 0.024, 0));
  function slotView(car, s) {       // where the view goes for a slot: from the end it is at, a little from above
    const end = s === 'tyres' ? 1 : (s === 'nitro' ? car.at.nitro.z : car.at.engine.z) > 0 ? 1 : -1;
    return s === 'tyres' ? { yaw: -1.2, pitch: 0.26, zoom: 1 } : { yaw: end > 0 ? -0.6 : Math.PI + 0.6, pitch: end > 0 ? 0.72 : 1, zoom: 1 };   // (at the tail: more from above, over its wing; the car whole in the view: fitAt)
  }

  const room = {
    onPick: null,
    // The garage's canvas (none: it stops), and the car to put on it: { kind, hex, tier, engine, turbo, tyres, nitro, slot }.
    bay(canvas, st) {
      if (!canvas) { if (bayV) bayV.on = false; return true; }
      if (!room3d()) return false;
      const v = bayView(canvas), was = v.car, same = was && was.kind === st.kind;
      v.on = true;
      if (same && v.hex === st.hex && v.tier === st.tier) {   // the same car: only what is fitted may have changed
        for (const s of ['engine', 'turbo', 'nitro', 'tyres']) if (was.parts[s] !== st[s]) setPart(was, s, st[s]);
        wake();
        return true;
      }
      if (was) { v.hold.remove(was.root); for (const m of was.mats) m.dispose(); }
      if (v.pads) { v.hold.remove(v.pads); v.pads = null; }
      const car = v.car = buildCar(st);
      v.hex = st.hex; v.tier = st.tier;
      v.hold.add(car.root);
      v.pads = liftPads(car);
      v.hold.add(v.pads);
      v.openSlot = null; v.slotAt = null; v.slot = null;
      serviceK(v, 0);
      roundOf(v, car.root);
      const bb = new T3.Box3().setFromObject(car.root);   // its shadow where the tyres touch, as big as it is
      v.table.userData.blob.scale.set((bb.max.x - bb.min.x) * 1.3, (bb.max.z - bb.min.z) * 1.12, 1);
      if (was && !same) {          // another car: it rolls on from behind, its wheels turning
        anim(v, ROOM.rollIn, (k) => { const e = easeOut(k); car.root.position.z = -0.22 * (1 - e); for (const c of car.corners) c.wheel.rotation.x = -(1 - e) * 0.22 / c.r; });
      }
      if (st.slot) room.service(st.slot);
      wake();
      return true;
    },
    // Open the car up at a slot ('engine', 'turbo', 'nitro', 'tyres'), or close it (null).
    service(s) {
      const v = bayV;
      if (!v || !v.car) return;
      const from = v.openK || 0, shut = () => anim(v, ROOM.open * from, (k) => serviceK(v, from * (1 - k)));
      v.slot = s;
      if (v.openSlot && v.openSlot !== s && from > 0) {   // another slot: close the one open, then open this
        const was = v.openSlot;
        anim(v, ROOM.open * 0.6 * from, (k) => { v.openSlot = was; serviceK(v, from * (1 - k)); }, () => { v.openSlot = s; if (s) anim(v, ROOM.open, (k) => serviceK(v, k)); });
      } else if (s) { v.openSlot = s; anim(v, ROOM.open * (1 - from), (k) => serviceK(v, from + (1 - from) * k)); }
      else if (v.openSlot) shut();
      v.slotAt = s ? (v.center ? v.center.clone().lerp(slotFocus(v.car, s), ROOM.lean) : slotFocus(v.car, s)) : null;
      v.goal = s ? slotView(v.car, s) : { yaw: v.yaw, pitch: 0.32, zoom: 1 };
      wake();
    },
    // Swap what is in a slot: the old part goes up and away, the new one drops in, with a flash in its tier's colour.
    swap(s, model, hex) {
      const v = bayV, car = v && v.car;
      if (!car || !PARTS) return;
      const old = setPart(car, s, model);
      const gone = (g, f) => { if (!g) return; const p0 = g.position.clone(), s0 = g.scale.x; const host = g.parent || (f && f.parent); g.userData.away = true; if (!g.parent && host) host.add(g); anim(v, ROOM.swap * 0.6, (k) => { g.position.set(p0.x, p0.y + 0.05 * k * k, p0.z); g.scale.setScalar(s0 * (1 - k)); }, () => { if (g.parent) g.parent.remove(g); }); };
      if (s === 'tyres') {
        car.corners.forEach((c, i) => {
          for (const o of old[i]) { c.corner.add(o); o.userData.away = true; o.position.x = c.wheel.position.x; anim(v, ROOM.swap * 0.6, (k) => { o.position.x = c.wheel.position.x + 0.05 * k; o.scale.setScalar(1 - k); }, () => c.corner.remove(o)); }
          for (const n of c.wheel.children) { n.userData.away = true; anim(v, ROOM.swap, (k) => { n.position.x = 0.05 * (1 - easeOut(k)); n.rotation.x = (1 - k) * 4; }, () => { n.userData.away = false; }); }
        });
        flash(v, car.at.tyres.clone().add(new T3.Vector3(0, 0.01, 0)), 0.09, hex);
      } else {
        const now = s === 'engine' ? car.engine : s === 'turbo' ? car.turbo : car.nitro;
        if (old) { (s === 'turbo' ? (car.engine || car.inside) : car.inside).add(old); gone(old); }
        if (now) { const y0 = now.position.y; now.userData.away = true; anim(v, ROOM.swap, (k) => { now.position.y = y0 + 0.06 * (1 - easeBack(k)); }, () => { now.userData.away = false; }); }
        flash(v, (s === 'nitro' ? car.at.nitro : car.at.engine).clone().add(new T3.Vector3(0, 0.03, 0)), 0.07, hex);
        serviceK(v, v.openK || 0);
      }
      wake();
    },
    turn(dYaw, dTip) { const v = bayV; if (!v) return; v.goal = null; v.yaw += dYaw; v.pitch = clamp(v.pitch + dTip, v.tips[0], v.tips[1]); v.touched = performance.now(); wake(); },
    // The reveal: the thing rolled, on its own canvas, floating in its tier's light, turning fast as it lands then
    // slowly, for a finger to turn (none: it stops). False where there is no 3D for it.
    reveal(canvas, it) {
      if (!canvas) { if (revV) { revV.on = false; if (revV.thing) { revV.hold.remove(revV.thing); revV.thing = null; } } return true; }
      if (!it || !room3d() || !PARTS) return false;
      if (!revV || revV.canvas !== canvas) revV = makeView(canvas, { free: true, yaw: 0.6, pitch: 0.28 });
      const v = revV;
      if (v.thing) v.hold.remove(v.thing);
      v.thing = thingOf(it);
      v.hold.add(v.thing);
      v.rim.color.set(tierHex(tierOf(it.n))).convertSRGBToLinear();
      v.rim.intensity = 1.6;
      v.yaw = 0.6; v.pitch = 0.28; v.zoom = 1; v.spin = v.tipV = 0; v.goal = null; v.touched = performance.now() - ROOM.idle * 1000; v.fast = 14;
      fitTo(v, v.thing, 0.92);
      v.on = true;
      anim(v, ROOM.slam, (k) => { v.thing.scale.setScalar(0.25 + 0.75 * easeBack(k)); });
      wake();
      return true;
    },
    // A picture of a thing (an id of DICE_ITEM, a car's kind, or stock_engine / stock_tyres), px square, as a data URL: for the pictures made once, offline.
    // Seen from its right-hand side, so every picture faces right like the cars drawn for the bag.
    snap(id, px = 384) {
      if (!room3d() || !PARTS) return null;
      const it = DICE_ITEM[id] || (id === 'stock_engine' ? { slot: 'engine', model: 'i4' } : id === 'stock_tyres' ? { slot: 'tyres', model: 'stock' } : { slot: 'car', id, hex: paint.hex, n: 1 });
      const c = document.createElement('canvas'); c.width = c.height = px;
      const v = makeView(c, { yaw: it.slot === 'car' ? 0.7 : it.slot === 'tyres' ? 0.55 : 0.62, pitch: it.slot === 'car' ? 0.3 : 0.42 });
      v.thing = thingOf(it);
      v.hold.add(v.thing);
      v.scene.updateMatrixWorld(true);
      fitTo(v, v.thing, it.slot === 'car' ? 0.86 : 0.8);
      v.focus.copy(v.center);
      v.touched = performance.now();
      v.canvas = { clientWidth: px, clientHeight: px, width: px, height: px };
      v.ctx = c.getContext('2d');
      step(v, 0, performance.now());
      draw(v);
      return c.toDataURL('image/png');
    },
    state() {                       // for tests
      const v = bayV, car = v && v.car;
      return { on: !!(v && v.on), kind: car && car.kind, parts: car ? Object.assign({}, car.parts) : null, slot: v && v.slot, open: v ? +(v.openK || 0).toFixed(2) : 0, yaw: v ? +v.yaw.toFixed(2) : 0, pitch: v ? +v.pitch.toFixed(2) : 0, anims: v ? v.anims.length : 0,
        reveal: !!(revV && revV.on), gl: !!gl, round: v && v.round ? { r: +v.round.r.toFixed(4), h: +v.round.h.toFixed(4) } : null };
    }
  };
  // The thing a roll gave, alone: a car (closed up, on sport wheels, in its colour and finish) or a part.
  function thingOf(it) {
    const g = new T3.Group();
    if (it.slot === 'car') {
      const car = buildCar({ kind: it.id, hex: it.hex || paint.hex, tier: tierOf(it.n), engine: null, turbo: null, nitro: null, tyres: 'sport' }, true);
      g.add(car.root);
      g.userData.mats = car.mats;
    } else if (it.slot === 'engine') g.add(engineOf(it.model));
    else if (it.slot === 'turbo') {   // on no engine, a twin's (a quad's) turbos stand together, two side by side (two by two), so the set reads at a glance
      const n = it.model === 'twin' ? 2 : it.model === 'quad' ? 4 : 1;
      if (n === 1) g.add(turboOf(it.model, null));
      else for (let i = 0; i < n; i++) {
        const t = turboOf('single', null);
        t.scale.setScalar(n === 2 ? 0.8 : 0.62);
        t.position.set((i % 2 ? 1 : -1) * (n === 2 ? 0.0045 : 0.0032), 0, n === 2 ? 0 : i < 2 ? 0.0036 : -0.0036);
        if (n === 4) t.traverse((m) => { if (m.isMesh && m.material === pMat('alu')) m.material = pMat('gold'); });   // the quad's in gold
        g.add(t);
      }
    }
    else if (it.slot === 'nitro') g.add(nitroOf(it.model));
    else {                          // a wheel standing up, its face to the front, its brake in it
      const w = new T3.Group();
      w.add(wheelPart(it.model, 0.0125, 0.013), brakePart(0.0125));
      w.rotation.y = -Math.PI / 2;
      w.position.y = 0.0125;
      g.add(w);
    }
    return g;
  }
