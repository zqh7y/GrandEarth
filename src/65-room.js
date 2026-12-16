  /* ---------- the showroom: the garage's lift and the big reveal, in 3D on canvases of their own ----------
     One more renderer, on a canvas off the page, made the first time it is needed; each picture it makes is copied
     onto the canvas it is for (the garage's, the reveal's), so one graphics context serves both. On each the thing
     stands in a white room, on its shadow (the garage), or floats in its tier's light (the reveal), lit as in a studio, its paint and
     metal mirroring soft boxes; it turns slowly by itself till a finger turns it: drag sideways to turn it round, up
     and down to tip it, pinch (or the wheel) to come closer; a flick keeps it turning a moment.
     In the garage the car you drive stands with what is fitted inside it: its engine (and the turbo or blower bolted
     on), its nitro, its wheels on their brakes. Open a slot (service) and the car opens up there: for the engine, the
     turbo and the nitro the body lifts off and turns to glass and the part rises on its hoist; for the tyres the car
     goes up on the lift and the wheels come off. A part swapped (swap) goes up and away and the new one drops in, with
     a flash; another car (bay) rolls in. A tap on the car opens the slot under the finger (onPick). */
  const ROOM = {
    fov: 26, dpr: 2, idle: 2.5, turn: 0.4, drag: 0.011, flick: 0.9, tip: [-0.3, 1.2], tipFree: [-1.25, 1.25], zoom: [0.55, 1.5],
    open: 0.65, swap: 0.6, ease: 4, scale: 1.1, rollIn: 0.9, slam: 0.7
  };
  // idle: s untouched before it turns by itself, at `turn` rad/s; drag: rad a px; flick: how much of a flick's turn is
  // left after 1/60 s; tip: how far down and up it tips (rad; the reveal's, tipFree); zoom: closest and furthest, as a
  // share of what fits; open: s to open up at a slot; swap: s a part takes to go and come; ease: how fast the view goes
  // to a slot it opens; scale: the parts' size in the car; rollIn: s another car takes to roll on; slam: s the reveal's
  // thing takes to come in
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

  // ---------- the car on the lift ----------
  // The car you drive, built from its model (carKind) with paint of its own, every material its own copy (so it can
  // turn to glass here and nowhere else), on its springs over wheels and brakes from the parts, the engine and the
  // nitro inside. car: { root, lift, shell, inside, engine, turbo, nitro, corners, front, mats, at }.
  function buildCar(st) {
    const K = carKind(st.kind), M = Object.assign(carMats(), K.mats), f = DICE.finish[st.tier] || DICE.finish[0];
    const root = new T3.Group(), lift = new T3.Group(), shell = new T3.Group(), inside = new T3.Group();
    root.add(lift); lift.add(shell, inside);
    const paintM = new T3.MeshPhysicalMaterial({ color: col(st.hex), roughness: f.rough, metalness: f.metal, clearcoat: 1, clearcoatRoughness: 0.07 });
    paintM.emissive.copy(paintM.color).multiplyScalar(f.glow || 0);
    const mats = [paintM];
    const put = (shape, m, into = shell) => { const mesh = new T3.Mesh(shape, m); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.slot = 'body'; into.add(mesh); return mesh; };
    put(K.paint, paintM);
    for (const k in M) if (K[k]) { const m = M[k].clone(); mats.push(m); put(K[k], m); }
    if (K.pop) for (const sd of [1, -1]) {   // the rotary's lamps, folded down
      const hinge = new T3.Group();
      hinge.position.set(sd * K.pop.at[0], K.pop.at[1], K.pop.at[2]);
      hinge.rotation.x = K.pop.tilt;
      shell.add(hinge);
      put(K.pop.lid, paintM, hinge);
    }
    const axles = K.axles || K.wheels.map((z) => [z, WHEEL.r, WHEEL.w, K.track]), front = FRONT_ENGINE.has(st.kind);
    const zf = Math.max(...axles.map((a) => a[0])), zr = Math.min(...axles.map((a) => a[0]));
    const at = { engine: new T3.Vector3(0, 0.0075, front ? zf - 0.003 : zr + 0.019), nitro: new T3.Vector3(0, 0.009, front ? zr - 0.009 : zf + 0.004), tyres: new T3.Vector3(0, 0.014, zf), front };
    const car = { root, lift, shell, inside, engine: null, turbo: null, nitro: null, corners: [], front, mats, at, kind: st.kind, parts: {} };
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
  const fitAt = (v) => {            // the distance: the narrower of the view's two angles holds it all
    const vh = ROOM.fov * Math.PI / 360, a = v.canvas.clientWidth / Math.max(1, v.canvas.clientHeight);
    return v.fitR / Math.sin(Math.min(vh, Math.atan(Math.tan(vh) * a)));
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
    const lookAt = v.focus.clone().applyMatrix4(v.hold.matrixWorld), d = fitAt(v) * v.zoom;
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

  // The body: lifted off and see-through (k 0 to 1) while the engine, turbo or nitro is open.
  function ghost(car, k) {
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
  function serviceK(v, k) {         // how open the car is at its slot
    const car = v.car, s = v.openSlot;
    v.openK = k;
    if (!car) return;
    ghost(car, s && s !== 'tyres' ? k : 0);
    wheelsOff(v, car, s === 'tyres' ? k : 0);
    const e = easeOut(k);           // the part of the slot up on its hoist
    if (car.engine) car.engine.position.y = car.at.engine.y + (s === 'engine' || s === 'turbo' ? 0.016 * e : 0);
    if (car.nitro) car.nitro.position.y = car.at.nitro.y + (s === 'nitro' ? 0.018 * e : 0);
  }
  const slotFocus = (car, s) => s === 'tyres' ? new T3.Vector3(0, 0.024, car.at.tyres.z * 0.4) : s === 'nitro' ? car.at.nitro.clone().add(new T3.Vector3(0, 0.022, 0)) : car.at.engine.clone().add(new T3.Vector3(0, 0.024, 0));
  function slotView(car, s) {       // where the view goes for a slot: from the end it is at, a little from above
    const end = s === 'tyres' ? 1 : (s === 'nitro' ? car.at.nitro.z : car.at.engine.z) > 0 ? 1 : -1;
    return s === 'tyres' ? { yaw: -1.2, pitch: 0.26, zoom: 0.96 } : { yaw: end > 0 ? -0.6 : Math.PI + 0.6, pitch: 0.72, zoom: 0.86 };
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
      fitTo(v, car.root, 1.02);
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
      v.slotAt = s ? slotFocus(v.car, s) : null;
      v.goal = s ? slotView(v.car, s) : { yaw: v.yaw, pitch: 0.32, zoom: 1 };
      wake();
    },
    // Swap what is in a slot: the old part goes up and away, the new one drops in, with a flash in its tier's colour.
    swap(s, model, hex) {
      const v = bayV, car = v && v.car;
      if (!car || !PARTS) return;
      const old = setPart(car, s, model);
      const gone = (g, f) => { if (!g) return; const p0 = g.position.clone(), s0 = g.scale.x; const host = g.parent || (f && f.parent); if (!g.parent && host) host.add(g); anim(v, ROOM.swap * 0.6, (k) => { g.position.set(p0.x, p0.y + 0.05 * k * k, p0.z); g.scale.setScalar(s0 * (1 - k)); }, () => { if (g.parent) g.parent.remove(g); }); };
      if (s === 'tyres') {
        car.corners.forEach((c, i) => {
          for (const o of old[i]) { c.corner.add(o); o.position.x = c.wheel.position.x; anim(v, ROOM.swap * 0.6, (k) => { o.position.x = c.wheel.position.x + 0.05 * k; o.scale.setScalar(1 - k); }, () => c.corner.remove(o)); }
          for (const n of c.wheel.children) anim(v, ROOM.swap, (k) => { n.position.x = 0.05 * (1 - easeOut(k)); n.rotation.x = (1 - k) * 4; });
        });
        flash(v, car.at.tyres.clone().add(new T3.Vector3(0, 0.01, 0)), 0.09, hex);
      } else {
        const now = s === 'engine' ? car.engine : s === 'turbo' ? car.turbo : car.nitro;
        if (old) { (s === 'turbo' ? (car.engine || car.inside) : car.inside).add(old); gone(old); }
        if (now) { const y0 = now.position.y; anim(v, ROOM.swap, (k) => { now.position.y = y0 + 0.06 * (1 - easeBack(k)); }); }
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
    snap(id, px = 384) {
      if (!room3d() || !PARTS) return null;
      const it = DICE_ITEM[id] || (id === 'stock_engine' ? { slot: 'engine', model: 'i4' } : id === 'stock_tyres' ? { slot: 'tyres', model: 'stock' } : { slot: 'car', id, hex: paint.hex, n: 1 });
      const c = document.createElement('canvas'); c.width = c.height = px;
      const v = makeView(c, { yaw: it.slot === 'car' ? -0.7 : it.slot === 'tyres' ? -0.55 : -0.62, pitch: it.slot === 'car' ? 0.3 : 0.42 });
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
        reveal: !!(revV && revV.on), gl: !!gl };
    }
  };
  // The thing a roll gave, alone: a car (closed up, on sport wheels, in its colour and finish) or a part.
  function thingOf(it) {
    const g = new T3.Group();
    if (it.slot === 'car') {
      const car = buildCar({ kind: it.id, hex: it.hex || paint.hex, tier: tierOf(it.n), engine: null, turbo: null, nitro: null, tyres: 'sport' });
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
