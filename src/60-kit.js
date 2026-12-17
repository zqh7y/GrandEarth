/* ---------- the 3D view ---------- */
function initView() {
  const T3 = window.THREE;
  if (!T3) return null;
  let renderer;
  try { renderer = new T3.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { return null; }
  const qHeld = store.get('qualityHeld', null);   // a step chosen in the settings, held (null: auto)
  let qLevel = clamp('quality' in DEV ? Math.round(+DEV.quality) || 0 : qHeld != null ? qHeld : store.get('quality', 0) - 1, 0, QUALITY.steps.length - 1);   // see QUALITY
  let DPR = Math.min(window.devicePixelRatio || 1, QUALITY.steps[qLevel].dpr);
  renderer.setPixelRatio(DPR);
  renderer.outputEncoding = T3.sRGBEncoding;
  renderer.debug.checkShaderErrors = 'debug' in DEV;   // asking after each shader holds the start up while the GPU works; only in tests
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T3.PCFSoftShadowMap;
  renderer.setClearAlpha(0);

  const FOV = 24, EL = 11 * Math.PI / 180, TILT = 24 * Math.PI / 180;
  const U = parseFloat(getComputedStyle(stage).getPropertyValue('--u')) || 4;   // the page's spacing base, in px
  const scene = new T3.Scene();
  const camera = new T3.PerspectiveCamera(FOV, 9 / 16, 1, 40);
  const col = (hex) => new T3.Color(hex).convertSRGBToLinear();
  const WHITE = new T3.Color(1, 1, 1);         // a copy coloured white looks as its model does
  const rgb = (hex) => { const c = new T3.Color(hex); return [c.r, c.g, c.b]; };
  const lin = (hex) => { const c = col(hex); return [c.r, c.g, c.b]; };
  const v3 = (a) => new T3.Vector3(a[0], a[1], a[2]);

  const hemi = new T3.HemisphereLight(col(SCENE.skyLight), col(SCENE.nightLight), 0.55);   // turned to the sun each frame: day light on its side, night light on the other
  scene.add(hemi);
  const hemiDay = hemi.intensity;
  const sun = new T3.DirectionalLight(col(SCENE.sunLight), 0.7);
  sun.position.set(-2.6, 3.8, 3.4);
  sun.castShadow = QUALITY.steps[qLevel].shadow > 0;
  sun.shadow.mapSize.setScalar(QUALITY.steps[qLevel].shadow || 1024);
  Object.assign(sun.shadow.camera, { left: -1.7 * R, right: 1.7 * R, top: 1.7 * R, bottom: -1.7 * R, near: 1, far: 12 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.012;
  scene.add(sun);

  // Soft shadow on the floor, so the planet floats, and a glow of sky colour around it.
  const disc = (stops) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    stops.forEach(([at, colour]) => g.addColorStop(at, colour));
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const map = new T3.CanvasTexture(c);
    map.encoding = T3.sRGBEncoding;
    return map;
  };
  const blob = new T3.Mesh(new T3.PlaneGeometry(2.3 * R, 2.3 * R), new T3.MeshBasicMaterial({
    map: disc([[0, 'rgba(' + SCENE.floorShadow + ',0.26)'], [0.5, 'rgba(' + SCENE.floorShadow + ',0.09)'], [1, 'rgba(' + SCENE.floorShadow + ',0)']]),
    transparent: true, depthWrite: false
  }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = -1.2 * R;
  scene.add(blob);
  const halo = new T3.Mesh(new T3.PlaneGeometry(2.7 * R, 2.7 * R), new T3.MeshBasicMaterial({
    map: disc([[0, 'rgba(' + SCENE.halo + ',0.6)'], [0.74, 'rgba(' + SCENE.halo + ',0.55)'], [1, 'rgba(' + SCENE.halo + ',0)']]),
    transparent: true, depthWrite: false
  }));
  scene.add(halo);

  const std = (hex, extra) => new T3.MeshStandardMaterial(Object.assign({ color: col(hex), roughness: 0.95, metalness: 0 }, extra));

  // Two things painted by the graphics card: a glow in the sky's colour along the planet's edge,
  // and, on the sea, foam that laps at the shore, a wave ring that rolls out, and ripples that catch the sun.
  const rimColor = { value: new T3.Color() }, seaTime = { value: 0 }, foamColor = { value: col(SCENE.foam) };
  const tones = {};                                // the planet's own colours, handed to the graphics card
  for (const key of ['uSand', 'uLandA', 'uLandB', 'uRock', 'uSnow', 'uShallow', 'uDeep', 'uJLandA', 'uJLandB']) tones[key] = { value: new T3.Color() };
  tones.uRockAt = { value: 0 }; tones.uSnowAt = { value: 0 };
  const GROUND = [
    // vField: x = level (above 0 is land), y = height, z = patch noise, w = mottling; vArea: how Japanese the land is
    'float patchy = smoothstep(-0.2, 0.2, vField.z);',
    'vec3 ground = mix(mix(uLandA, uLandB, patchy), mix(uJLandA, uJLandB, patchy), smoothstep(0.3, 0.7, vArea));',
    'ground = mix(uSand, ground, smoothstep(0.04, 0.06, vField.x));',
    'ground = mix(ground, uRock, smoothstep(uRockAt, uRockAt + 0.012, vField.y));',
    'ground = mix(ground, uSnow, smoothstep(uSnowAt, uSnowAt + 0.006, vField.y));',
    'float dry = smoothstep(' + (SEA - 0.003).toFixed(4) + ', ' + (SEA + 0.005).toFixed(4) + ', vField.y);',
    'diffuseColor.rgb = ground * vField.w * (0.8 + 0.2 * dry);'
  ].join('\n');
  const SEA_FOAM = [
    'diffuseColor.rgb = mix(uShallow, uDeep, smoothstep(0.0, 0.034, vDepth));',
    'float wob = sin(vObj.x * 31.0 + uTime * 1.3) * sin(vObj.y * 27.0 - uTime * 1.1) + 0.5 * sin(vObj.z * 29.0 + uTime * 0.9);',
    'float sd = vDepth / ' + FOAM.toFixed(4) + ' + wob * 0.07;',
    'float wash = clamp(vSurge, 0.0, 1.0) * 0.9;',                       // a surge pushes the foam up the beach
    'float shoreLine = 1.0 - smoothstep(0.14 + wash, 0.26 + wash, sd);',
    'float ringAt = fract(uTime * 0.2);',
    'float ring = (1.0 - ringAt) * (1.0 - smoothstep(0.0, 0.08, abs(sd - (0.3 + ringAt * 0.7))));',
    'float crest = smoothstep(0.6, 0.98, vCrest) * 0.2 + smoothstep(0.3, 0.85, vSurge) * 0.8;',
    'diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, clamp(max(max(shoreLine, ring * 0.75), crest), 0.0, 1.0));'
  ].join('\n');
  const SEA_RIPPLE = 'normal = normalize(normal + 0.025 * vec3(sin(vObj.y * 150.0 + uTime * 2.1), sin(vObj.z * 138.0 - uTime * 1.8), sin(vObj.x * 144.0 + uTime * 2.3)));';
  // The swell: three trains of waves, calmer in the shallows, and now and then a surge that rolls out from a point far out
  // and washes up the beaches. The boats ride the same waves (swellAt, surgeHeight).
  const WAVES = [[[0.6, 0.2, 0.77], 68, 1.5, 0.0016], [[-0.5, 0.8, 0.33], 98, 2.0, 0.0011], [[0.1, -0.6, 0.8], 134, 2.6, 0.0007]].map(([d, kk, w, a]) => [norm(d), kk, w, a]);
  const SWELL = WAVES.reduce((s, x) => s + x[3], 0);
  const surgeFrom = { value: new T3.Vector4(0, 1, 0, -1000) };          // where the surge set out from (xyz), and when (w)
  const swellAt = (p, t) => { let h = 0; for (const [d, kk, w, a] of WAVES) h += a * Math.sin(kk * (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) - w * t); return h; };
  const calmAt = (depth) => 0.3 + 0.7 * smooth(0.0015, 0.024, depth);
  function surgeHeight(p, t) {
    const s = surgeFrom.value, front = (t - s.w) * LIFE.surge.speed;
    if (front < 0 || front > 1.4) return 0;
    const x = (Math.acos(clamp(p[0] * s.x + p[1] * s.y + p[2] * s.z, -1, 1)) - front) / LIFE.surge.width;
    return LIFE.surge.height * Math.exp(-x * x) * smooth(0, LIFE.surge.rise, front) * (1 - smooth(LIFE.surge.fade[0], LIFE.surge.fade[1], front));
  }
  const f4 = (x) => x.toFixed(4), v3s = (d) => 'vec3(' + d.map(f4).join(', ') + ')';
  const SURGE_UP = 'step(0.0, front) * smoothstep(0.0, ' + f4(LIFE.surge.rise) + ', front) * (1.0 - smoothstep(' + f4(LIFE.surge.fade[0]) + ', ' + f4(LIFE.surge.fade[1]) + ', front))';
  const SEA_WAVES = [
    'uniform float uTime;', 'uniform vec4 uSurge;', 'varying float vSurge;', 'varying float vCrest;',
    'float swellAt(vec3 p, float t) { return ' + WAVES.map(([d, kk, w, a]) => f4(a) + ' * sin(' + kk.toFixed(1) + ' * dot(p, ' + v3s(d) + ') - ' + w.toFixed(2) + ' * t)').join(' + ') + '; }',
    'float surgeAt(vec3 p, float t) {',
    '  float front = (t - uSurge.w) * ' + f4(LIFE.surge.speed) + ';',
    '  float x = (acos(clamp(dot(p, uSurge.xyz), -1.0, 1.0)) - front) / ' + f4(LIFE.surge.width) + ';',
    '  return ' + f4(LIFE.surge.height) + ' * exp(-x * x) * ' + SURGE_UP + ';',
    '}',
    'float seaAt(vec3 p, float calm) { return swellAt(p, uTime) * calm + surgeAt(p, uTime); }'
  ].join('\n');
  // The slope of the waves, worked out for each pixel (from the same waves as SEA_WAVES), so the light on them is smooth.
  const SEA_SLOPE = [
    '{',
    '  vec3 sd = normalize(vObj), g = vec3(0.0);',
    '  float calm = 0.3 + 0.7 * smoothstep(0.0015, 0.024, vDepth);',
    WAVES.map(([d, kk, w, a]) => '  g += ' + v3s(d) + ' * ' + f4(a * kk) + ' * cos(' + kk.toFixed(1) + ' * dot(sd, ' + v3s(d) + ') - ' + w.toFixed(2) + ' * uTime) * calm;').join('\n'),
    '  float front = (uTime - uSurge.w) * ' + f4(LIFE.surge.speed) + ', c = clamp(dot(sd, uSurge.xyz), -0.9999, 0.9999);',
    '  float x = (acos(c) - front) / ' + f4(LIFE.surge.width) + ';',
    '  float dh = ' + f4(LIFE.surge.height) + ' * exp(-x * x) * (-2.0 * x / ' + f4(LIFE.surge.width) + ') * ' + SURGE_UP + ';',
    '  g += uSurge.xyz * (-dh / sqrt(1.0 - c * c));',
    '  float tx = floodPast(sd), tw = floodWide(tx);',
    '  g += uMorph.xyz * (uFloodHigh * exp(-tx * tx / tw) * 2.0 * tx / tw);',
    '  g *= ' + f4(1 / R) + ';',                                   // height per radian, over the radius: height per unit of the surface
    '  g -= sd * dot(g, sd);',
    '  normal = normalize(normalMatrix * normalize(sd - g * step(0.0, vDepth)));',
    '}'
  ].join('\n');
  const SEA_LIFT = [
    'vec3 seaDir = normalize(position);',
    'float seaCalm = 0.3 + 0.7 * smoothstep(0.0015, 0.024, aDepth), seaSwell = swellAt(seaDir, uTime) * seaCalm, seaSurge = surgeAt(seaDir, uTime);',
    'transformed += seaDir * (seaSwell + seaSurge) * step(0.0, aDepth);',
    'vSurge = seaSurge / ' + f4(LIFE.surge.height) + ';',
    'vCrest = seaSwell / ' + f4(SWELL) + ';',
    'float seaTsu = floodWave(seaDir);',
    'transformed += seaDir * seaTsu;',
    'float seaTop = seaTsu / max(uFloodHigh, 0.0001);',
    'vSurge = max(vSurge, seaTop * seaTop * seaTop);'                     // white only along the crest
  ].join('\n');
  // The country turning, on the first screen: a front sweeps the planet along uMorph.xyz, at uMorph.w along it (from
  // the far side, -1, to the near, 1). Each piece marked going (aSide 1) shrinks into its foot as the front passes it,
  // each marked coming (2) grows from its foot just after, one marked 3 waits, hidden, for the end, and the rest (0)
  // stay as they are; the land takes the other country's colours (uMorphTo) as the front goes over it.
  const morphAt = { value: new T3.Vector4(0, 1, 0, -9) }, morphTo = { value: 0 };
  // The sea coming in over the land, or going back (OCEAN), on the same front (uMorph): while uFloodOn is 1, the land
  // goes from where it was (aWas) to where it is now as the front passes, and the road and its bridges go with it;
  // uFloodHigh is the height of the tsunami that rides the front, steep ahead of it and long behind.
  const floodOn = { value: 0 }, floodHigh = { value: 0 };
  const f6 = (x) => x.toFixed(6);
  const FLOOD_K = (morph) => [
    morph ? 'uniform vec4 uMorph;' : '', 'uniform float uFloodOn;', 'uniform float uFloodHigh;',
    'float floodPast(vec3 p) { return uMorph.w - dot(normalize(p), uMorph.xyz); }',
    'float floodDone(vec3 p) { return uFloodOn > 0.5 ? smoothstep(0.0, ' + f4(OCEAN.sink) + ', floodPast(p)) : 1.0; }',
    'float floodWide(float x) { return x < 0.0 ? ' + f6(OCEAN.ahead * OCEAN.ahead) + ' : ' + f6(OCEAN.behind * OCEAN.behind) + '; }',
    'float floodWave(vec3 p) { float x = floodPast(p); return uFloodHigh * exp(-x * x / floodWide(x)); }'
  ].join('\n');
  const MORPH_K = [
    'uniform vec4 uMorph;',
    'float morphPast(vec3 foot) {',
    '  vec3 f = normalize(foot);',
    '  return (uMorph.w - dot(f, uMorph.xyz)) / ' + f4(MORPH.width) + ' + (fract(sin(dot(f, vec3(12.9898, 78.233, 37.719))) * 43758.5453) - 0.5) * ' + f4(MORPH.ragged) + ';',
    '}',
    'float morphSize(vec3 foot, float side) {',
    '  if (side < 0.5) return 1.0;',
    '  if (side > 2.5) return 0.0001;',
    '  float k = morphPast(foot);',
    '  if (side < 1.5) { float g = clamp(k, 0.0, 1.0); return max(0.0001, 1.0 - g * g * (3.0 - 2.0 * g)); }',
    '  float g = clamp(k - 1.0, 0.0, 1.0) - 1.0;',
    '  return max(0.0001, 1.0 + 2.6 * g * g * g + 1.6 * g * g);',
    '}'
  ].join('\n');
  function lit(material, isSea) {
    material.customProgramCacheKey = () => (isSea ? 'pebble-sea' : 'pebble-land');
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, tones, { uRim: rimColor, uTime: seaTime, uFoam: foamColor, uSurge: surgeFrom, uMorph: morphAt, uMorphTo: morphTo, uFloodOn: floodOn, uFloodHigh: floodHigh });
      const given = isSea ? 'attribute float aDepth;\nvarying float vDepth;\nvarying vec3 vObj;\n' + SEA_WAVES + '\n' + FLOOD_K(true) : 'attribute vec4 aField;\nattribute float aArea;\nvarying vec4 vField;\nvarying float vArea;\nuniform float uMorphTo;\n' + MORPH_K;
      const taken = isSea
        ? 'uniform float uTime;\nuniform vec4 uSurge;\nuniform mat3 normalMatrix;\nuniform vec3 uFoam;\nuniform vec3 uShallow;\nuniform vec3 uDeep;\nvarying float vDepth;\nvarying vec3 vObj;\nvarying float vSurge;\nvarying float vCrest;\n' + FLOOD_K(true)
        : 'uniform vec3 uSand;\nuniform vec3 uLandA;\nuniform vec3 uLandB;\nuniform vec3 uRock;\nuniform vec3 uSnow;\nuniform float uRockAt;\nuniform float uSnowAt;\nuniform vec3 uJLandA;\nuniform vec3 uJLandB;\nvarying vec4 vField;\nvarying float vArea;';
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBall;\n' + given)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = normalize(normalMatrix * normalize(position));\n' + (isSea ? 'vDepth = aDepth;\nvObj = position;\n' + SEA_LIFT : 'vField = aField;\nvArea = mix(aArea, uMorphTo, smoothstep(0.0, 1.0, morphPast(position) - 0.5));'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nvarying vec3 vBall;\n' + taken)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (isSea ? SEA_FOAM : GROUND))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (isSea ? SEA_SLOPE + '\n' + SEA_RIPPLE : ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim = pow(1.0 - clamp(dot(normalize(vBall), normalize(vViewPosition)), 0.0, 1.0), 3.0);\ntotalEmissiveRadiance += uRim * rim * 0.4;');
    };
    return material;
  }

  // The wind: trees lean with it, each in its own time, and flags flutter.
  function blown(material, key, code) {
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = seaTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code);
    };
    return material;
  }
  const SWAY = [
    'vec3 rooted = instanceMatrix[3].xyz;',
    'float gust = rooted.x * 9.0 + rooted.y * 7.0 + rooted.z * 5.0;',
    'float front = 0.5 + 0.5 * sin(dot(rooted, vec3(4.1, 2.3, 3.2)) - uTime * 1.25);',       // gusts that roll across the land
    'float lean = (sin(uTime * 1.9 + gust) * 0.6 + sin(uTime * 3.1 + gust * 1.7) * 0.3) * (0.55 + 0.6 * front) + front * 0.3;',
    'float bend = 0.85 * transformed.y * transformed.y + 0.05 * transformed.y;',
    'transformed.x += lean * bend;',
    'transformed.z += lean * 0.35 * bend;'
  ].join('\n');
  const FLUTTER = 'transformed.z += sin(position.x * 120.0 - uTime * 9.0) * 0.1 * position.x;';

  // After dark: where the sun has set, a material can light up. uSunDir is the sun's direction in the scene, and the
  // planet's centre is the scene's centre, so a point's own height over the horizon is its direction against the sun's.
  const sunDir = { value: new T3.Vector3(0, 1, 0) };
  const NIGHT_AT = [
    'vec4 nightAt = vec4(transformed, 1.0);',
    '#ifdef USE_INSTANCING',
    'nightAt = instanceMatrix * nightAt;',
    '#endif',
    'vNightAt = (modelMatrix * nightAt).xyz;'
  ].join('\n');
  const NIGHT_HERE = 'float nightHere = smoothstep(0.06, -0.2, dot(normalize(vNightAt), uSunDir));';
  // marked: only the parts a model marks (its aGlow, as windows are), and not in every fifth house, so a village is not all lit.
  function glowsAtNight(material, key, hex, strength, marked) {
    const glow = { value: col(hex).multiplyScalar(strength) };
    material.userData.glow = glow; material.userData.glowBase = glow.value.clone();   // (a solar storm on the Moon makes them flicker)
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uSunDir = sunDir; sh.uniforms.uGlow = glow;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vNightAt;\nvarying float vGlowOn;' + (marked ? '\nattribute float aGlow;' : ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + NIGHT_AT + '\n' + (marked
          ? 'vGlowOn = aGlow;\n#ifdef USE_INSTANCING\nvGlowOn *= step(0.2, fract(sin(dot(instanceMatrix[3].xyz, vec3(12.99, 78.23, 37.72))) * 43758.55));\n#endif'
          : 'vGlowOn = 1.0;'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform vec3 uGlow;\nvarying vec3 vNightAt;\nvarying float vGlowOn;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + NIGHT_HERE + '\ntotalEmissiveRadiance += uGlow * vGlowOn * nightHere;');
    };
    return material;
  }

  // One more change to a material's shaders, after any it already has; the program is told apart by all of them.
  function chain(material, key, change) {
    const before = material.onBeforeCompile.bind(material), was = material.customProgramCacheKey();
    material.customProgramCacheKey = () => was + '+' + key;
    material.onBeforeCompile = (sh, r) => { before(sh, r); change(sh); };
    return material;
  }
  // A copy's colour tints only the parts its model leaves to it: aKeep 0 takes the copy's colour, 1 keeps the model's own,
  // 2 takes a second colour of the copy's (aAlt: a person's skin).
  const tinted = (material, alt) => chain(material, alt ? 'tint2' : 'tint', (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKeep;' + (alt ? '\nattribute vec3 aAlt;' : ''))
      .replace('#include <color_vertex>', [
        '#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )', 'vColor = vec3(1.0);', '#endif',
        '#ifdef USE_COLOR', 'vColor *= color;', '#endif',
        '#ifdef USE_INSTANCING_COLOR', 'vColor *= aKeep < 0.5 ? instanceColor : ' + (alt ? '(aKeep < 1.5 ? vec3(1.0) : aAlt)' : 'vec3(1.0)') + ';', '#endif'
      ].join('\n'));
  });
  // Animals and people: legs (and arms) swing from the height marked on them, as far as each copy is going (aGait),
  // at the point in its stride it has reached (aStep).
  const walking = (material) => chain(material, 'walk', (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLeg;\nattribute float aGait;\nattribute float aStep;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aLeg != 0.0) transformed.z += sign(aLeg) * sin(aStep) * aGait * 0.85 * max(0.0, abs(aLeg) - position.y);');
  });
  // What the AI builds grows in, each piece in its turn (aBorn), from its own foot (aFoot), as uGrow runs from 0 to 1.
  const grown = { value: 1 };
  const growing = (material) => chain(material, 'grow', (sh) => {
    sh.uniforms.uGrow = grown;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aFoot;\nattribute float aBorn;\nuniform float uGrow;')
      .replace('#include <begin_vertex>', ['#include <begin_vertex>',
        'float growK = clamp((uGrow - aBorn * 0.6) / 0.4, 0.0, 1.0) - 1.0;',
        'transformed = aFoot + (transformed - aFoot) * max(0.0001, 1.0 + 2.6 * growK * growK * growK + 1.6 * growK * growK);'].join('\n'));
  });

  // A piece's own model on a material marked so: footed, a baked model whose pieces carry their feet (aFoot, declared
  // here unless `has`); else copies, each grown from its own origin.
  const morphing = (material, footed, has) => {
    material.defaultAttributeValues = Object.assign({}, material.defaultAttributeValues, { aSide: [0] });   // no mark: stays
    return chain(material, footed ? (has ? 'morphF' : 'morphFd') : 'morphI', (sh) => {
      sh.uniforms.uMorph = morphAt;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSide;\n' + (footed && !has ? 'attribute vec3 aFoot;\n' : '') + MORPH_K)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (footed
          ? 'transformed = aFoot + (transformed - aFoot) * morphSize(aFoot, aSide);'
          : '#ifdef USE_INSTANCING\ntransformed *= morphSize((instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, aSide);\n#endif'));
    });
  };
  // and their shadows, which change with them
  const depthOf = (footed) => morphing(new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking }), footed, false);
  const morphDepth = { copies: depthOf(false), baked: depthOf(true) };
  const mat = {
    land: lit(std(SCENE.base, { roughness: 0.9 }), false),                          // SCENE.base: plain, under painted colours
    water: lit(std(SCENE.base, { roughness: 0.2 }), true),
    scenery: tinted(glowsAtNight(std(SCENE.base, { vertexColors: true, roughness: 0.85 }), 'pebble-windows', SCENE.windowGlow, 1.5, true)),   // shading in the model, colour per piece; windows light up at night
    sway: morphing(tinted(blown(std(SCENE.base, { vertexColors: true, roughness: 0.85 }), 'pebble-sway', SWAY)), false),   // the same, for trees and plants
    rock: morphing(tinted(std(SCENE.base, { vertexColors: true, roughness: 0.9 })), false),   // and for rocks, which keep still (a material of their own: every copy is coloured)
    built: morphing(growing(glowsAtNight(std(SCENE.base, { vertexColors: true, roughness: 0.85 }), 'pebble-built', SCENE.windowGlow, 1.5, true)), true, true),   // buildings, baked into one model
    walker: tinted(walking(std(SCENE.base, { vertexColors: true, roughness: 0.9 })), true),
    fire: new T3.MeshBasicMaterial({ color: col(SCENE.fire), transparent: true, opacity: 0.92 }),
    beacon: new T3.MeshBasicMaterial({ color: col(SCENE.beacon) }),
    spray: std(SCENE.water, { roughness: 0.1, transparent: true, opacity: 0.55, side: T3.DoubleSide, depthWrite: false }),
    flag: blown(std(SCENE.base, { roughness: 0.8, side: T3.DoubleSide }), 'pebble-flag', FLUTTER),  // takes a roof colour of the planet
    bridge: glowsAtNight(std(SCENE.base, { vertexColors: true, roughness: 0.8 }), 'pebble-bridge', SCENE.lampLight, 1.6, true),   // a bridge, each part in its own tone; its lanterns light up at night
    tunnel: std(SCENE.tunnel, { roughness: 1 }),
    portal: std(SCENE.portal, { roughness: 0.8, side: T3.DoubleSide }),
    canyon: std(SCENE.base, { vertexColors: true, roughness: 0.95, side: T3.DoubleSide }),   // a canyon's rock walls, banded
    pad: new T3.MeshBasicMaterial({ color: col(SCENE.pad), side: T3.DoubleSide }),
    bird: new T3.MeshBasicMaterial({ color: col(SCENE.bird), side: T3.DoubleSide }),
    road: std(SCENE.road, { roughness: 0.82 }),
    kerb: std(SCENE.base, { vertexColors: true }),
    line: glowsAtNight(std(SCENE.roadLine), 'pebble-marking', SCENE.marking, 0.3, false),       // the lines shine a little in the dark, as painted lines do in headlights
    gate: std(SCENE.gate, { roughness: 0.6 }),
    cloud: std(SCENE.cloud, { roughness: 1 }),
    dark: std(SCENE.carDark, { roughness: 0.6 }),
    glass: std(SCENE.carGlass, { roughness: 0.2 }),
    hub: std(SCENE.hub, { roughness: 0.5 }),
    trim: std(SCENE.carTrim, { roughness: 0.5 }),                                   // the dice's cars: white stripes and numbers,
    accent: std(SCENE.vermilion, { roughness: 0.5 }),                               // red ones,
    neon: new T3.MeshBasicMaterial({ color: col(SCENE.neon) }),                     // and cyan lights
    lamp: new T3.MeshBasicMaterial({ color: col(SCENE.lamp) }),
    tail: new T3.MeshBasicMaterial({ color: col(SCENE.tail) }),
    sail: std(SCENE.sail, { vertexColors: true }),
    hull: std(SCENE.base, { roughness: 0.7 }),                                      // takes a roof colour of the planet
    player: std(paint.hex, { roughness: 0.4 }),
    rival: std(SCENE.rivalCar, { roughness: 0.4 })
  };

  // The disasters' marks on the land (the view's hazards). The burning earth: fires that catch at a few places and spread
  // ever faster. uFire: x its seconds so far, y 1 while it burns, z how much of its char is left (the land greens again
  // after), w its pace; uFireAt: where each fire caught (xyz) and when (w, its seconds; far ahead while that one has
  // not). Behind a fire's front the land is char (Gemini's picture of burnt ground, uBurnt) and the trees and buildings
  // black; on the front it glows. The land's corners also carry scars of their own (aScar: the holes meteors leave).
  const FIRE_AT = 8;
  const fireU = { uFire: { value: new T3.Vector4(0, 0, 0, 0.001) }, uFireAt: { value: Array.from({ length: FIRE_AT }, () => new T3.Vector4(0, 1, 0, 1e6)) }, uBurnt: { value: null } };
  // The weather on the land (WEATHER): uSnowCover, how far snow has settled (0 to 1), on what faces up, in drifts; and
  // uCloudShadow, how overcast it is: the shadows of clouds over the land, drifting round the planet (uCloudTime).
  const weatherU = { uSnowCover: { value: 0 }, uCloudShadow: { value: 0 }, uCloudTime: { value: 0 } };
  const SNOW_K = 'uniform float uSnowCover;\nuniform float uCloudShadow;\nuniform float uCloudTime;\nvarying float vSnowUp;\nconst vec3 SNOW_ON = vec3(0.9, 0.93, 0.97);';
  const FIRE_K = [
    'uniform vec4 uFire;',
    'uniform vec4 uFireAt[' + FIRE_AT + '];',
    'float fireRag(vec3 d) { return sin(d.x * 41.0 + 2.0 * sin(d.y * 29.0)) * sin(d.y * 37.0 + 2.0 * sin(d.z * 23.0)) * sin(d.z * 43.0 + 2.0 * sin(d.x * 31.0)) + 0.35 * sin(dot(d, vec3(91.0, 57.0, 73.0))); }',   // ragged, and smooth
    'vec2 fireHere(vec3 p) {',                   // x: how burnt (0 to 1), y: how hot just now (the front going over)
    '  if (uFire.z <= 0.0) return vec2(0.0);',
    '  vec3 d = normalize(p);',
    '  float burnt = 0.0, hot = 0.0, rag = fireRag(d) * 0.05;',
    '  for (int i = 0; i < ' + FIRE_AT + '; i++) {',
    '    float s = uFire.x - uFireAt[i].w;',
    '    if (s <= 0.0) continue;',
    '    float k = 0.015 + s * s * uFire.w - acos(clamp(dot(d, uFireAt[i].xyz), -1.0, 1.0)) + rag;',
    '    burnt = max(burnt, smoothstep(-0.004, 0.03, k));',
    '    hot = max(hot, smoothstep(-0.012, 0.004, k) * (1.0 - smoothstep(0.03, 0.2, k)));',
    '  }',
    '  return vec2(burnt * uFire.z, hot * uFire.y);',
    '}'
  ].join('\n');
  const BURNT_TEX = 'vec3 burntTex(vec3 p, vec3 n) { vec3 w = abs(n); w /= w.x + w.y + w.z; vec3 q = p * 3.2;' +
    ' return sRGBToLinear(texture2D(uBurnt, q.yz) * w.x + texture2D(uBurnt, q.xz) * w.y + texture2D(uBurnt, q.xy) * w.z).rgb; }';
  // where: 'land' (each corner its own place and scar), 'ground' (the same, laid on the land in the planet's frame
  // without scars of its own: the hill over a tunnel, canyon walls, fields), 'copies' (each copy at its foot), 'baked'
  // (each thing at its aFoot)
  function burning(material, where) {
    const ground = where === 'land' || where === 'ground';   // charred as the land is, by where each corner is
    return chain(material, 'burn-' + where, (sh) => {
      Object.assign(sh.uniforms, fireU, weatherU);
      const foot = ground ? 'position' : where === 'baked' ? 'aFoot' : '(instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz';
      // how much a face looks up, for the snow: the land and what was baked into it are in the planet's frame; a copy's
      // own up is its model's
      const up = ground ? 'dot(normalize(objectNormal), normalize(position))' : where === 'baked' ? 'dot(normalize(objectNormal), normalize(aFoot))' : 'normalize(objectNormal).y';
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHzAt;\nvarying float vSnowUp;' + (where === 'land' ? '\nattribute float aScar;\nvarying float vScar;' : ground ? '\nvarying float vScar;' : ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (where === 'copies' ? '#ifdef USE_INSTANCING\nvHzAt = ' + foot + ';\n#else\nvHzAt = position;\n#endif' : 'vHzAt = ' + foot + ';') + (where === 'land' ? '\nvScar = aScar;' : ground ? '\nvScar = 0.0;' : '') + '\nvSnowUp = ' + up + ';');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHzAt;\n' + FIRE_K + '\n' + SNOW_K + (ground ? '\nuniform sampler2D uBurnt;\nvarying float vScar;\n' + BURNT_TEX : ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (ground
          ? ['vec2 fh = fireHere(vHzAt);',
            'float charK = max(fh.x * 0.94, vScar);',
            'if (charK > 0.002 || fh.y > 0.002) {',
            '  vec3 bt = burntTex(vHzAt, normalize(vHzAt));',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, bt, charK);',
            '  float ember = clamp((bt.r - bt.b) * 7.0, 0.0, 1.0), flick = 0.7 + 0.3 * sin(uFire.x * 7.0 + dot(vHzAt, vec3(31.0, 17.0, 23.0)));',
            '  totalEmissiveRadiance += vec3(1.0, 0.28, 0.04) * fh.y * (0.3 + 2.4 * ember) * flick;',   // the char's cracks glow as the front goes over
            '}'].join('\n')
          : 'vec2 fh = fireHere(vHzAt);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.028), fh.x * 0.9);\ntotalEmissiveRadiance += vec3(1.0, 0.4, 0.1) * fh.y * 1.3;')
          // snow: it settles first in drifts, then over all that faces up (the land above the sea only)
          + '\nif (uSnowCover > 0.001) {\n  float drift = fireRag(normalize(vHzAt) * 1.4) * 0.45 + uSnowCover * 1.25 - 0.5;'
          + '\n  float sn = smoothstep(0.05, 0.3, uSnowCover) * smoothstep(' + (where === 'copies' ? '0.12, 0.32' : '0.2, 0.6') + ', vSnowUp) * smoothstep(-0.12, 0.12, drift)' + (ground ? ' * smoothstep(' + (R + SEA + 0.001).toFixed(4) + ', ' + (R + SEA + 0.006).toFixed(4) + ', length(vHzAt))' : '') + ';'
          + '\n  diffuseColor.rgb = mix(diffuseColor.rgb, SNOW_ON, sn * ' + (where === 'copies' ? '1.0' : '0.94') + ');\n}'
          + '\nif (uCloudShadow > 0.001) {\n  vec3 cd = normalize(vHzAt);\n  float ct = cos(uCloudTime), st = sin(uCloudTime);'
          + '\n  vec3 cq = vec3(cd.x * ct - cd.z * st, cd.y, cd.x * st + cd.z * ct);'
          + '\n  float shadeK = smoothstep(-0.1, 0.25, fireRag(cq * 0.42) + uCloudShadow * 0.7 - 0.55);'
          + '\n  diffuseColor.rgb *= 1.0 - 0.3 * shadeK * min(uCloudShadow, 1.0);\n}');
    });
  }
  burning(mat.land, 'land'); burning(mat.sway, 'copies'); burning(mat.rock, 'copies'); burning(mat.built, 'baked');
  // The same weather (snow settling on what faces up, the clouds' shadows) on the rest of what is laid in the planet's
  // own frame: the paving (stone: a fire goes over it). The hills over tunnels, canyon walls and fields burn as the land does.
  const RAG = 'float wxRag(vec3 d) { return sin(d.x * 41.0 + 2.0 * sin(d.y * 29.0)) * sin(d.y * 37.0 + 2.0 * sin(d.z * 23.0)) * sin(d.z * 43.0 + 2.0 * sin(d.x * 31.0)) + 0.35 * sin(dot(d, vec3(91.0, 57.0, 73.0))); }';
  function weathered(material) {
    return chain(material, 'weather', (sh) => {
      Object.assign(sh.uniforms, weatherU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWxAt;\nvarying float vSnowUp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxAt = position;\nvSnowUp = dot(normalize(objectNormal), normalize(position));');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWxAt;\n' + SNOW_K + '\n' + RAG)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>'
          + '\nif (uSnowCover > 0.001) {\n  float drift = wxRag(normalize(vWxAt) * 1.4) * 0.45 + uSnowCover * 1.25 - 0.5;'
          + '\n  float sn = smoothstep(0.05, 0.3, uSnowCover) * smoothstep(0.25, 0.6, vSnowUp) * smoothstep(-0.12, 0.12, drift);'
          + '\n  diffuseColor.rgb = mix(diffuseColor.rgb, SNOW_ON, sn * 0.94);\n}'
          + '\nif (uCloudShadow > 0.001) {\n  vec3 cd = normalize(vWxAt);\n  float ct = cos(uCloudTime), st = sin(uCloudTime);'
          + '\n  vec3 cq = vec3(cd.x * ct - cd.z * st, cd.y, cd.x * st + cd.z * ct);'
          + '\n  float shadeK = smoothstep(-0.1, 0.25, wxRag(cq * 0.42) + uCloudShadow * 0.7 - 0.55);'
          + '\n  diffuseColor.rgb *= 1.0 - 0.3 * shadeK * min(uCloudShadow, 1.0);\n}');
    });
  }
  burning(mat.canyon, 'ground');
  // The flood on the land: the ground goes from where it was to where it is now as the front passes (heights and shading).
  mat.land.defaultAttributeValues = Object.assign({}, mat.land.defaultAttributeValues, { aWas: [0, 0, 0], aWasN: [0, 0, 0] });
  chain(mat.land, 'flood', (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aWas;\nattribute vec3 aWasN;')
      .replace('void main() {', FLOOD_K(false) + '\nvoid main() {')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(aWasN, objectNormal, floodDone(position)));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(aWas, transformed, floodDone(position));');
  });
  // The road, likewise: laid where it will be, and held down where it was (aRise lower) until the front has passed.
  const rising = (material) => {
    material.defaultAttributeValues = Object.assign({}, material.defaultAttributeValues, { aRise: [0] });
    return chain(material, 'rise', (sh) => {
      Object.assign(sh.uniforms, { uMorph: morphAt, uFloodOn: floodOn, uFloodHigh: floodHigh });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aRise;')
        .replace('void main() {', FLOOD_K(true) + '\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed -= normalize(position) * aRise * (1.0 - floodDone(position));');
    });
  };
  [mat.road, mat.kerb, mat.line].forEach(rising);
  // And what stands on the road, bridges and tunnels: the new comes up out of the water behind the front (side 1), the old
  // goes down under it (side -1), by `OCEAN_LIFT`. A shared material is copied once for each side; a piece's own
  // material is changed in place, and its side set again each time (0: stays put).
  const OCEAN_LIFT = 0.15, shared = new Set(Object.values(mat)), liftCopies = new Map();
  function lifting(material, side) {
    if (shared.has(material)) {
      const key = material.uuid + ':' + side;
      if (!liftCopies.has(key)) liftCopies.set(key, lifting(material.clone(), side));
      return liftCopies.get(key);
    }
    if (!material.userData.lift) {
      const lift = material.userData.lift = { value: side }, landLike = /pebble-land/.test(material.customProgramCacheKey());
      chain(material, 'lift', (sh) => {
        Object.assign(sh.uniforms, { uMorph: morphAt, uFloodOn: floodOn, uFloodHigh: floodHigh, uLiftSide: lift });
        sh.vertexShader = sh.vertexShader
          .replace('void main() {', FLOOD_K(!landLike) + '\nuniform float uLiftSide;\nvoid main() {')
          .replace('#include <begin_vertex>', ['#include <begin_vertex>',
            'float liftK = floodDone(position), liftBy = uLiftSide > 0.5 ? 1.0 - liftK : (uLiftSide < -0.5 && uFloodOn > 0.5 ? liftK : 0.0);',
            'transformed -= normalize(position) * ' + f4(OCEAN_LIFT) + ' * liftBy;'].join('\n'));
      });
      material.needsUpdate = true;               // one drawn already (the streets) is built again with it, or it would never go down
    }
    material.userData.lift.value = side;
    return material;
  }

  /* a small model kit */
  // Shade a part from its foot (low) to its top (high), optionally in a colour of its own.
  function shade(part, low, high, tint) {
    const g = part.index ? part.toNonIndexed() : part, pos = g.attributes.position, n = pos.count, c = new Float32Array(n * 3);
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { const y = pos.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const t = tint || [1, 1, 1];
    for (let i = 0; i < n; i++) {
      const k = low + (high - low) * (pos.getY(i) - y0) / ((y1 - y0) || 1);
      c[i * 3] = t[0] * k; c[i * 3 + 1] = t[1] * k; c[i * 3 + 2] = t[2] * k;
    }
    g.setAttribute('color', new T3.BufferAttribute(c, 3));
    return g;
  }
  // Join shaded parts into one model.
  function join(parts, keys = ['position', 'normal', 'color', 'aGlow', 'aKeep', 'aLeg']) {
    const out = new T3.BufferGeometry();
    for (const key of keys) {
      const size = key.startsWith('a') ? 1 : 3;
      if (!parts.some((g) => g.attributes[key])) continue;          // a part without it (aGlow, aKeep, aLeg) has none of it: zeros
      const a = new Float32Array(parts.reduce((sum, g) => sum + g.attributes.position.count * size, 0));
      let at = 0;
      for (const g of parts) { if (g.attributes[key]) a.set(g.attributes[key].array, at); at += g.attributes.position.count * size; }
      out.setAttribute(key, new T3.BufferAttribute(a, size));
    }
    return out;
  }
  const lights = (g) => { g.setAttribute('aGlow', new T3.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); return g; };   // marks a part that lights up at night
  const cone = (r, h, y, seg = 9) => new T3.ConeGeometry(r, h, seg).translate(0, y + h / 2, 0);
  const ball = (r, x, y, z) => new T3.IcosahedronGeometry(r, 2).scale(1, 0.9, 1).translate(x, y, z);
  const box = (w, h, d, x = 0, y = 0, z = 0) => new T3.BoxGeometry(w, h, d).translate(x, y, z);
  const outline = (pts) => { const s = new T3.Shape(); pts.forEach(([x, y], i) => { if (i) s.lineTo(x, y); else s.moveTo(x, y); }); return s; };
  // A side view pushed across a width: x of the outline runs forward (+z of the model), y is up.
  const slab = (pts, width, bevel) => new T3.ExtrudeGeometry(outline(pts), {
    depth: width - bevel * 2, steps: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2
  }).translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
  const glassTint = lin(SCENE.window), doorTint = lin(SCENE.door);

  const geo = {
    roof: join([
      shade(new T3.ExtrudeGeometry(outline([[-0.64, 0], [0.64, 0], [0, 0.72]]), { depth: 1.16, bevelEnabled: false }).translate(0, 0, -0.58), 0.84, 1.06),
      shade(box(0.16, 0.5, 0.16, 0.27, 0.42, -0.2), 0.55, 0.68)
    ]),
    puff: new T3.IcosahedronGeometry(0.06, 2),
    ball: new T3.SphereGeometry(1, 24, 16),
    stripe: new T3.BoxGeometry(HW * R * 2 - 0.004, 0.0016, 0.012).translate(0, 0.0042, 0),   // a checkpoint: a line across the road
    head: new T3.SphereGeometry(0.02, 14, 10),
    hull: slab([[-0.03, 0.013], [-0.022, 0], [0.02, 0], [0.036, 0.013]], 0.022, 0.003),
    sail: (() => {                                // a mainsail swung a little off the hull's line, and a jib
      const main = slab([[-0.026, 0.018], [0.008, 0.018], [0.008, 0.078]], 0.003, 0).translate(0, 0, -0.01).rotateY(0.4).translate(0, 0, 0.01);
      const jib = slab([[0.013, 0.018], [0.034, 0.018], [0.013, 0.062]], 0.003, 0).translate(0, 0, -0.01).rotateY(0.4).translate(0, 0, 0.01);
      return join([shade(main, 0.9, 1.05), shade(jib, 0.9, 1.05)]);
    })(),
    mast: new T3.CylinderGeometry(0.0014, 0.0014, 0.066, 5).translate(0, 0.045, 0.01),
    mill: join([
      shade(new T3.CylinderGeometry(0.013, 0.022, 0.075, 8).translate(0, 0.0375, 0), 0.82, 1.02),
      shade(cone(0.019, 0.022, 0.075), 0.5, 0.62),
      shade(box(0.009, 0.018, 0.004, 0, 0.009, 0.021), 1, 1, doorTint)
    ]),
    flag: new T3.PlaneGeometry(0.05, 0.026, 8, 1).translate(0.025, 0, 0),           // its hoist at x = 0
    pole: new T3.CylinderGeometry(0.0018, 0.0018, 0.044, 5).translate(0, 0.022, 0),
    wing: (() => {                                // one wing, hinged along the bird's body
      const g = new T3.BufferGeometry();
      g.setAttribute('position', new T3.Float32BufferAttribute([0, 0, 0.007, 0, 0, -0.007, 0.022, 0, -0.004], 3));
      return g;
    })()
  };


  {
  /* the living world's models. Each stands on y = 0 and faces +z; sizes in scene units. A part marked keep() keeps its
     own colour where the rest takes the colour given to each copy; legs and arms are marked with the height they swing from. */
  const tag = (g, key, v) => { g.setAttribute(key, new T3.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
  const keep = (g) => tag(g, 'aKeep', 1), skin = (g) => tag(g, 'aKeep', 2), limb = (g, hip) => tag(g, 'aLeg', hip);
  const paint = (part, hex, low = 0.85, high = 1.05) => shade(part, low, high, lin(hex));
  const own = (part, hex, low, high) => keep(paint(part, hex, low, high));
  const cyl = (r0, r1, h, seg, x = 0, y = 0, z = 0, open = false) => new T3.CylinderGeometry(r0, r1, h, seg, 1, open).translate(x, y + h / 2, z);
  const prism = (w, h, d, x = 0, y = 0, z = 0) => new T3.ExtrudeGeometry(outline([[-w / 2, 0], [w / 2, 0], [0, h]]), { depth: d, bevelEnabled: false }).translate(x, y, z - d / 2);
  const roundBall = (r, detail, x, y, z, sx = 1, sy = 1, sz = 1) => new T3.IcosahedronGeometry(r, detail).scale(sx, sy, sz).translate(x, y, z);
  const ringOf = (n, r, make) => Array.from({ length: n }, (_, k) => { const a = k * TAU / n; return make(Math.cos(a) * r, Math.sin(a) * r, a, k); });
  const trunkTint = lin(BIOMES[0].trunk);
  const darkWood = lin(SCENE.darkWood);
  // A shrine gate: two posts `half` either side of its middle, `h` tall and `r` thick, a tie beam and the black-topped lintel
  const torii = (half, h, r) => join([
    ...[1, -1].map((sd) => own(cyl(r, r * 1.15, h, 8, sd * half, 0, 0), C.vermilion, 0.8, 1)),
    own(box(half * 2 + r * 5, r * 1.3, r * 2.2, 0, h * 0.8, 0), C.vermilion, 0.9, 1),
    own(box(r * 1.2, h * 0.2, r * 1.4, 0, h * 0.9, 0), C.vermilion, 0.9, 1),
    own(box(half * 2 + r * 9, r * 1.6, r * 2.6, 0, h + r * 0.6, 0), C.vermilion, 0.9, 1),
    own(box(half * 2 + r * 11, r * 1.1, r * 3, 0, h + r * 1.95, 0), C.tile, 0.9, 1)
  ]);
  const trunk = () => keep(shade(new T3.CylinderGeometry(0.008, 0.012, 0.06, 6, 1, true).translate(0, 0.026, 0), 0.8, 1, trunkTint));
  const C = SCENE;
  Object.assign(geo, {
    // trees take their leaves' colour from each copy; the trunk keeps its own
    pine: join([shade(cone(0.058, 0.075, 0.035, 7), 0.68, 0.94), shade(cone(0.046, 0.07, 0.078, 7), 0.8, 1.02), shade(cone(0.032, 0.066, 0.12, 7), 0.9, 1.12), trunk()]),
    round: join([shade(roundBall(0.05, 1, 0, 0.088, 0, 1, 0.9, 1), 0.7, 1.12), shade(roundBall(0.034, 1, 0.034, 0.068, 0.014, 1, 0.9, 1), 0.68, 1), trunk()]),
    // a rock, and a smaller one leaning on it, coloured by each copy
    rock: join([shade(new T3.DodecahedronGeometry(0.011, 0).scale(1.25, 0.62, 1).translate(0, 0.0025, 0), 0.72, 1.08),
      shade(new T3.DodecahedronGeometry(0.006, 0).scale(1.1, 0.75, 1).translate(0.011, 0.0015, 0.004), 0.7, 1)]),
    bush: join([shade(roundBall(0.012, 1, 0, 0.006, 0, 1.15, 0.75, 1), 0.7, 1.1), shade(roundBall(0.008, 0, 0.009, 0.004, 0.004, 1, 0.8, 1), 0.72, 1.02)]),
    tuft: join(ringOf(3, 0.0018, (x, z, a) => shade(new T3.ConeGeometry(0.0011, 0.009, 3, 1, true).translate(0, 0.0045, 0).rotateZ(0.25).rotateY(a).translate(x, 0, z), 0.55, 1.15))),
    flowers: join(ringOf(5, 0.005, (x, z, a, k) => shade(new T3.OctahedronGeometry(0.0021, 0).translate(x * (0.6 + (k % 2) * 0.5), 0.003 + (k % 3) * 0.0012, z), 0.95, 1.1))
      .concat(ringOf(2, 0.003, (x, z) => own(new T3.OctahedronGeometry(0.0028, 0).scale(1, 0.5, 1).translate(x, 0.0012, z), BIOMES[0].grass[0], 0.8, 1)))),
    lamp: join([
      own(cyl(0.0011, 0.0013, 0.03, 5), C.steel, 0.7, 1), own(box(0.0012, 0.0012, 0.007, 0, 0.0295, 0.0032), C.steel, 0.8, 0.9),
      lights(own(box(0.0042, 0.0022, 0.0055, 0, 0.0278, 0.0062), C.lamp, 1, 1)), own(box(0.005, 0.0012, 0.0065, 0, 0.0295, 0.0062), C.steel, 0.9, 1)
    ]),
    fountain: join([
      own(cyl(0.015, 0.016, 0.0042, 14), C.stone, 0.75, 1.05), own(cyl(0.0128, 0.0128, 0.0046, 14), C.water, 1, 1),
      own(cyl(0.0022, 0.003, 0.011, 8), C.stone, 0.8, 1), own(cyl(0.0055, 0.0022, 0.0022, 10, 0, 0.0105), C.stone, 0.85, 1.05)
    ]),
    house: join([
      shade(box(1, 1, 1, 0, 0.5, 0), 0.86, 1.03),
      own(box(1.06, 0.4, 1.06, 0, -0.17, 0), C.stone, 0.75, 0.9),
      own(box(0.2, 0.46, 0.04, 0, 0.23, 0.5), C.door, 1, 1),
      ...[[-0.29, 0.6, 0.5, 0.2, 0.24, 0.04], [0.29, 0.6, 0.5, 0.2, 0.24, 0.04], [0.5, 0.58, 0, 0.04, 0.24, 0.32], [-0.5, 0.58, 0, 0.04, 0.24, 0.32], [0, 0.58, -0.5, 0.5, 0.24, 0.04]]
        .map(([x, y, z, w, h, d]) => lights(own(box(w, h, d, x, y, z), C.window, 1, 1)))
    ]),
    chapel: join([
      paint(box(0.026, 0.024, 0.042, 0, 0.012, -0.006), C.stone, 0.82, 1.03), own(box(0.028, 0.006, 0.044, 0, -0.005, -0.006), C.darkStone, 0.8, 0.9),
      own(prism(0.032, 0.016, 0.046, 0, 0.024, -0.006), C.steel, 0.82, 1.05),
      paint(box(0.015, 0.046, 0.015, 0, 0.023, 0.018), C.stone, 0.82, 1.05), own(cone(0.0115, 0.026, 0.046, 4).rotateY(Math.PI / 4).translate(0, 0, 0.018), C.steel, 0.85, 1.1),
      own(box(0.007, 0.012, 0.002, 0, 0.006, 0.0256), C.door, 1, 1), lights(own(box(0.004, 0.006, 0.002, 0, 0.034, 0.0256), C.window, 1, 1)),
      ...[-0.018, -0.006, 0.006].flatMap((z) => [lights(own(box(0.002, 0.009, 0.005, 0.0131, 0.012, z - 0.006), C.window, 1, 1)), lights(own(box(0.002, 0.009, 0.005, -0.0131, 0.012, z - 0.006), C.window, 1, 1))])
    ]),
    waterTower: join([
      ...ringOf(4, 0.008, (x, z) => own(box(0.0016, 0.042, 0.0016, x, 0.021, z), C.steel, 0.7, 0.95)),
      own(box(0.017, 0.0012, 0.0012, 0, 0.02, 0).rotateY(Math.PI / 4), C.steel, 0.8, 0.9), own(box(0.017, 0.0012, 0.0012, 0, 0.02, 0).rotateY(-Math.PI / 4), C.steel, 0.8, 0.9),
      own(cyl(0.012, 0.011, 0.016, 14, 0, 0.04), C.metal, 0.85, 1.05), own(cyl(0.0122, 0.0122, 0.003, 14, 0, 0.047), C.stripe, 0.9, 1),
      own(cone(0.0125, 0.008, 0.056, 14), C.metal, 0.9, 1.1)
    ]),
    ferrisBase: join([
      ...[1, -1].flatMap((s) => [own(box(0.0025, 0.0541, 0.0025).rotateZ(0.339).translate(0.009, 0.0255, s * 0.008), C.base, 0.8, 1),
        own(box(0.0025, 0.0541, 0.0025).rotateZ(-0.339).translate(-0.009, 0.0255, s * 0.008), C.base, 0.8, 1)]),
      own(box(0.003, 0.003, 0.02, 0, 0.051, 0), C.steel, 0.8, 1), own(box(0.05, 0.004, 0.03, 0, 0.002, 0), C.walk, 0.85, 1),
      own(box(0.009, 0.009, 0.008, 0.02, 0.0045, 0.019), C.stripe, 0.85, 1.05)
    ]),
    ferrisWheel: join([
      own(new T3.TorusGeometry(0.042, 0.0012, 4, 28), C.base, 0.9, 1.05), own(new T3.TorusGeometry(0.03, 0.0008, 4, 24), C.stripe, 0.9, 1),
      ...[0, 1, 2, 3].map((k) => own(box(0.0009, 0.084, 0.0009).rotateZ(k * Math.PI / 4), C.base, 0.85, 1)),
      own(new T3.CylinderGeometry(0.004, 0.004, 0.006, 10).rotateX(Math.PI / 2), C.steel, 0.8, 1)
    ]),
    gondola: join([paint(box(0.007, 0.006, 0.006, 0, -0.006, 0), C.base, 0.8, 1.05), own(box(0.008, 0.0012, 0.007, 0, -0.0025, 0), C.base, 0.95, 1), own(box(0.0008, 0.003, 0.0008, 0, -0.0012, 0), C.steel, 0.8, 0.9)]),
    barn: join([
      own(box(0.032, 0.024, 0.044, 0, 0.012, 0), C.brick, 0.8, 1.02), own(box(0.034, 0.008, 0.046, 0, -0.004, 0), C.stone, 0.75, 0.9),
      own(new T3.ExtrudeGeometry(outline([[-0.019, 0], [0.019, 0], [0.012, 0.01], [0, 0.016], [-0.012, 0.01]]), { depth: 0.048, bevelEnabled: false }).translate(0, 0.024, -0.024), C.steel, 0.8, 1.05),
      own(box(0.014, 0.016, 0.002, 0, 0.008, 0.0225), C.base, 1, 1), own(box(0.012, 0.014, 0.0022, 0, 0.008, 0.0228), C.brick, 0.75, 0.85),
      own(box(0.016, 0.0016, 0.0024, 0, 0.008, 0.0232).rotateZ(0.85), C.base, 1, 1), own(box(0.016, 0.0016, 0.0024, 0, 0.008, 0.0232).rotateZ(-0.85), C.base, 1, 1),
      own(box(0.006, 0.006, 0.002, 0, 0.03, 0.0226), C.base, 1, 1), lights(own(box(0.0045, 0.0045, 0.0024, 0, 0.03, 0.0228), C.window, 1, 1))
    ]),
    silo: join([own(cyl(0.009, 0.009, 0.05, 14), C.metal, 0.75, 1.05), own(cyl(0.0094, 0.0094, 0.002, 14, 0, 0.016), C.steel, 0.9, 1), own(cyl(0.0094, 0.0094, 0.002, 14, 0, 0.033), C.steel, 0.9, 1),
      own(new T3.SphereGeometry(0.009, 14, 6, 0, TAU, 0, Math.PI / 2).translate(0, 0.05, 0), C.stripe, 0.9, 1.1), own(box(0.0015, 0.044, 0.0015, 0, 0.022, 0.0095), C.steel, 0.8, 0.9)]),
    greenhouse: join([
      own(box(0.042, 0.016, 0.028, 0, 0.008, 0), C.glassHouse, 0.85, 1.05), own(prism(0.03, 0.009, 0.044, 0, 0.016, 0).rotateY(Math.PI / 2), C.glassHouse, 0.95, 1.12),
      ...[-0.021, -0.0105, 0, 0.0105, 0.021].map((x) => own(box(0.0012, 0.0172, 0.0292, x, 0.0086, 0), C.base, 0.95, 1)),
      own(box(0.0435, 0.0012, 0.0012, 0, 0.025, 0), C.base, 1, 1), own(box(0.044, 0.003, 0.03, 0, 0.0015, 0), C.stone, 0.8, 0.9)
    ]),
    lighthouse: join([
      own(cyl(0.012, 0.013, 0.006, 12), C.stone, 0.75, 0.95),
      ...[0, 1, 2, 3].map((k) => own(cyl(0.0085 - k * 0.0007, 0.0085 - (k - 1) * 0.0007, 0.014, 12, 0, 0.006 + k * 0.014), k % 2 ? C.base : C.stripe, 0.88, 1.04)),
      own(cyl(0.0085, 0.0085, 0.0018, 12, 0, 0.062), C.steel, 0.85, 1), lights(own(cyl(0.0048, 0.0048, 0.008, 10, 0, 0.0638), C.lamp, 1, 1)),
      own(cone(0.0058, 0.006, 0.0718, 10), C.stripe, 0.9, 1.1), own(box(0.0045, 0.007, 0.002, 0, 0.0035, 0.0124), C.door, 1, 1)
    ]),
    dock: join([
      own(box(0.016, 0.0022, 0.082, 0, 0.004, 0.032), C.wood, 0.85, 1.05),
      ...[0.002, 0.024, 0.046, 0.068].flatMap((z) => [own(box(0.0022, 0.05, 0.0022, 0.0068, -0.021, z), C.wood, 0.55, 0.8), own(box(0.0022, 0.05, 0.0022, -0.0068, -0.021, z), C.wood, 0.55, 0.8)]),
      own(box(0.0028, 0.04, 0.0028, 0.004, 0.024, 0.066), C.hay, 0.85, 1.05), own(box(0.0024, 0.0024, 0.03, 0.004, 0.044, 0.056), C.hay, 0.9, 1.05).rotateX(0.0),
      own(box(0.006, 0.006, 0.006, 0.004, 0.006, 0.066), C.steel, 0.8, 1), own(box(0.0005, 0.016, 0.0005, 0.004, 0.036, 0.042), C.carDark, 1, 1),
      own(box(0.007, 0.004, 0.006, -0.003, 0.0072, 0.01), C.canvas[1], 0.85, 1.05)
    ]),
    radioMast: join([
      ...[0, 1, 2, 3, 4, 5].map((k) => own(cyl(0.0058 - (k + 1) * 0.00077, 0.0058 - k * 0.00077, 0.0155, 3, 0, k * 0.0155, 0, true), k % 2 ? C.base : C.stripe, 0.85, 1.02)),
      own(cyl(0.0008, 0.0008, 0.012, 5, 0, 0.093), C.steel, 0.8, 1),
      own(box(0.014, 0.008, 0.01, 0.014, 0.004, 0), C.base, 0.85, 1.02), own(box(0.0144, 0.0014, 0.0104, 0.014, 0.0085, 0), C.steel, 0.9, 1)
    ]),
    observatory: join([
      own(cyl(0.0195, 0.021, 0.018, 18), C.base, 0.8, 1.02), own(cyl(0.021, 0.021, 0.0024, 18, 0, 0.018), C.steel, 0.9, 1),
      own(new T3.SphereGeometry(0.019, 18, 8, 0, TAU, 0, Math.PI / 2).translate(0, 0.0204, 0), C.dome, 0.9, 1.08),
      own(box(0.0056, 0.0012, 0.02, 0, 0.0368, 0.008).rotateX(0.0), C.carDark, 1, 1), own(box(0.0056, 0.01, 0.0012, 0, 0.026, 0.0178).rotateX(-0.55), C.carDark, 1, 1),
      own(box(0.006, 0.011, 0.002, 0, 0.0055, 0.0202), C.door, 1, 1), lights(own(box(0.004, 0.004, 0.002, 0.009, 0.011, 0.0182), C.window, 1, 1))
    ]),
    castle: join([
      ...[[0, 0.03, 0.068, 0.006], [0, -0.03, 0.068, 0.006], [0.03, 0, 0.006, 0.068], [-0.03, 0, 0.006, 0.068]].map(([x, z, w, d]) => own(box(w, 0.024, d, x, 0.012, z), C.stone, 0.72, 1.02)),
      ...[-0.024, -0.012, 0, 0.012, 0.024].flatMap((t) => [[t, 0.03], [t, -0.03], [0.03, t], [-0.03, t]]).map(([x, z]) => own(box(0.0062, 0.0042, 0.0062, x, 0.026, z), C.stone, 0.95, 1.05)),
      ...ringOf(4, 0.0424, (x, z) => own(cyl(0.0085, 0.009, 0.036, 10, x * 0.707 + z * 0.707, 0, z * 0.707 - x * 0.707), C.stone, 0.75, 1.04)),
      ...ringOf(4, 0.0424, (x, z) => own(cone(0.0105, 0.018, 0.036, 10).translate(x * 0.707 + z * 0.707, 0, z * 0.707 - x * 0.707), C.brick, 0.85, 1.1)),
      own(box(0.03, 0.046, 0.026, 0, 0.023, -0.004), C.stone, 0.78, 1.05), own(cone(0.022, 0.016, 0.046, 4).rotateY(Math.PI / 4).translate(0, 0, -0.004), C.brick, 0.85, 1.08),
      own(box(0.011, 0.014, 0.003, 0, 0.007, 0.0315), C.door, 0.9, 1), own(new T3.CylinderGeometry(0.0055, 0.0055, 0.003, 10).rotateX(Math.PI / 2).translate(0, 0.014, 0.0315), C.door, 0.9, 1),
      ...[-0.008, 0.008].map((x) => lights(own(box(0.004, 0.006, 0.002, x, 0.034, 0.009), C.window, 1, 1))), lights(own(box(0.004, 0.006, 0.002, 0, 0.022, 0.009), C.window, 1, 1)),
      own(box(0.075, 0.006, 0.075, 0, -0.003, 0), C.darkStone, 0.7, 0.85)
    ]),
    turbine: join([own(cyl(0.0012, 0.0026, 0.078, 8), C.base, 0.85, 1.05), own(box(0.0034, 0.0034, 0.009, 0, 0.0795, -0.001), C.base, 0.9, 1.05), own(cyl(0.004, 0.0042, 0.002, 8), C.steel, 0.8, 0.9)]),
    turbineRotor: join([
      ...[0, 1, 2].map((k) => own(new T3.BoxGeometry(0.0026, 0.036, 0.0008).translate(0.0006, 0.019, 0).rotateZ(k * TAU / 3), C.base, 0.92, 1.05)),
      own(new T3.ConeGeometry(0.0022, 0.005, 8).rotateX(Math.PI / 2).translate(0, 0, 0.0025), C.base, 0.9, 1.05)
    ]),
    millRotor: join([0, 1, 2, 3].map((k) => shade(box(0.01, 0.046, 0.002, 0, 0.027, 0), 0.9, 1.05).rotateZ(k * Math.PI / 2)).concat([shade(box(0.008, 0.008, 0.006, 0, 0, -0.002), 0.7, 0.7)])),
    station: join([
      own(box(0.054, 0.0035, 0.032, 0, 0.0265, 0.006), C.base, 0.92, 1.02), own(box(0.055, 0.0018, 0.033, 0, 0.0292, 0.006), C.stripe, 0.95, 1.05),
      lights(own(box(0.04, 0.0006, 0.02, 0, 0.0246, 0.006), C.lamp, 1, 1)),
      ...[[-0.02, 0.016], [0.02, 0.016], [-0.02, -0.004], [0.02, -0.004]].map(([x, z]) => own(box(0.0022, 0.025, 0.0022, x, 0.0125, z), C.steel, 0.85, 1)),
      ...[-0.009, 0.009].map((x) => own(box(0.004, 0.0085, 0.003, x, 0.00425, 0.006), C.stripe, 0.85, 1.05)),
      own(box(0.04, 0.019, 0.016, 0, 0.0095, -0.016), C.base, 0.86, 1.02), lights(own(box(0.026, 0.008, 0.002, -0.004, 0.009, -0.0078), C.window, 1, 1)),
      own(box(0.0024, 0.034, 0.0024, 0.03, 0.017, 0.02), C.steel, 0.85, 1), lights(own(box(0.009, 0.009, 0.002, 0.03, 0.036, 0.02), C.stripe, 1, 1)),
      own(box(0.058, 0.0016, 0.044, 0, 0.0008, 0.002), C.street, 0.95, 1)
    ]),
    factory: join([
      own(box(0.06, 0.022, 0.04, 0, 0.011, 0), C.brick, 0.78, 1.02),
      ...[-0.02, 0, 0.02].map((x) => own(new T3.ExtrudeGeometry(outline([[-0.01, 0], [0.01, 0], [0.01, 0.01]]), { depth: 0.04, bevelEnabled: false }).translate(x, 0.022, -0.02), C.steel, 0.85, 1.05)),
      ...[-0.02, 0, 0.02].map((x) => lights(own(box(0.0012, 0.0085, 0.038, x + 0.0098, 0.027, 0), C.window, 1, 1))),
      ...[-0.02, -0.007, 0.007, 0.02].map((x) => lights(own(box(0.008, 0.007, 0.002, x, 0.012, 0.0204), C.window, 1, 1))),
      own(cyl(0.005, 0.0062, 0.072, 12, 0.022, 0, -0.012), C.brick, 0.8, 1.04),
      own(cyl(0.0052, 0.0052, 0.003, 12, 0.022, 0.05, -0.012), C.base, 0.95, 1), own(cyl(0.0052, 0.0052, 0.003, 12, 0.022, 0.06, -0.012), C.base, 0.95, 1),
      own(box(0.012, 0.012, 0.002, -0.018, 0.006, 0.0205), C.door, 0.9, 1), own(box(0.064, 0.004, 0.044, 0, -0.002, 0), C.stone, 0.75, 0.85)
    ]),
    // a works' shed: a low white hall, a shallow roof, a roller door on its front (+z)
    shed: join([
      own(box(0.032, 0.019, 0.04, 0, 0.0095, 0), C.base, 0.84, 1.02), own(box(0.034, 0.004, 0.042, 0, -0.002, 0), C.stone, 0.75, 0.85),
      own(prism(0.036, 0.008, 0.043, 0, 0.019, 0), C.steel, 0.82, 1.05), own(box(0.016, 0.013, 0.002, 0, 0.0065, 0.0205), C.steel, 0.7, 0.85),
      lights(own(box(0.022, 0.003, 0.002, 0, 0.0155, 0.0205), C.window, 1, 1))
    ]),
    campfire: join([
      ...ringOf(7, 0.0068, (x, z, a) => own(new T3.DodecahedronGeometry(0.0022, 0).scale(1, 0.7, 1).translate(x, 0.0008, z), C.darkStone, 0.75, 1)),
      own(box(0.0016, 0.0016, 0.01, 0, 0.0012, 0).rotateY(0.6), C.wood, 0.7, 0.9), own(box(0.0016, 0.0016, 0.01, 0, 0.0012, 0).rotateY(-0.6), C.wood, 0.7, 0.9),
      ...[[0.022, 0.6], [-0.018, 2.4]].map(([x, a]) => own(box(0.012, 0.003, 0.003, x, 0.0015, 0.008).rotateY(a), C.wood, 0.75, 0.95))
    ]),
    tent: join([shade(prism(0.016, 0.012, 0.02), 0.78, 1.08), own(prism(0.006, 0.008, 0.0012, 0, 0, 0.0102), C.carDark, 1, 1), own(box(0.0008, 0.014, 0.0008, 0, 0.006, 0.0105), C.wood, 0.8, 1)]),
    stones: join([
      ...ringOf(9, 0.022, (x, z, a, k) => own(box(0.005, 0.014 + (k % 3) * 0.0025, 0.0035, 0, 0.006, 0).rotateY(-(Math.PI / 2 + a)).rotateZ(((k * 7) % 5 - 2) * 0.03).translate(x, 0, z), C.darkStone, 0.75, 1.02)),
      ...[0, 3, 6].map((k) => { const m = (k + 0.5) * TAU / 9; return own(box(0.0125, 0.003, 0.004, 0, 0.0152, 0).rotateY(-(Math.PI / 2 + m)).translate(Math.cos(m) * 0.0216, 0, Math.sin(m) * 0.0216), C.darkStone, 0.9, 1); }),
      own(box(0.007, 0.004, 0.005, 0, 0.002, 0), C.darkStone, 0.8, 0.95)
    ]),
    parasol: join([own(cyl(0.0006, 0.0006, 0.016, 4), C.base, 0.9, 1), shade(cone(0.0095, 0.0045, 0.0145, 8), 0.85, 1.08), own(box(0.008, 0.0006, 0.014, 0.006, 0.0003, 0.004), C.base, 1, 1)]),
    hay: own(cyl(0.0048, 0.0048, 0.008, 10).translate(0, -0.004, 0).rotateZ(Math.PI / 2).translate(0, 0.0046, 0), C.hay, 0.8, 1.05),
    // a city's tall building, a unit each way, drawn to its lot and its floors: walls in the colour of each copy, the
    // ground floor's shop windows, then a band of windows along each face of each floor, stopping short of the corners
    // (some lit at night and some not, by the floor count and `v`); and its roof, drawn as wide as the building and as
    // tall: a low wall round the edge and (one way of two) a plant room
    tower: (() => {
      const made = new Map(), faces = [[0, 0.52, 0], [0, -0.52, Math.PI], [0.52, 0, Math.PI / 2], [-0.52, 0, -Math.PI / 2]];
      const band = (y, h) => join(faces.map(([x, z, a]) => shade(new T3.PlaneGeometry(0.84, h).rotateY(a).translate(x, y, z), 1, 1)));
      return (n, v = 0) => {
        const key = n * 8 + v;
        if (!made.has(key)) {
          const parts = [shade(box(1, 1, 1, 0, 0.5, 0), 0.84, 1.04), lights(own(band(0.34 / n, 0.6 / n), C.window, 1, 1))];
          for (let i = 1; i < n; i++) {
            const glass = own(band((i + 0.52) / n, 0.46 / n), C.window, 1, 1);
            parts.push(Math.abs(Math.sin(n * 12.9898 + v * 78.233 + i * 37.719) * 43758.5453) % 1 < 0.68 ? lights(glass) : glass);
          }
          made.set(key, join(parts));
        }
        return made.get(key);
      };
    })(),
    towerTop: [true, false].map((room) => join([
      ...[[0, 0.475, 1, 0.05], [0, -0.475, 1, 0.05], [0.475, 0, 0.05, 0.9], [-0.475, 0, 0.05, 0.9]].map(([x, z, w, d]) => shade(box(w, 0.07, d, x, 0.035, z), 0.9, 1)),
      ...(room ? [own(box(0.36, 0.2, 0.3, 0.12, 0.1, -0.1), C.metal, 0.8, 1), own(box(0.12, 0.08, 0.12, -0.2, 0.04, 0.18), C.steel, 0.8, 1)] : [])
    ])),
    // Japan's: cherry trees and bamboo take their colour from each copy, so does the machiya's hipped tile roof (sized
    // like the house's); the pagoda, shrine gates, stone lanterns, shrine, castle, koi pond and volcano keep their own
    sakura: join([
      shade(roundBall(0.042, 1, 0, 0.078, 0, 1.3, 0.72, 1.3), 0.78, 1.12), shade(roundBall(0.028, 1, 0.034, 0.066, 0.012, 1.1, 0.8, 1.1), 0.75, 1.05),
      shade(roundBall(0.026, 1, -0.03, 0.07, -0.016, 1.1, 0.8, 1.1), 0.75, 1.08), shade(roundBall(0.022, 1, 0.004, 0.096, -0.02, 1, 0.8, 1), 0.85, 1.12),
      keep(shade(new T3.CylinderGeometry(0.006, 0.011, 0.062, 6, 1, true).translate(0, 0.031, 0), 0.7, 0.9, darkWood)),
      keep(shade(box(0.004, 0.03, 0.004, 0, 0.015, 0).rotateZ(-0.6).translate(0.006, 0.044, 0), 0.75, 0.9, darkWood)),
      keep(shade(box(0.004, 0.028, 0.004, 0, 0.014, 0).rotateZ(0.65).translate(-0.006, 0.044, 0), 0.75, 0.9, darkWood))
    ]),
    bamboo: join(ringOf(7, 0.006, (x, z, a, k) => {
      const h = 0.11 + (k % 3) * 0.018, lean = ((k * 5) % 7 - 3) * 0.03, out = 0.6 + (k % 2) * 0.7;
      const place = (g) => g.rotateZ(lean).rotateY(a).translate(x * out, 0, z * out);
      return [shade(place(new T3.CylinderGeometry(0.0016, 0.0019, h, 5, 1, true).translate(0, h / 2, 0)), 0.7, 1.05),
        shade(place(new T3.ConeGeometry(0.008, 0.03, 5).translate(0, h - 0.006, 0)), 0.85, 1.12)];
    }).flat()),
    jroof: join([
      shade(box(1.34, 0.06, 1.34, 0, 0.03, 0), 0.7, 0.8),
      shade(new T3.ConeGeometry(0.95, 0.3, 4, 1).rotateY(Math.PI / 4).translate(0, 0.21, 0), 0.82, 1.02),
      shade(box(0.56, 0.05, 0.07, 0, 0.35, 0), 0.75, 0.85)
    ]),
    pagoda: join([
      own(box(0.036, 0.004, 0.036, 0, 0.002, 0), C.stone, 0.75, 0.9),
      ...[0, 1, 2, 3, 4].flatMap((k) => {
        const w = 0.022 - k * 0.0028, y = 0.004 + k * 0.017;
        return [own(box(w, 0.011, w, 0, y + 0.0055, 0), C.vermilion, 0.8, 1.02),
          own(new T3.ConeGeometry((w + 0.014) * 0.707, 0.007, 4).rotateY(Math.PI / 4).translate(0, y + 0.0145, 0), C.tile, 0.8, 1.05),
          lights(own(box(w * 0.4, 0.004, 0.0008, 0, y + 0.006, w / 2 + 0.0004), C.window, 1, 1))];
      }),
      own(cyl(0.0009, 0.0011, 0.022, 6, 0, 0.089), C.gold, 0.9, 1.1),
      ...[0, 1, 2].map((k) => own(cyl(0.0022, 0.0022, 0.0008, 8, 0, 0.095 + k * 0.004), C.gold, 0.9, 1))
    ]),
    streetTorii: torii((LIFE.street.w + LIFE.street.walk) * R + 0.002, 0.04, 0.0018),
    roadTorii: torii(HW * R + 0.014, 0.085, 0.0045),
    lantern: join([
      own(cyl(0.0024, 0.003, 0.0015, 6), C.stone, 0.7, 0.85), own(cyl(0.0009, 0.0011, 0.006, 6, 0, 0.0015), C.stone, 0.8, 0.95),
      own(cyl(0.0024, 0.0018, 0.0012, 6, 0, 0.0075), C.stone, 0.85, 0.95), lights(own(box(0.0028, 0.0026, 0.0028, 0, 0.01, 0), C.lamp, 1, 1)),
      own(cone(0.0036, 0.0022, 0.0113, 6), C.stone, 0.85, 1.05), own(cone(0.0007, 0.0012, 0.0134, 6), C.stone, 0.9, 1)
    ]),
    shrine: join([
      own(box(0.05, 0.004, 0.038, 0, 0.002, 0), C.stone, 0.75, 0.9), own(box(0.014, 0.003, 0.008, 0, 0.0015, 0.022), C.stone, 0.8, 0.95),
      own(box(0.034, 0.015, 0.024, 0, 0.0115, -0.002), C.base, 0.85, 1.02),
      ...[[-0.017, 0.01], [0.017, 0.01], [-0.006, 0.01], [0.006, 0.01], [-0.017, -0.014], [0.017, -0.014]].map(([x, z]) => own(box(0.0024, 0.016, 0.0024, x, 0.012, z), C.vermilion, 0.85, 1)),
      lights(own(box(0.009, 0.009, 0.001, 0, 0.0085, 0.0103), C.lamp, 1, 1)),
      own(box(0.05, 0.002, 0.04, 0, 0.02, -0.002), C.tile, 0.8, 0.9),
      own(new T3.ConeGeometry(0.034, 0.014, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.8).translate(0, 0.028, -0.002), C.tile, 0.82, 1.05),
      own(box(0.03, 0.003, 0.004, 0, 0.035, -0.002), C.tile, 0.75, 0.85), ...[-0.015, 0.015].map((x) => own(box(0.002, 0.004, 0.002, x, 0.0375, -0.002), C.gold, 0.9, 1.05))
    ]),
    jcastle: join([
      own(new T3.CylinderGeometry(0.03, 0.037, 0.018, 4, 1).rotateY(Math.PI / 4).translate(0, 0.009, 0), C.stone, 0.68, 0.98),
      ...[[0.036, 0.014, 0.03, 0.018, 0.033], [0.026, 0.012, 0.022, 0.038, 0.025], [0.018, 0.011, 0.015, 0.055, 0.018]].flatMap(([w, h, d, y, r]) => [
        own(box(w, h, d, 0, y + h / 2, 0), C.base, 0.85, 1.02),
        own(new T3.ConeGeometry(r, 0.008, 4, 1).rotateY(Math.PI / 4).scale(1, 1, d / w + 0.08).translate(0, y + h + 0.004, 0), C.tile, 0.8, 1.05),
        ...[-w / 4, w / 4].map((x) => lights(own(box(0.003, 0.004, 0.001, x, y + h * 0.55, d / 2 + 0.0005), C.window, 1, 1)))
      ]),
      ...[-0.006, 0.006].map((x) => own(box(0.0018, 0.004, 0.0018, x, 0.077, 0), C.gold, 0.9, 1.1))
    ]),
    koi: join([
      ...ringOf(10, 0.0125, (x, z, a, k) => own(new T3.DodecahedronGeometry(0.0022 + (k % 3) * 0.0004, 0).scale(1, 0.6, 1).translate(x, 0.0006, z), C.darkStone, 0.75, 1)),
      own(cyl(0.012, 0.012, 0.0008, 16, 0, 0.0002), C.water, 1, 1),
      ...[[0.004, 0.002, 0.4, 0], [-0.003, -0.004, 2.2, 1], [-0.004, 0.004, 4.1, 0]].map(([x, z, a, c]) => own(new T3.OctahedronGeometry(0.0014, 0).scale(1, 0.35, 2.2).rotateY(a).translate(x, 0.0011, z), C.koi[c], 0.95, 1.05))
    ]),
    volcano: join([
      own(cyl(0.012, 0.075, 0.07, 18), BIOMES[0].japan.mountain, 0.62, 1.0),
      own(cyl(0.0123, 0.0352, 0.0255, 18, 0, 0.0448), BIOMES[0].snow, 0.85, 1.02),
      own(cyl(0.009, 0.009, 0.0008, 12, 0, 0.0703), C.darkStone, 0.6, 0.7)
    ]),
    tractor: join([
      own(box(0.009, 0.007, 0.016, 0, 0.008, 0.002), C.stripe, 0.8, 1.05), own(box(0.009, 0.01, 0.008, 0, 0.0145, -0.003), C.carGlass, 0.9, 1.1),
      own(box(0.0095, 0.0012, 0.0085, 0, 0.0195, -0.003), C.stripe, 0.95, 1.05), own(cyl(0.0007, 0.0007, 0.008, 5, 0.003, 0.011, 0.007), C.carDark, 1, 1),
      ...[1, -1].flatMap((s) => [own(new T3.CylinderGeometry(0.0062, 0.0062, 0.0035, 12).rotateZ(Math.PI / 2).translate(s * 0.0062, 0.0062, -0.004), C.carDark, 0.9, 1),
        own(new T3.CylinderGeometry(0.0036, 0.0036, 0.0025, 10).rotateZ(Math.PI / 2).translate(s * 0.0055, 0.0036, 0.008), C.carDark, 0.9, 1)])
    ]),
    // animals and people: the legs swing from the hip, the body bobs as they go
    sheep: join([
      own(roundBall(0.0072, 1, 0, 0.0108, 0, 1, 0.85, 1.35), C.wool, 0.82, 1.06), own(roundBall(0.0034, 1, 0, 0.0128, 0.0098, 0.9, 1, 1.15), C.woolFace, 0.9, 1.1),
      ...[[0.0036, 0.0058, 1], [-0.0036, -0.0058, 1], [-0.0036, 0.0058, -1], [0.0036, -0.0058, -1]].map(([x, z, s]) => limb(own(box(0.0017, 0.0066, 0.0017, x, 0.0033, z), C.hoof, 0.9, 1), s * 0.007))
    ]),
    cow: join([
      own(box(0.011, 0.01, 0.022, 0, 0.0155, 0), C.cow, 0.86, 1.05),
      own(box(0.0114, 0.006, 0.007, 0, 0.0168, 0.004), C.cowPatch, 0.95, 1), own(box(0.006, 0.0062, 0.0062, 0.0029, 0.0152, -0.006), C.cowPatch, 0.95, 1),
      own(box(0.0072, 0.0072, 0.0085, 0, 0.0185, 0.0145), C.cow, 0.9, 1.05), own(box(0.0074, 0.004, 0.003, 0, 0.0162, 0.0183), C.cowPatch, 0.9, 1),
      own(box(0.009, 0.0012, 0.0012, 0, 0.0232, 0.0132), C.hoof, 1, 1),
      ...[[0.0038, 0.0078, 1], [-0.0038, -0.0078, 1], [-0.0038, 0.0078, -1], [0.0038, -0.0078, -1]].map(([x, z, s]) => limb(own(box(0.0026, 0.011, 0.0026, x, 0.0055, z), C.cow, 0.7, 0.95), s * 0.011))
    ]),
    deer: join([
      own(box(0.0074, 0.0082, 0.019, 0, 0.0176, 0), C.deer, 0.82, 1.04), own(box(0.004, 0.011, 0.0042, 0, 0.0232, 0.0086).rotateX(0.0), C.deer, 0.85, 1.05),
      own(box(0.0046, 0.0044, 0.0074, 0, 0.0292, 0.0112), C.deer, 0.9, 1.06), own(box(0.003, 0.003, 0.0026, 0, 0.0158, -0.0098), C.deerTail, 1, 1),
      ...[1, -1].map((s) => own(box(0.0008, 0.0085, 0.0008, s * 0.0024, 0.035, 0.0098).rotateZ(-s * 0.35), C.wood, 0.8, 1)),
      ...[[0.0026, 0.0068, 1], [-0.0026, -0.0068, 1], [-0.0026, 0.0068, -1], [0.0026, -0.0068, -1]].map(([x, z, s]) => limb(own(box(0.0017, 0.0136, 0.0017, x, 0.0068, z), C.deer, 0.7, 0.95), s * 0.0136))
    ]),
    rabbit: join([
      own(roundBall(0.0042, 1, 0, 0.0042, -0.001, 1, 0.9, 1.25), C.rabbit, 0.85, 1.06), own(roundBall(0.0027, 1, 0, 0.0074, 0.0042, 1, 1, 1.1), C.rabbit, 0.88, 1.06),
      ...[1, -1].map((s) => own(box(0.0012, 0.0058, 0.0018, s * 0.0013, 0.0118, 0.0034).rotateX(-0.2), C.rabbit, 0.9, 1.06)),
      own(roundBall(0.0016, 0, 0, 0.0048, -0.0064), C.deerTail, 1, 1)
    ]),
    // a crocodile, low on its splayed legs: a ridged back, a long snout with a pale jaw line, a tail that tapers flat
    croc: join([
      own(roundBall(0.0046, 1, 0, 0.0032, 0, 1, 0.58, 2.05), C.croc, 0.8, 1.02), own(box(0.0066, 0.0012, 0.0146, 0, 0.0015, 0), C.crocBelly, 0.9, 1.02),
      ...[-0.0052, -0.0014, 0.0024, 0.0062].map((z) => own(box(0.0017, 0.0012, 0.0024, 0, 0.0058, z), C.croc, 0.62, 0.8)),
      own(box(0.0056, 0.003, 0.0056, 0, 0.0031, 0.0106), C.croc, 0.84, 1.02), own(box(0.0036, 0.0021, 0.0084, 0, 0.0026, 0.0172), C.croc, 0.86, 1.04),
      own(box(0.0039, 0.0005, 0.0082, 0, 0.0018, 0.0172), C.crocBelly, 1, 1),
      ...[1, -1].flatMap((s) => [own(roundBall(0.0011, 0, s * 0.002, 0.0049, 0.0102), C.croc, 0.9, 1.04), own(roundBall(0.0005, 0, s * 0.0026, 0.0053, 0.0108), C.hoof, 1, 1)]),
      own(cone(0.0034, 0.0165, 0, 7).rotateX(-Math.PI / 2).scale(0.62, 0.82, 1).translate(0, 0.003, -0.0082), C.croc, 0.78, 1),
      ...[[0.0049, 0.0056, 1], [-0.0049, -0.0056, 1], [-0.0049, 0.0056, -1], [0.0049, -0.0056, -1]].map(([x, z, s]) => limb(own(box(0.0021, 0.0034, 0.0024, x, 0.0017, z), C.croc, 0.62, 0.82), s * 0.0036))
    ]),
    // a dolphin, centred on its middle so it can turn about it as it leaps: grey back, pale belly, a beak, a fin and flukes
    dolphin: join([
      own(roundBall(0.0042, 1, 0, 0, 0, 0.86, 0.9, 2.5), C.dolphin, 0.86, 1.06), own(roundBall(0.0038, 1, 0, -0.0013, 0.0012, 0.74, 0.62, 2.2), C.dolphinBelly, 0.95, 1.04),
      own(cone(0.0014, 0.0052, 0, 7).rotateX(Math.PI / 2).translate(0, -0.0008, 0.0096), C.dolphin, 0.9, 1.06),
      own(slab([[-0.0036, 0], [0.0018, 0], [-0.0042, 0.0046]], 0.0009, 0).translate(0, 0.0031, -0.0012), C.dolphin, 0.78, 0.95),
      own(box(0.0092, 0.0007, 0.0028, 0, 0, -0.0118), C.dolphin, 0.78, 0.95),
      ...[1, -1].map((s) => own(box(0.0042, 0.0006, 0.0021).rotateZ(s * 0.5).translate(s * 0.0037, -0.0024, 0.0036), C.dolphin, 0.8, 0.95))
    ]),
    // an airliner high over everything: swept wings with an engine under each, a tail fin in the stripe's colour
    jet: join([
      own(cyl(0.0034, 0.0026, 0.05, 10).rotateX(Math.PI / 2).translate(0, 0, -0.028), C.plane, 0.85, 1.05), own(cone(0.0034, 0.008, 0, 10).rotateX(Math.PI / 2).translate(0, 0, 0.022), C.plane, 0.9, 1.05),
      own(box(0.007, 0.0009, 0.04, 0, 0.0007, -0.006), C.planeStripe, 1, 1),
      ...[1, -1].flatMap((s) => [own(box(0.03, 0.001, 0.0075).rotateY(s * 0.45).translate(s * 0.0135, -0.001, -0.003), C.plane, 0.88, 1.04),
        own(cyl(0.0016, 0.0016, 0.007, 8).rotateX(Math.PI / 2).translate(s * 0.0105, -0.0031, -0.0025), C.steel, 0.9, 1.05)]),
      own(box(0.017, 0.0008, 0.0045, 0, 0.0008, -0.0255), C.plane, 0.88, 1.04),
      own(slab([[-0.0125, 0], [-0.003, 0], [-0.0105, 0.0095], [-0.0135, 0.0095]], 0.001, 0).translate(0, 0.0024, -0.0165), C.planeStripe, 0.9, 1.05)
    ]),
    person: join([
      ...[[0.0014, 1], [-0.0014, -1]].map(([x, s]) => limb(own(box(0.0021, 0.0088, 0.0022, x, 0.0044, 0), C.woolFace, 0.8, 1), s * 0.0088)),
      shade(box(0.0058, 0.0078, 0.0034, 0, 0.0124, 0), 0.82, 1.04),
      ...[[0.0037, -1], [-0.0037, 1]].map(([x, s]) => limb(shade(box(0.0014, 0.0068, 0.0016, x, 0.0126, 0), 0.82, 1), s * 0.0158)),
      skin(shade(roundBall(0.0026, 1, 0, 0.0192, 0.0002), 0.9, 1.05)), own(box(0.0046, 0.0016, 0.0046, 0, 0.0211, -0.0003), C.woolFace, 0.9, 1)
    ]),
    sailBoat: join([shade(geo.hull.clone(), 0.78, 1.04), own(geo.sail.clone().scale(1, 1, 1), C.sail, 0.9, 1.05), own(geo.mast.clone(), C.carDark, 1, 1)]),
    motorBoat: join([
      shade(slab([[-0.03, 0.012], [-0.028, 0], [0.018, 0], [0.04, 0.014]], 0.024, 0.003), 0.78, 1.04),
      own(box(0.022, 0.0022, 0.02, 0, 0.0128, -0.004), C.motorBoat, 0.95, 1), own(box(0.012, 0.008, 0.016, 0, 0.017, -0.006), C.motorBoat, 0.85, 1.05),
      own(box(0.0125, 0.005, 0.0012, 0, 0.0185, 0.0024).rotateX(-0.5).translate(0, 0.0012, 0.001), C.carGlass, 1, 1), own(box(0.004, 0.006, 0.004, 0, 0.012, -0.03), C.carDark, 1, 1)
    ]),
    plane: [C.planeStripe, C.canvas[1]].map((stripe) => join([   // a little plane, in each of its stripes
      own(cyl(0.0042, 0.0026, 0.04, 10).rotateX(Math.PI / 2).translate(0, 0, -0.022), C.plane, 0.85, 1.05), own(cone(0.0042, 0.006, 0, 10).rotateX(Math.PI / 2).translate(0, 0, 0.018), C.plane, 0.9, 1.05),
      own(box(0.054, 0.0012, 0.009, 0, 0.0005, 0.004), C.plane, 0.9, 1.05), own(box(0.054, 0.0013, 0.002, 0, 0.0006, 0.0003), stripe, 1, 1),
      own(box(0.018, 0.001, 0.0055, 0, 0.0015, -0.02), C.plane, 0.9, 1.05), own(box(0.0012, 0.009, 0.006, 0, 0.005, -0.02), stripe, 0.9, 1.05),
      own(box(0.0046, 0.0026, 0.007, 0, 0.0038, 0.008), C.carGlass, 1, 1)
    ])),
    propeller: join([own(box(0.016, 0.0016, 0.0006), C.carDark, 1, 1), own(roundBall(0.0012, 0, 0, 0, 0.0005), C.planeStripe, 1, 1)]),
    // the airport's, in scene units, each facing the apron (+z): a hangar under an arched roof, its doorway open; the
    // terminal, a glass front under a roof out over it and an upper floor; the control tower, a glass cab on a shaft;
    // a windsock, its sock blowing along +x
    hangar: join([
      own(new T3.CylinderGeometry(0.13, 0.13, 0.18, 18, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.7, 1), C.metal, 0.78, 1.05),
      ...[-0.06, 0, 0.06].map((z) => own(new T3.CylinderGeometry(0.1315, 0.1315, 0.004, 18, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(0, 0, z), C.steel, 0.85, 1)),
      own(box(0.16, 0.06, 0.003, 0, 0.03, 0.0905), C.carDark, 1, 1),
      ...[-1, 1].map((sd) => own(box(0.04, 0.056, 0.004, sd * 0.1, 0.028, 0.093), C.steel, 0.85, 1)),
      lights(own(box(0.05, 0.008, 0.002, 0, 0.068, 0.0915), C.lamp, 1, 1)),
      own(box(0.27, 0.004, 0.19, 0, -0.002, 0), C.stone, 0.75, 0.85)
    ]),
    terminal: join([
      own(box(0.3, 0.04, 0.09, 0, 0.02, 0), C.base, 0.84, 1.02),
      lights(own(box(0.28, 0.026, 0.002, 0, 0.019, 0.0455), C.window, 1, 1)),
      ...[-0.1, -0.05, 0, 0.05, 0.1].map((x) => own(box(0.003, 0.03, 0.003, x, 0.02, 0.046), C.base, 0.9, 1)),
      own(box(0.32, 0.005, 0.112, 0, 0.0425, 0.009), C.metal, 0.9, 1.05),
      own(box(0.16, 0.022, 0.06, -0.05, 0.056, -0.01), C.base, 0.84, 1.02),
      lights(own(box(0.15, 0.01, 0.002, -0.05, 0.057, 0.0205), C.window, 1, 1)),
      own(box(0.17, 0.004, 0.07, -0.05, 0.069, -0.01), C.metal, 0.9, 1.05),
      own(box(0.09, 0.014, 0.003, 0.08, 0.052, 0.062), C.stripe, 0.95, 1.05),
      lights(own(box(0.05, 0.026, 0.002, 0.06, 0.013, -0.0455), C.window, 1, 1)),
      own(box(0.31, 0.004, 0.1, 0, -0.002, 0), C.stone, 0.75, 0.85)
    ]),
    controlTower: join([
      own(box(0.05, 0.03, 0.04, 0, 0.015, 0), C.base, 0.84, 1.02), lights(own(box(0.03, 0.01, 0.002, 0, 0.018, 0.0205), C.window, 1, 1)),
      own(cyl(0.011, 0.014, 0.13, 10), C.base, 0.82, 1.04),
      own(cyl(0.017, 0.017, 0.006, 10, 0, 0.126), C.stripe, 0.9, 1.05),
      lights(own(cyl(0.025, 0.019, 0.026, 8, 0, 0.132), C.window, 1, 1)),
      own(cyl(0.028, 0.028, 0.004, 8, 0, 0.158), C.metal, 0.9, 1.05),
      own(cyl(0.001, 0.001, 0.022, 4, 0, 0.162), C.steel, 0.9, 1),
      lights(own(roundBall(0.0024, 1, 0, 0.185, 0), C.beacon, 1, 1))
    ]),
    // the runway's lights: a lamp on a stub along each edge, and green ones across each end
    runwayLight: join([own(cyl(0.0011, 0.0013, 0.004, 6), C.steel, 0.9, 1), lights(own(roundBall(0.0028, 0, 0, 0.0062, 0), C.lamp, 1, 1))]),
    runwayEnd: join([own(cyl(0.0011, 0.0013, 0.004, 6), C.steel, 0.9, 1), lights(own(roundBall(0.0028, 0, 0, 0.0062, 0), C.runwayEnd, 1, 1))]),
    windsock: join([
      own(cyl(0.0009, 0.0011, 0.05, 5), C.steel, 0.9, 1),
      own(new T3.CylinderGeometry(0.0035, 0.0045, 0.012, 8, 1, true).rotateZ(-Math.PI / 2).translate(0.0068, 0.046, 0), C.canvas[0], 0.9, 1.05),
      own(new T3.CylinderGeometry(0.0025, 0.0035, 0.012, 8, 1, true).rotateZ(-Math.PI / 2).translate(0.0188, 0.046, 0), C.base, 0.9, 1.05)
    ]),
    // the Moon's base, in scene units, each facing its front (+z): a dome with ribs over it, lit windows and an airlock;
    // a tube one long along z (drawn as long as the gap it spans), ribbed, on its feet; a solar panel tilted to the sky;
    // a radio dish; the landing pad, its ring and cross painted, lamps round it; a lander in gold foil on four legs; a
    // rover on six wheels; a flag
    moonDome: join([
      own(new T3.SphereGeometry(0.07, 22, 10, 0, TAU, 0, Math.PI / 2), C.base, 0.8, 1.05),
      ...[0, Math.PI / 2].map((a) => own(new T3.TorusGeometry(0.0702, 0.0016, 4, 22, Math.PI).rotateY(a), C.metal, 0.85, 1)),
      own(cyl(0.0735, 0.076, 0.006, 22), C.steel, 0.85, 1),
      ...[-1.1, -0.45, 0.45, 1.1, 2.4, -2.4].map((a) => lights(own(box(0.013, 0.007, 0.003).rotateY(a).translate(Math.sin(a) * 0.0655, 0.024, Math.cos(a) * 0.0655), C.window, 1, 1))),
      own(new T3.CylinderGeometry(0.017, 0.017, 0.032, 12).rotateX(Math.PI / 2).translate(0, 0.017, 0.072), C.base, 0.82, 1.04),
      own(box(0.018, 0.022, 0.002, 0, 0.012, 0.0885), C.carDark, 1, 1),
      lights(own(box(0.012, 0.003, 0.002, 0, 0.03, 0.0885), C.lamp, 1, 1)),
      own(cyl(0.0012, 0.0012, 0.03, 5, 0, 0.068, 0), C.steel, 0.9, 1), lights(own(roundBall(0.0024, 0, 0, 0.1, 0), C.beacon, 1, 1))
    ]),
    moonTube: join([
      own(new T3.CylinderGeometry(0.011, 0.011, 1, 12).rotateX(Math.PI / 2).translate(0, 0.016, 0), C.base, 0.8, 1.05),
      ...[-0.3, 0, 0.3].map((z) => own(new T3.CylinderGeometry(0.0125, 0.0125, 0.05, 12).rotateX(Math.PI / 2).translate(0, 0.016, z), C.metal, 0.85, 1)),
      ...[-0.3, 0.3].map((z) => own(box(0.016, 0.006, 0.05, 0, 0.003, z), C.steel, 0.85, 1))
    ]),
    moonSolar: join([
      own(cyl(0.0018, 0.0022, 0.022, 6), C.steel, 0.9, 1),
      own(box(0.066, 0.003, 0.04).rotateX(-0.55).translate(0, 0.026, 0), C.steel, 0.85, 1),
      own(box(0.062, 0.0012, 0.036).rotateX(-0.55).translate(0, 0.0278, 0.001), C.solar, 0.9, 1.25),
      ...[-0.0105, 0.0105].map((x) => own(box(0.0008, 0.0014, 0.036).rotateX(-0.55).translate(x, 0.0284, 0.0012), C.metal, 1, 1))
    ]),
    moonDish: join([
      own(box(0.022, 0.008, 0.022, 0, 0.004, 0), C.steel, 0.85, 1), own(cyl(0.003, 0.004, 0.03, 6, 0, 0.006, 0), C.metal, 0.85, 1),
      own(new T3.CylinderGeometry(0.03, 0.007, 0.012, 18).rotateX(0.6).translate(0, 0.042, 0.004), C.base, 0.82, 1.05),
      own(cyl(0.0012, 0.0012, 0.026, 4).rotateX(0.6).translate(0, 0.046, 0.004), C.steel, 0.9, 1), lights(own(roundBall(0.0022, 0, 0, 0.068, 0.017), C.beacon, 1, 1))
    ]),
    moonPad: join([
      own(cyl(0.068, 0.071, 0.004, 28), C.apron, 0.85, 1),
      own(cyl(0.052, 0.052, 0.0008, 28, 0, 0.004, 0), C.taxiLine, 1, 1), own(cyl(0.046, 0.046, 0.0012, 28, 0, 0.004, 0), C.apron, 0.95, 1),
      own(box(0.05, 0.0014, 0.008, 0, 0.0045, 0), C.taxiLine, 1, 1), own(box(0.008, 0.0014, 0.05, 0, 0.0045, 0), C.taxiLine, 1, 1),
      ...[0, 1, 2, 3, 4, 5].map((k) => lights(own(roundBall(0.0026, 0, Math.cos(k * TAU / 6) * 0.064, 0.0055, Math.sin(k * TAU / 6) * 0.064), C.runwayEnd, 1, 1)))
    ]),
    moonLander: join([
      ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => [
        own(box(0.0024, 0.034, 0.0024).rotateZ(a * 0.42).rotateX(-b * 0.42).translate(a * 0.022, 0.016, b * 0.022), C.steel, 0.85, 1),
        own(cyl(0.006, 0.0065, 0.002, 8, a * 0.029, 0, b * 0.029), C.metal, 0.85, 1)
      ]),
      own(cone(0.011, 0.012, 0.01), C.carDark, 0.9, 1),
      own(box(0.036, 0.018, 0.036, 0, 0.026, 0), C.foil, 0.82, 1.12),
      own(cyl(0.017, 0.015, 0.02, 8, 0, 0.035, 0), C.base, 0.85, 1.05),
      lights(own(box(0.008, 0.006, 0.002, 0, 0.045, 0.016), C.window, 1, 1)),
      own(cyl(0.001, 0.001, 0.02, 4, 0.01, 0.055, 0), C.steel, 0.9, 1), own(new T3.CylinderGeometry(0.008, 0.002, 0.004, 10).translate(0.01, 0.076, 0), C.base, 0.85, 1)
    ]),
    moonRover: join([
      ...[-0.015, 0, 0.015].flatMap((z) => [-1, 1].map((sd) => own(new T3.CylinderGeometry(0.0062, 0.0062, 0.005, 10).rotateZ(Math.PI / 2).translate(sd * 0.017, 0.0062, z), C.carDark, 1, 1))),
      own(box(0.03, 0.008, 0.044, 0, 0.012, 0), C.base, 0.82, 1.05),
      own(box(0.028, 0.0012, 0.03, 0, 0.0168, -0.006), C.solar, 0.9, 1.2),
      own(box(0.014, 0.008, 0.01, 0, 0.02, 0.014), C.base, 0.85, 1.05), lights(own(box(0.01, 0.004, 0.002, 0, 0.021, 0.0192), C.window, 1, 1)),
      own(cyl(0.001, 0.001, 0.02, 4, -0.01, 0.016, 0.016), C.steel, 0.9, 1), own(box(0.006, 0.004, 0.004, -0.01, 0.037, 0.016), C.metal, 0.9, 1)
    ]),
    moonFlag: join([
      own(cyl(0.0008, 0.0009, 0.05, 5), C.steel, 0.9, 1),
      own(box(0.026, 0.0006, 0.0008, 0.013, 0.0495, 0), C.steel, 0.9, 1),
      own(box(0.026, 0.015, 0.0007, 0.013, 0.0415, 0), C.canvas[2], 0.95, 1.05), own(roundBall(0.0036, 1, 0.013, 0.0415, 0.0006, 1, 1, 0.3), C.carDark, 1, 1)
    ]),
    // the rest of the Moon's sites, in scene units, facing their front (+z). At the base: a dome half printed out of
    // regolith in rings, the printer's gantry over it and a robot arm beside; the rovers' garage, two bays under solar
    // panels, a charger at each with a green light.
    moonPrint: join([
      ...[0, 1, 2, 3, 4, 5].map((k) => { const y0 = k * 0.0085, r0 = Math.sqrt(0.07 * 0.07 - y0 * y0), r1 = Math.sqrt(0.07 * 0.07 - (y0 + 0.0085) * (y0 + 0.0085));
        return own(new T3.CylinderGeometry(r1, r0, 0.0085, 22, 1, k > 0 && k < 5, 0, k === 5 ? TAU * 0.6 : TAU).translate(0, y0 + 0.00425, 0), C.regolith, 0.78 + k * 0.03, 1.02); }),
      own(cyl(0.0735, 0.076, 0.006, 22), C.steel, 0.85, 1),
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => own(box(0.004, 0.09, 0.004, a * 0.082, 0.045, b * 0.082), C.canvas[2], 0.85, 1.05)),
      ...[-1, 1].map((a) => own(box(0.168, 0.004, 0.005, 0, 0.09, a * 0.082), C.canvas[2], 0.85, 1.05)),
      own(box(0.006, 0.005, 0.168, 0.02, 0.087, 0), C.canvas[2], 0.85, 1.05), own(box(0.012, 0.012, 0.012, 0.02, 0.078, 0.03), C.steel, 0.85, 1),
      own(cyl(0.0015, 0.001, 0.02, 5, 0.02, 0.052, 0.03), C.carDark, 1, 1), lights(own(roundBall(0.002, 0, 0.02, 0.05, 0.03), C.fire, 1, 1)),
      own(cyl(0.008, 0.009, 0.008, 8, 0.07, 0, 0.07), C.steel, 0.85, 1),
      own(box(0.004, 0.045, 0.004).translate(0, 0.0225, 0).rotateX(-0.5).translate(0.07, 0.008, 0.07), C.base, 0.85, 1.05),
      own(box(0.004, 0.035, 0.004).translate(0, 0.0175, 0).rotateX(-2.1).translate(0.07, 0.047, 0.05), C.base, 0.85, 1.05)
    ]),
    moonGarage: join([
      own(box(0.12, 0.05, 0.07, 0, 0.025, -0.004), C.base, 0.8, 1.04),
      ...[-0.03, 0.03].map((x) => own(box(0.046, 0.034, 0.002, x, 0.018, 0.0315), C.carDark, 1, 1)),
      ...[-0.03, 0.03].map((x) => lights(own(box(0.03, 0.003, 0.002, x, 0.039, 0.0315), C.lamp, 1, 1))),
      own(box(0.124, 0.004, 0.074, 0, 0.052, -0.004), C.steel, 0.85, 1),
      ...[-0.03, 0.03].map((x) => own(box(0.054, 0.0015, 0.06, x, 0.0545, -0.004).rotateX(-0.12), C.solar, 0.9, 1.25)),
      ...[-0.058, 0.002, 0.058].map((x) => own(box(0.005, 0.016, 0.005, x, 0.008, 0.05), C.steel, 0.85, 1)),
      ...[-0.058, 0.002, 0.058].map((x) => lights(own(roundBall(0.0022, 0, x, 0.0175, 0.0525), C.runwayEnd, 1, 1)))
    ]),
    // the monorail: a station at each end (a platform beside the beam under a canopy, a buffer at the beam's end), a
    // pylon one high (drawn as tall as it stands) with the saddle on top, the beam one long along z, and the train
    moonStation: join([                                         // (drawn from the beam's height: the deck runs back along it)
      own(box(0.026, 0.006, 0.1, 0.021, 0.001, -0.05), C.stone, 0.8, 1), own(box(0.028, 0.0015, 0.102, 0.021, 0.0045, -0.05), C.metal, 0.9, 1),
      own(box(0.0016, 0.0016, 0.1, 0.0086, 0.0055, -0.05), C.stripe, 0.9, 1.05),
      ...[-0.09, -0.01].map((z) => own(box(0.003, 0.05, 0.003, 0.032, 0.03, z), C.steel, 0.85, 1)),
      own(box(0.044, 0.003, 0.11, 0.016, 0.056, -0.05), C.base, 0.85, 1.05), lights(own(box(0.004, 0.002, 0.08, 0.02, 0.054, -0.05), C.lamp, 1, 1)),
      own(box(0.013, 0.016, 0.005, 0, 0.012, 0.004), C.stripe, 0.9, 1.05), lights(own(roundBall(0.0022, 0, 0, 0.022, 0.006), C.tail, 1, 1))
    ]),
    stationLeg: join([                                          // (one high: the lift tower and the posts under the deck)
      own(box(0.014, 1, 0.014, 0.043, 0.5, -0.05), C.base, 0.8, 1.04), lights(own(box(0.004, 1, 0.0015, 0.043, 0.5, -0.0425).scale(1, 0.9, 1), C.window, 1, 1)),
      ...[-0.09, -0.01].map((z) => own(box(0.005, 1, 0.005, 0.021, 0.5, z), C.steel, 0.85, 1))
    ]),
    railPylon: join([own(box(0.007, 1, 0.007, 0, 0.5, 0), C.base, 0.8, 1), own(box(0.011, 1, 0.011, 0, 0.5, 0).scale(1, 0.03, 1), C.steel, 0.85, 1)]),
    railSaddle: join([own(box(0.014, 0.004, 0.012, 0, -0.002, 0), C.steel, 0.85, 1)]),
    railBeam: join([own(box(0.009, 0.006, 1, 0, 0.003, 0), C.base, 0.85, 1.04), own(box(0.0094, 0.0012, 1, 0, 0.0015, 0), C.steel, 0.9, 1)]),
    moonTrain: join([
      ...[-0.023, 0.023].flatMap((z, k) => [
        own(box(0.014, 0.012, 0.04, 0, 0.012, z), C.base, 0.82, 1.05),
        own(box(0.0144, 0.0025, 0.0404, 0, 0.0085, z), C.stripe, 0.9, 1.05),
        lights(own(box(0.0146, 0.004, 0.032, 0, 0.0145, z), C.window, 1, 1)),
        own(box(0.01, 0.006, 0.036, 0, 0.004, z), C.steel, 0.85, 1)
      ]),
      own(roundBall(0.007, 1, 0, 0.012, 0.043, 1, 0.85, 0.7), C.base, 0.82, 1.05), own(roundBall(0.007, 1, 0, 0.012, -0.043, 1, 0.85, 0.7), C.base, 0.82, 1.05),
      lights(own(box(0.008, 0.003, 0.002, 0, 0.013, 0.048), C.lamp, 1, 1)), lights(own(box(0.008, 0.003, 0.002, 0, 0.013, -0.048), C.tail, 1, 1))
    ]),
    // the mine: the hopper the train is loaded from, a conveyor one long along z rising to its high end (+z), the digger
    // on its tracks with a bucket wheel out front, a pile of ore
    moonHopper: join([
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => own(box(0.003, 0.05, 0.003, a * 0.014, 0.025, b * 0.014), C.steel, 0.85, 1)),
      own(new T3.CylinderGeometry(0.026, 0.008, 0.03, 4).rotateY(Math.PI / 4).translate(0, 0.065, 0), C.canvas[2], 0.8, 1.05),
      own(box(0.03, 0.004, 0.03, 0, 0.048, 0), C.steel, 0.85, 1), own(box(0.008, 0.012, 0.008, 0, 0.044, 0), C.carDark, 1, 1),
      own(cyl(0.012, 0.016, 0.006, 4, 0, 0.08, 0).rotateY(Math.PI / 4), C.ore, 0.8, 1)
    ]),
    moonConveyor: join([
      own(box(0.012, 0.003, 1, 0, 0, 0), C.steel, 0.85, 1), own(box(0.009, 0.0012, 1, 0, 0.002, 0), C.carDark, 1, 1),
      ...[-0.3, -0.05, 0.2, 0.42].map((z) => own(box(0.005, 0.004, 0.05, 0, 0.004, z), C.ore, 0.8, 1))
    ].map((g) => g.applyMatrix4(new T3.Matrix4().set(1, 0, 0, 0, 0, 1, 0.07, 0.045, 0, 0, 1, 0, 0, 0, 0, 1))).concat(
      [-0.42, 0, 0.42].map((z) => own(box(0.003, 0.045 + 0.07 * z, 0.02, 0.005, (0.045 + 0.07 * z) / 2, z), C.steel, 0.85, 1)),
      [-0.42, 0, 0.42].map((z) => own(box(0.003, 0.045 + 0.07 * z, 0.02, -0.005, (0.045 + 0.07 * z) / 2, z), C.steel, 0.85, 1)))),
    moonDigger: join([
      ...[-1, 1].map((a) => own(box(0.012, 0.012, 0.064, a * 0.02, 0.006, 0), C.carDark, 1, 1)),
      own(box(0.044, 0.024, 0.05, 0, 0.024, -0.004), C.canvas[2], 0.8, 1.05), own(box(0.046, 0.004, 0.052, 0, 0.038, -0.004), C.steel, 0.85, 1),
      own(box(0.02, 0.018, 0.02, -0.01, 0.047, -0.012), C.base, 0.85, 1.05), lights(own(box(0.016, 0.008, 0.002, -0.01, 0.049, -0.0015), C.window, 1, 1)),
      own(box(0.008, 0.008, 0.05).translate(0, 0, 0.025).rotateX(0.32).translate(0.01, 0.036, 0.012), C.canvas[2], 0.85, 1.05),
      own(new T3.CylinderGeometry(0.022, 0.022, 0.008, 12).rotateZ(Math.PI / 2).translate(0.01, 0.024, 0.07), C.steel, 0.85, 1),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => own(box(0.01, 0.007, 0.007, 0.01, 0.024 + Math.sin(k * TAU / 8) * 0.023, 0.07 + Math.cos(k * TAU / 8) * 0.023).rotateX(0), C.carDark, 1, 1))
    ]),
    moonOre: join([
      own(cone(0.04, 0.03, 0, 9), C.ore, 0.72, 1.02),
      ...[[0.03, 0.02], [-0.032, 0.012], [0.012, -0.034], [-0.02, -0.026]].map(([x, z]) => own(new T3.IcosahedronGeometry(0.006, 0).translate(x, 0.004, z), C.ore, 0.75, 1))
    ]),
    // the spaceport: the launch pad and its mount, the rocket, the service tower (its arm reaches out front to the
    // rocket), the tanks (oxygen and fuel, joined by pipes), the cargo depot (containers under a gantry crane)
    moonLaunch: join([
      own(cyl(0.085, 0.09, 0.006, 28), C.apron, 0.82, 1), own(cyl(0.07, 0.07, 0.0008, 28, 0, 0.006, 0), C.taxiLine, 1, 1), own(cyl(0.066, 0.066, 0.0012, 28, 0, 0.006, 0), C.apron, 0.9, 1),
      own(box(0.04, 0.0014, 0.16, 0, 0.0062, 0), C.carDark, 1, 1),
      ...[0, 1, 2, 3].map((k) => own(box(0.005, 0.016, 0.005, Math.cos(k * TAU / 4 + 0.785) * 0.024, 0.014, Math.sin(k * TAU / 4 + 0.785) * 0.024), C.steel, 0.85, 1)),
      ...[0, 1, 2, 3, 4, 5].map((k) => lights(own(roundBall(0.0026, 0, Math.cos(k * TAU / 6) * 0.082, 0.0075, Math.sin(k * TAU / 6) * 0.082), C.beacon, 1, 1)))
    ]),
    moonRocket: join([
      own(new T3.CylinderGeometry(0.009, 0.013, 0.014, 12).translate(0, 0.009, 0), C.carDark, 1, 1),
      own(cyl(0.017, 0.017, 0.15, 16, 0, 0.016, 0), C.base, 0.8, 1.05),
      own(cyl(0.0172, 0.0172, 0.008, 16, 0, 0.09, 0), C.carDark, 1, 1), own(cyl(0.0172, 0.0172, 0.004, 16, 0, 0.03, 0), C.stripe, 0.9, 1.05),
      own(cone(0.017, 0.05, 0.166, 16), C.base, 0.85, 1.05), own(cone(0.0055, 0.016, 0.2, 10), C.stripe, 0.9, 1.05),
      ...[0, 1, 2, 3].map((k) => own(box(0.002, 0.034, 0.016).translate(0, 0.024, 0.022).rotateY(k * TAU / 4 + 0.785), C.stripe, 0.85, 1.05)),
      ...[0.125, 0.14].map((y) => lights(own(box(0.006, 0.004, 0.002, 0, y, 0.0171), C.window, 1, 1)))
    ]),
    moonGantry: join([
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => own(box(0.004, 0.23, 0.004, a * 0.013, 0.115, b * 0.013), C.stripe, 0.8, 1.05)),
      ...Array.from({ length: 6 }, (_, k) => own(box(0.03, 0.003, 0.03, 0, 0.02 + k * 0.04, 0), C.steel, 0.85, 1)),
      ...Array.from({ length: 5 }, (_, k) => [-1, 1].map((a) => own(box(0.0025, 0.05, 0.0025).rotateZ(0.6 * a).translate(0, 0.04 + k * 0.04, a * 0.013), C.stripe, 0.85, 1.05))).flat(),
      own(box(0.008, 0.006, 0.075, 0, 0.17, 0.05), C.steel, 0.85, 1), own(box(0.012, 0.012, 0.01, 0, 0.172, 0.088), C.base, 0.85, 1.05),
      own(cyl(0.001, 0.001, 0.03, 4, 0, 0.23, 0), C.steel, 0.9, 1), lights(own(roundBall(0.003, 0, 0, 0.262, 0), C.beacon, 1, 1))
    ]),
    moonTanks: join([
      ...[[-1, -1, 1], [1, -1, 0], [-1, 1, 0], [1, 1, 1]].flatMap(([a, b, k]) => [
        ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([u, v]) => own(box(0.002, 0.016, 0.002, a * 0.032 + u * 0.012, 0.008, b * 0.032 + v * 0.012), C.steel, 0.85, 1)),
        own(new T3.SphereGeometry(0.022, 16, 10).translate(a * 0.032, 0.036, b * 0.032), C.base, 0.8, 1.05),
        own(new T3.CylinderGeometry(0.0225, 0.0225, 0.005, 16, 1, true).translate(a * 0.032, 0.036, b * 0.032), SCENE.canvas[k ? 1 : 0], 0.9, 1.05)
      ]),
      own(box(0.066, 0.004, 0.004, 0, 0.012, -0.032), C.steel, 0.85, 1), own(box(0.066, 0.004, 0.004, 0, 0.012, 0.032), C.steel, 0.85, 1),
      own(box(0.004, 0.004, 0.066, 0, 0.012, 0), C.steel, 0.85, 1), own(box(0.08, 0.004, 0.004, 0.04, 0.004, 0), C.steel, 0.85, 1)
    ]),
    moonCargo: join([
      own(box(0.17, 0.003, 0.08, 0, 0.0015, 0), C.apron, 0.85, 1),
      ...[[-0.045, -0.018, 0, 0], [-0.045, 0.018, 0, 1], [0, -0.018, 0, 2], [0, 0.018, 0, 3], [0.045, -0.018, 0, 1], [-0.045, -0.018, 1, 3], [0, 0.018, 1, 0], [0.045, 0.018, 0, 2]].map(([x, z, lv, c]) =>
        own(box(0.04, 0.016, 0.03, x, 0.011 + lv * 0.0165, z), [SCENE.stripe, SCENE.canvas[1], SCENE.canvas[2], SCENE.base][c], 0.78, 1.05)),
      ...[-1, 1].flatMap((a) => [-1, 1].map((b) => own(box(0.004, 0.07, 0.004, a * 0.078, 0.035, b * 0.036), C.canvas[2], 0.85, 1.05))),
      ...[-1, 1].map((b) => own(box(0.164, 0.005, 0.005, 0, 0.07, b * 0.036), C.canvas[2], 0.85, 1.05)),
      own(box(0.014, 0.008, 0.078, 0.02, 0.066, 0), C.steel, 0.85, 1), own(cyl(0.0006, 0.0006, 0.024, 4, 0.02, 0.038, 0), C.carDark, 1, 1),
      own(box(0.01, 0.003, 0.008, 0.02, 0.037, 0), C.stripe, 0.9, 1)
    ]),
    // the solar farm's box; the science station: its hut (a can on its side on legs, a panel on top), the sensor mast,
    // the seismometer under its foil, the laser mirror on its stand
    moonBox: join([
      own(box(0.022, 0.02, 0.014, 0, 0.01, 0), C.base, 0.82, 1.04), own(box(0.018, 0.004, 0.002, 0, 0.014, 0.0071), C.steel, 0.9, 1),
      lights(own(roundBall(0.0018, 0, 0.007, 0.0045, 0.0072), C.runwayEnd, 1, 1)), own(box(0.026, 0.003, 0.018, 0, 0.0215, 0), C.steel, 0.85, 1)
    ]).scale(1.4, 1.4, 1.4),
    moonHut: join([
      ...[-0.022, 0.022].map((x) => own(box(0.004, 0.012, 0.026, x, 0.006, 0), C.steel, 0.85, 1)),
      own(new T3.CylinderGeometry(0.017, 0.017, 0.064, 16).rotateZ(Math.PI / 2).translate(0, 0.028, 0), C.base, 0.8, 1.05),
      ...[-0.033, 0.033].map((x) => own(new T3.CylinderGeometry(0.0175, 0.0175, 0.003, 16).rotateZ(Math.PI / 2).translate(x, 0.028, 0), C.steel, 0.85, 1)),
      ...[-0.012, 0.004].map((x) => lights(own(box(0.008, 0.006, 0.003, x, 0.03, 0.0158), C.window, 1, 1))),
      own(box(0.012, 0.016, 0.003, 0.02, 0.024, 0.0165), C.carDark, 1, 1),
      own(box(0.002, 0.012, 0.002, 0, 0.049, 0), C.steel, 0.9, 1), own(box(0.05, 0.0015, 0.024, 0, 0.056, 0).rotateX(-0.3), C.solar, 0.9, 1.25)
    ]).scale(1.5, 1.5, 1.5),
    moonMast: join([
      own(cyl(0.0012, 0.0016, 0.09, 6), C.steel, 0.85, 1), own(cyl(0.008, 0.009, 0.003, 8), C.steel, 0.85, 1),
      ...[0.035, 0.06].map((y, k) => own(box(0.007, 0.006, 0.007, k ? -0.004 : 0.004, y, 0), C.base, 0.85, 1.05)),
      own(new T3.CylinderGeometry(0.008, 0.002, 0.004, 10).rotateX(0.7).translate(0, 0.075, 0.004), C.base, 0.85, 1.05),
      lights(own(roundBall(0.0022, 0, 0, 0.092, 0), C.beacon, 1, 1))
    ]).scale(1.4, 1.4, 1.4),
    moonSeismo: join([
      own(cyl(0.011, 0.012, 0.002, 12), C.steel, 0.85, 1), own(new T3.SphereGeometry(0.008, 12, 6, 0, TAU, 0, Math.PI / 2).translate(0, 0.002, 0), C.foil, 0.85, 1.15),
      own(box(0.0012, 0.0012, 0.03, 0, 0.0008, 0.025), C.carDark, 1, 1)
    ]).scale(1.8, 1.8, 1.8),
    moonMirror: join([
      ...[-1, 1].map((a) => own(box(0.0015, 0.014, 0.0015, a * 0.009, 0.007, 0), C.steel, 0.9, 1)),
      own(box(0.024, 0.0025, 0.02).rotateX(-0.6).translate(0, 0.016, 0), C.steel, 0.85, 1),
      ...[-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => own(box(0.006, 0.001, 0.005).translate(a * 0.007, 0.0015, b * 0.006).rotateX(-0.6).translate(0, 0.016, 0), C.carGlass, 1, 1.4)))
    ]).scale(1.8, 1.8, 1.8),
    // the way down into a lava tube: a rim of rock round the dark of the hole, a ramp down into it from the front,
    // lamps along both its sides, and a frame over its top with a light
    moonCave: join([
      ...Array.from({ length: 14 }, (_, k) => { const a = k * TAU / 14; return a > 1.2 && a < 1.95 ? null : own(new T3.IcosahedronGeometry(0.018 + (k % 3) * 0.004, 0).scale(1, 0.55, 1).translate(Math.cos(a) * 0.066, 0.004, Math.sin(a) * 0.066), C.caveRock, 0.7, 1); }).filter(Boolean),
      own(cyl(0.062, 0.058, 0.0016, 22), C.hole, 1, 1), own(cyl(0.045, 0.04, 0.002, 22, 0, 0.0006, 0), C.hole, 0.5, 0.6),
      own(box(0.024, 0.002, 0.075).rotateX(-0.16).translate(0, 0.0055, 0.045), C.regolith, 0.8, 1),
      ...[0.02, 0.04, 0.06, 0.078].flatMap((z) => [-1, 1].map((a) => lights(own(roundBall(0.0018, 0, a * 0.014, 0.004 + (z - 0.008) * 0.16, z), C.lamp, 1, 1)))),
      ...[-1, 1].map((a) => own(box(0.003, 0.034, 0.003, a * 0.016, 0.017, 0.085), C.steel, 0.85, 1)), own(box(0.035, 0.004, 0.004, 0, 0.034, 0.085), C.steel, 0.85, 1),
      lights(own(box(0.012, 0.003, 0.003, 0, 0.031, 0.085), C.lamp, 1, 1))
    ]),
    // an astronaut in a white suit: a helmet with a gold visor, a pack on the back; legs and arms swing as it hops
    astro: join([
      ...[[0.0018, 1], [-0.0018, -1]].map(([x, s]) => limb(own(box(0.0026, 0.0088, 0.0028, x, 0.0044, 0), C.base, 0.8, 1), s * 0.0088)),
      own(box(0.0068, 0.0084, 0.0044, 0, 0.0128, 0), C.base, 0.82, 1.04), own(box(0.0056, 0.0074, 0.0028, 0, 0.0132, -0.0035), C.metal, 0.8, 1),
      ...[[0.0044, -1], [-0.0044, 1]].map(([x, s]) => limb(own(box(0.0019, 0.0068, 0.002, x, 0.0128, 0), C.base, 0.82, 1), s * 0.016)),
      own(roundBall(0.0036, 1, 0, 0.0204, 0), C.base, 0.85, 1.05), own(roundBall(0.0026, 1, 0, 0.0204, 0.0016, 1, 0.8, 0.8), C.foil, 0.9, 1.25),
      own(box(0.0046, 0.0012, 0.0002, 0, 0.0128, 0.0023), C.stripe, 1, 1)
    ]),
    // the cargo ship that crash-lands on the Moon (a disaster): a long white hull, nose forward (+z), a cockpit, a gold
    // foil band, two engine pods and three engines behind, short wings and a tail fin; about 0.3 long
    cargoShip: join([
      own(new T3.CylinderGeometry(0.034, 0.034, 0.2, 14).rotateX(Math.PI / 2).translate(0, 0.04, 0), C.base, 0.8, 1.05),
      own(new T3.ConeGeometry(0.034, 0.075, 14).rotateX(Math.PI / 2).translate(0, 0.04, 0.1375), C.base, 0.82, 1.05),
      own(new T3.CylinderGeometry(0.0345, 0.0345, 0.016, 14).rotateX(Math.PI / 2).translate(0, 0.04, 0.03), C.stripe, 0.9, 1.05),
      own(new T3.CylinderGeometry(0.0355, 0.0355, 0.05, 14).rotateX(Math.PI / 2).translate(0, 0.04, -0.055), C.foil, 0.85, 1.2),
      lights(own(box(0.03, 0.01, 0.018, 0, 0.066, 0.11).rotateX(-0.35), C.window, 1, 1)),
      ...[-1, 1].flatMap((a) => [
        own(new T3.CylinderGeometry(0.014, 0.014, 0.12, 10).rotateX(Math.PI / 2).translate(a * 0.056, 0.028, -0.03), C.base, 0.8, 1.05),
        own(new T3.CylinderGeometry(0.0142, 0.0142, 0.012, 10).rotateX(Math.PI / 2).translate(a * 0.056, 0.028, 0.02), C.stripe, 0.9, 1.05),
        own(box(0.03, 0.006, 0.03, a * 0.04, 0.03, -0.03), C.steel, 0.85, 1),
        own(box(0.06, 0.004, 0.05, a * 0.09, 0.03, -0.06).rotateZ(a * -0.12), C.base, 0.82, 1.05),
        own(new T3.CylinderGeometry(0.008, 0.013, 0.02, 10).rotateX(-Math.PI / 2).translate(a * 0.056, 0.028, -0.1), C.carDark, 1, 1)
      ]),
      ...[-0.018, 0, 0.018].map((x, k) => own(new T3.CylinderGeometry(0.009, 0.015, 0.026, 10).rotateX(-Math.PI / 2).translate(x, k === 1 ? 0.05 : 0.032, -0.112), C.carDark, 1, 1)),
      own(box(0.004, 0.045, 0.05, 0, 0.09, -0.075), C.stripe, 0.85, 1.05),
      ...[[0.02, 0.06], [-0.02, 0.06]].map(([x, z]) => lights(own(roundBall(0.0025, 0, x, 0.075, z), C.beacon, 1, 1)))
    ]),
    // a satellite: a body in gold foil, a wing of solar panels each side, a dish
    satellite: join([
      own(box(0.012, 0.012, 0.016), C.foil, 0.85, 1.2),
      ...[-1, 1].flatMap((a) => [own(box(0.008, 0.001, 0.001, a * 0.01, 0, 0), C.steel, 0.9, 1), own(box(0.03, 0.0008, 0.012, a * 0.029, 0, 0), C.solar, 0.9, 1.3)]),
      own(new T3.CylinderGeometry(0.007, 0.002, 0.003, 12).rotateX(Math.PI / 2).translate(0, 0, 0.0095), C.base, 0.85, 1.05),
      own(cyl(0.0004, 0.0004, 0.01, 4, 0, 0.006, 0), C.steel, 0.9, 1)
    ]),
    fire: join([cone(0.0032, 0.009, 0, 6), cone(0.002, 0.012, 0, 5).translate(0.001, 0, -0.0008), cone(0.0018, 0.007, 0, 5).translate(-0.0016, 0, 0.0012)]),
    spray: join([new T3.CylinderGeometry(0.0008, 0.0012, 0.012, 6, 1, true).translate(0, 0.0185, 0), new T3.ConeGeometry(0.004, 0.006, 8, 1, true).rotateX(Math.PI).translate(0, 0.0215, 0)]),
    beacon: new T3.IcosahedronGeometry(0.0018, 1),
    pool: new T3.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  });
  // a little plane parked: as it flies, but down on its wheels, its propeller still (a plane's own scale, SKY_CRAFT)
  const gear = join([[0.007, 0.002], [-0.007, 0.002], [0, 0.016]].flatMap(([x, z]) => [
    own(box(0.0008, 0.004, 0.0008, x, -0.0055, z), C.steel, 0.9, 1),
    own(new T3.CylinderGeometry(0.0022, 0.0022, 0.0014, 8).rotateZ(Math.PI / 2).translate(x, -0.0072, z), C.carDark, 1, 1)
  ]));
  geo.parked = geo.plane.map((pl) => join([pl, gear, geo.propeller.clone().rotateZ(0.6).translate(0, 0, 0.0255)]).translate(0, 0.0094, 0));
  }

  const shadowed = (mesh, cast = true, receive = true) => { mesh.castShadow = cast; mesh.receiveShadow = receive; return mesh; };

  /* the sky: the sun and the moon go round the planet, so it has day and night, and each place its own hour */
  // In the race and down by your car, a sky round the camera: pale by day, warm by the sun as it sets, dark with stars at
  // night. On the first screen it fades away and the page is the sky.
  const skyU = {
    uSunDir: sunDir, uCam: { value: new T3.Vector3() }, uMix: { value: 0 }, uTime: seaTime, uTurn: { value: new T3.Matrix3() },
    uDayLow: { value: new T3.Color(SCENE.skyDay[0]) }, uDayHigh: { value: new T3.Color(SCENE.skyDay[1]) },
    uNightLow: { value: new T3.Color(SCENE.skyNight[0]) }, uNightHigh: { value: new T3.Color(SCENE.skyNight[1]) },
    uDusk: { value: new T3.Color(SCENE.skyDusk) }, uStar: { value: new T3.Color(SCENE.star) },
    uCloud: { value: 0 }, uFlash: { value: 0 },         // the weather: how overcast (0 to 1), and a lightning strike's flash
    uSpace: { value: 0 }                                // 1 on the Moon: no air, so a black sky with the stars out by day too
  };
  const dome = new T3.Mesh(new T3.SphereGeometry(9, 40, 24), new T3.ShaderMaterial({
    // Drawn first, as the background: not blended, but written with its own see-through amount, so the page shows through.
    uniforms: skyU, side: T3.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: [
      'uniform vec3 uSunDir; uniform vec3 uCam; uniform float uMix; uniform float uTime; uniform mat3 uTurn;',
      'uniform vec3 uDayLow; uniform vec3 uDayHigh; uniform vec3 uNightLow; uniform vec3 uNightHigh; uniform vec3 uDusk; uniform vec3 uStar; uniform float uCloud; uniform float uFlash; uniform float uSpace;',
      'varying vec3 vWorld;',
      'float hash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }',
      'void main(){',
      '  vec3 dir = normalize(vWorld - uCam), up = normalize(uCam);',
      '  float rc = length(uCam) / ' + R.toFixed(3) + ', hor = -sqrt(max(0.0, 1.0 - 1.0 / (rc * rc)));',   // a tiny planet: its horizon lies well below level
      '  float h = (dot(dir, up) - hor) / (1.0 - hor), sunUp = dot(up, uSunDir), day = smoothstep(-0.22, 0.12, sunUp) * (1.0 - uSpace), k = smoothstep(0.0, 0.7, h);',
      '  vec3 c = mix(mix(uNightLow, uNightHigh, k), mix(uDayLow, uDayHigh, k), day);',
      '  float low = (1.0 - smoothstep(0.0, 0.3, abs(sunUp + 0.04))) * (1.0 - uSpace);',      // the sun near this place's horizon
      '  float toward = pow(max(dot(dir, uSunDir), 0.0), 3.0);',
      '  c = mix(c, uDusk, clamp(low * (toward * 0.9 + 0.25) * (1.0 - smoothstep(0.0, 0.6, h)), 0.0, 1.0));',
      '  vec3 sd = uTurn * dir * 70.0, cell = floor(sd);',                 // stars, fixed to the planet, so they turn with it
      '  float r = hash(cell);',
      '  vec3 mid = cell + 0.5 + (vec3(hash(cell + 1.7), hash(cell + 3.1), hash(cell + 5.3)) - 0.5) * 0.6;',
      '  float star = step(0.972, r) * (1.0 - smoothstep(0.06, 0.19 + (r - 0.972) * 6.0, length(sd - mid))) * (0.65 + 0.35 * sin(uTime * (1.5 + r * 40.0) + r * 400.0));',
      '  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(0.9, 0.93, 0.98), uCloud * 0.8);',   // overcast: the colour goes out of it
      '  c += uStar * star * (1.0 - day) * (1.0 - uCloud) * smoothstep(0.02, 0.2, h);',
      '  c += vec3(0.75, 0.8, 1.0) * uFlash;',
      '  gl_FragColor = vec4(c * uMix, uMix);',
      '}'
    ].join('\n')
  }));
  dome.renderOrder = -10; dome.frustumCulled = false; dome.visible = false;
  scene.add(dome);
  // The sun: a disc and its glow, always facing the camera, behind whatever stands in front of it. The disc is
  // SUN_DISC of the picture's width across.
  const SUN_DISC = 0.16;
  const sunDisc = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial({
    map: disc([[0, SCENE.sunCore], [0.08, SCENE.sunDisc], [0.14, SCENE.sunEdge], [SUN_DISC, 'rgba(' + SCENE.sunGlow + ',0.6)'], [0.3, 'rgba(' + SCENE.sunGlow + ',0.22)'], [0.6, 'rgba(' + SCENE.sunGlow + ',0.07)'], [1, 'rgba(' + SCENE.sunGlow + ',0)']]),
    transparent: true, depthWrite: false
  }));
  sunDisc.renderOrder = -5;
  scene.add(sunDisc);
  // The moon: a ball the sun lights, so it shows its phase, with darker seas painted on.
  const moonMap = (() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const x = c.getContext('2d'), r = mulberry32(5);
    x.fillStyle = SCENE.moonFace; x.fillRect(0, 0, 256, 128);
    x.fillStyle = SCENE.moonSea;
    for (let i = 0; i < 9; i++) { x.globalAlpha = 0.5 + r() * 0.4; x.beginPath(); x.ellipse(r() * 256, 24 + r() * 80, 12 + r() * 26, 8 + r() * 16, r() * 3, 0, TAU); x.fill(); }
    x.globalAlpha = 0.55;
    for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(r() * 256, r() * 128, 1.5 + r() * 5, 0, TAU); x.fill(); }
    const map = new T3.CanvasTexture(c);
    map.encoding = T3.sRGBEncoding;
    return map;
  })();
  // and seen from the Moon, the Earth: blue sea, green land, white cloud and ice at its poles
  const earthMap = (() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const x = c.getContext('2d'), r = mulberry32(11);
    x.fillStyle = SCENE.earthSea; x.fillRect(0, 0, 256, 128);
    x.fillStyle = SCENE.earthLand;
    for (let i = 0; i < 7; i++) {
      const cx = r() * 256, cy = 30 + r() * 68;
      for (let j = 0; j < 6; j++) { x.beginPath(); x.ellipse(cx + (r() - 0.5) * 40, cy + (r() - 0.5) * 26, 8 + r() * 18, 6 + r() * 12, r() * 3, 0, TAU); x.fill(); }
    }
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 256, 10); x.fillRect(0, 118, 256, 10);
    x.globalAlpha = 0.75;
    for (let i = 0; i < 22; i++) { x.beginPath(); x.ellipse(r() * 256, 16 + r() * 96, 10 + r() * 24, 2 + r() * 4, (r() - 0.5) * 0.4, 0, TAU); x.fill(); }
    const map = new T3.CanvasTexture(c);
    map.encoding = T3.sRGBEncoding;
    return map;
  })();
  const moonBall = new T3.Mesh(new T3.SphereGeometry(1, 28, 18), new T3.MeshStandardMaterial({ map: moonMap, roughness: 1, metalness: 0 }));
  moonBall.renderOrder = -4;
  scene.add(moonBall);

  /* particles: stardust around the planet, and sparks and smoke on it */
  const pointMats = [];
  const pointMat = (opacity) => {
    const m = new T3.ShaderMaterial({
      uniforms: { uScale: { value: 1 }, uOpacity: { value: opacity } },
      vertexShader: 'attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale; varying vec3 vColor; varying float vAlpha;' +
        'void main(){ vColor = aColor; vAlpha = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uOpacity; varying vec3 vColor; varying float vAlpha;' +
        'void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.3, d) * vAlpha * uOpacity; if (a < 0.01) discard; gl_FragColor = vec4(vColor, a); }',
      transparent: true, depthWrite: false
    });
    pointMats.push(m);
    return m;
  };
  const points = (n, opacity) => {
    const g = new T3.BufferGeometry();
    const a = { pos: new Float32Array(n * 3), col: new Float32Array(n * 3), size: new Float32Array(n), alpha: new Float32Array(n) };
    g.setAttribute('position', new T3.BufferAttribute(a.pos, 3));
    g.setAttribute('aColor', new T3.BufferAttribute(a.col, 3));
    g.setAttribute('aSize', new T3.BufferAttribute(a.size, 1));
    g.setAttribute('aAlpha', new T3.BufferAttribute(a.alpha, 1));
    const pts = new T3.Points(g, pointMat(opacity));
    pts.frustumCulled = false;
    return { pts, g, a, n };
  };

  const dust = [[90, 1.16, 1.3, 3, 0.9], [70, 1.24, 1.42, 1.3, 0.6]].map(([n, r0, r1, rate, couple], s) => {
    const d = points(n, 0), rnd = mulberry32(91 + s);
    for (let i = 0; i < n; i++) {
      const y = rnd() * 2 - 1, phi = rnd() * TAU, c = Math.sqrt(1 - y * y), r = (r0 + rnd() * (r1 - r0)) * R;
      d.a.pos.set([c * Math.cos(phi) * r, y * r, c * Math.sin(phi) * r], i * 3);
      d.a.size[i] = (0.02 + rnd() * 0.035) * R;
      d.a.alpha[i] = 0.4 + rnd() * 0.6;
    }
    d.pts.visible = false;
    scene.add(d.pts);
    return Object.assign(d, { rate, couple, w: new T3.Vector3() });
  });

  const FXN = 640;
  const fx = points(FXN, 1);
  const fxVel = new Float32Array(FXN * 3), fxLife = new Float32Array(FXN), fxMax = new Float32Array(FXN);
  const fxSize0 = new Float32Array(FXN), fxAlpha0 = new Float32Array(FXN), fxGrow = new Float32Array(FXN), fxGrav = new Float32Array(FXN);
  let fxNext = 0;
  fx.pts.visible = false;
  function emit(p, v, colour, size, life, grow, grav, alpha) {
    const i = fxNext;
    fxNext = (fxNext + 1) % FXN;
    fx.a.pos.set(p, i * 3); fxVel.set(v, i * 3); fx.a.col.set(colour, i * 3);
    fxSize0[i] = size; fxLife[i] = fxMax[i] = life; fxGrow[i] = grow; fxGrav[i] = grav; fxAlpha0[i] = alpha;
  }
  function stepFx(dt) {
    let any = false;
    const pos = fx.a.pos;
    for (let i = 0; i < FXN; i++) {
      if (fxLife[i] <= 0) continue;
      any = true;
      fxLife[i] -= dt;
      if (fxLife[i] <= 0) { fx.a.alpha[i] = 0; continue; }
      const j = i * 3, k = fxLife[i] / fxMax[i];
      if (fxGrav[i]) {
        const pull = fxGrav[i] * dt / (Math.hypot(pos[j], pos[j + 1], pos[j + 2]) || 1);
        fxVel[j] -= pos[j] * pull; fxVel[j + 1] -= pos[j + 1] * pull; fxVel[j + 2] -= pos[j + 2] * pull;
      }
      pos[j] += fxVel[j] * dt; pos[j + 1] += fxVel[j + 1] * dt; pos[j + 2] += fxVel[j + 2] * dt;
      fx.a.alpha[i] = fxAlpha0[i] * k;
      fx.a.size[i] = fxSize0[i] * (1 + fxGrow[i] * (1 - k));
    }
    if (any) for (const key of ['position', 'aSize', 'aAlpha', 'aColor']) fx.g.attributes[key].needsUpdate = true;
    fx.pts.visible = any;
  }
  const SMOKE = rgb(SCENE.smoke), SPARKS = SCENE.spark.map(rgb);
  const jitter = (s) => (Math.random() - 0.5) * 2 * s;

  // The two cars, after two drift favourites of the 1990s, with no maker's names or badges: yours a low rotary coupe
  // (a round nose with lamps that pop up after dark, a bubble of glass, a hoop wing, round tail lamps in a dark panel),
  // the AI's a long German saloon (a long bonnet, four round lamps under a straight brow, a chrome line along its
  // sides, slim tail lamps). Model units: z forward, y up, x across; the saloon's length is what the cars hit with,
  // the coupe a little shorter inside it. Each car's parts of one material are made one shape.
  const flat = (g) => (g.index ? g.toNonIndexed() : g);
  const one = (parts) => join(parts.map(flat), ['position', 'normal']);
  const lens = (r, x, y, z) => new T3.CylinderGeometry(r, r, 0.002, 12).rotateX(Math.PI / 2).translate(x, y, z);   // a round lamp facing along z
  const both = (f) => [f(1), f(-1)];
  const carGeo = {
    wheel: new T3.CylinderGeometry(0.0125, 0.0125, 0.011, 14).rotateZ(Math.PI / 2),
    hub: new T3.CylinderGeometry(0.006, 0.006, 0.0125, 10).rotateZ(Math.PI / 2),
    rotary: {
      paint: one([
        slab([[-0.057, 0.01], [0.055, 0.01], [0.059, 0.0145], [0.057, 0.0195], [0.045, 0.0232], [0.03, 0.0248], [0.006, 0.0265], [-0.03, 0.0276], [-0.048, 0.0286], [-0.056, 0.0296], [-0.059, 0.024], [-0.058, 0.014]], 0.05, 0.005),
        ...both((sd) => slab([[0.018, 0.02], [0.054, 0.02], [0.052, 0.0242], [0.036, 0.0268], [0.022, 0.0266]], 0.012, 0.003).translate(sd * 0.019, 0, 0)),   // the front wings, over the wheels
        slab([[-0.022, 0.0384], [-0.006, 0.0378], [-0.008, 0.0405], [-0.02, 0.041]], 0.032, 0.001),             // the roof
        box(0.044, 0.0025, 0.009, 0, 0.0337, -0.052),                                                             // the hoop wing
        ...both((sd) => box(0.003, 0.0065, 0.008, sd * 0.0205, 0.0305, -0.052)),
        ...both((sd) => box(0.004, 0.003, 0.005, sd * 0.024, 0.0295, 0.004))                                     // mirrors
      ]),
      dark: one([box(0.026, 0.0045, 0.002, 0, 0.0128, 0.0585), box(0.046, 0.0075, 0.002, 0, 0.0232, -0.0585)]),   // the mouth; the tail panel
      glass: slab([[-0.05, 0.028], [0.006, 0.0265], [0.0, 0.0335], [-0.008, 0.0385], [-0.02, 0.0402], [-0.032, 0.0384], [-0.043, 0.0334]], 0.04, 0.004),   // a bubble
      lamp: one(both((sd) => box(0.008, 0.002, 0.002, sd * 0.0175, 0.0128, 0.0582))),                            // the little lamps under the nose
      tail: one([...both((sd) => lens(0.0027, sd * 0.0095, 0.0232, -0.0592)), ...both((sd) => lens(0.0027, sd * 0.0165, 0.0232, -0.0592))]),
      wheels: [0.035, -0.036], track: 0.0235,
      pop: { at: [0.019, 0.027, 0.0355], tilt: 0.15, lid: box(0.011, 0.0045, 0.0105, 0, -0.00225, 0.00525), lamp: box(0.0094, 0.0006, 0.0086, 0, -0.0048, 0.00525) }
    },
    saloon: {
      paint: one([
        slab([[-0.063, 0.01], [0.061, 0.01], [0.064, 0.014], [0.0635, 0.0222], [0.058, 0.0248], [0.022, 0.0272], [-0.038, 0.0282], [-0.052, 0.0286], [-0.0625, 0.0276], [-0.064, 0.022], [-0.063, 0.013]], 0.052, 0.003),
        slab([[-0.03, 0.0432], [0.009, 0.0432], [0.007, 0.0462], [-0.028, 0.0462]], 0.04, 0.001),               // the roof
        box(0.0446, 0.0145, 0.003, 0, 0.0352, -0.008),                                                           // the pillar between the doors
        ...both((sd) => box(0.004, 0.003, 0.005, sd * 0.0255, 0.0305, 0.016))                                    // mirrors
      ]),
      dark: one([box(0.011, 0.0046, 0.002, 0, 0.0196, 0.0638), box(0.03, 0.003, 0.002, 0, 0.0128, 0.0633)]),     // the grille; the intake
      chrome: one([
        box(0.0136, 0.0064, 0.0016, 0, 0.0196, 0.0632),                                                           // round the grille
        ...both((sd) => box(0.0012, 0.0012, 0.1, sd * 0.0262, 0.0236, -0.001)),                                   // the line along each side
        box(0.012, 0.0028, 0.002, 0, 0.0235, -0.0638)                                                             // between the tail lamps
      ]),
      glass: slab([[-0.043, 0.0278], [0.023, 0.0268], [0.008, 0.0436], [-0.029, 0.0436]], 0.044, 0.002),
      lamp: one([...both((sd) => lens(0.0032, sd * 0.0115, 0.0196, 0.0639)), ...both((sd) => lens(0.0032, sd * 0.0193, 0.0196, 0.0639))]),
      tail: one([...both((sd) => box(0.0175, 0.0045, 0.002, sd * 0.0155, 0.0235, -0.0638)), ...both((sd) => box(0.002, 0.0045, 0.007, sd * 0.0257, 0.0235, -0.0605))]),
      wheels: [0.037, -0.039], track: 0.0235
    }
  };
  // The rotary's lamps: up where it is dark (the sun this low over the car, as a share of the way round), how long they
  // take to go up or down (seconds), and how far they turn up (radians)
  const POP = { dark: 0.04, secs: 0.5, turn: 1.45 };
  // Headlights on the road ahead, only where it is night: a fan of light that bends down with the planet.
  const beamGeo = (() => {
    const g = new T3.BufferGeometry(), pos = [], uv = [], idx = [], N = 10, z0 = 0.064, z1 = 0.4, Rl = R / 0.86;
    for (let i = 0; i <= N; i++) {
      const v = i / N, z = z0 + (z1 - z0) * v, w = 0.018 + 0.1 * v, y = 0.0032 - z * z / (2 * Rl);
      pos.push(-w, y, z, w, y, z); uv.push(0, v, 1, v);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  // Light added on top of what is drawn: the colour adds, the cover (alpha) is left alone, so over the clear sky it stays a glow.
  const GLOW = { transparent: true, depthWrite: false, blending: T3.CustomBlending, blendEquation: T3.AddEquation, blendSrc: T3.OneFactor, blendDst: T3.OneFactor, blendSrcAlpha: T3.ZeroFactor, blendDstAlpha: T3.OneFactor };
  const beamMat = new T3.ShaderMaterial({
    uniforms: { uSunDir: sunDir, uBeam: { value: new T3.Color(SCENE.beam) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vNightAt; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vNightAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uSunDir; uniform vec3 uBeam; varying vec2 vUv; varying vec3 vNightAt;' +
      'void main(){ ' + NIGHT_HERE + ' float across = 1.0 - pow(abs(vUv.x * 2.0 - 1.0), 1.5); float along = (1.0 - vUv.y) * smoothstep(0.0, 0.1, vUv.y);' +
      ' float a = across * along * nightHere * 0.5; if (a < 0.003) discard; gl_FragColor = vec4(uBeam * a, 1.0); }',
    ...GLOW
  });
  // The dice's twenty cars (carModels, 58-cars.js), each made into one shape per material the first time it is worn.
  const DICE_CARS = carModels({ T3, box, slab, lens, both, ball }), WHEEL = { r: 0.0125, w: 0.011 };
  const carMats = () => ({ dark: mat.dark, glass: mat.glass, lamp: mat.lamp, tail: mat.tail, chrome: mat.hub, chromeHub: mat.hub, trim: mat.trim, accent: mat.accent, neon: mat.neon });
  function carKind(kind) {
    if (!carGeo[kind] && DICE_CARS[kind]) {
      const K = DICE_CARS[kind](), out = { axles: K.axles, exhaust: K.exhaust, mats: {} };
      for (const k of ['paint', ...Object.keys(carMats())]) if (K[k] && K[k].length) out[k] = one(K[k]);
      for (const k in K.colors || {}) out.mats[k] = std(K.colors[k], { roughness: 0.35, metalness: 0.6 });   // its own trim or accent
      carGeo[kind] = out;
    }
    return carGeo[kind] || carGeo.rotary;
  }
  const wheelGeo = {};
  function wheelOf(r, w) {                         // a wheel and its hub, of a size (made once)
    const k = r + ':' + w;
    if (!wheelGeo[k]) wheelGeo[k] = r === WHEEL.r && w === WHEEL.w ? [carGeo.wheel, carGeo.hub]
      : [new T3.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2), new T3.CylinderGeometry(r * 0.48, r * 0.48, w + 0.0015, 10).rotateZ(Math.PI / 2)];
    return wheelGeo[k];
  }
  // A car: the body rolls and pitches on its springs over the wheels; the front wheels steer. kind: 'rotary' (yours, till
  // the dice give you a car), 'saloon' (the AI's), or one of the dice's cars (their ids in DICE.items).
  const CG = 0.018;                                // the height the body rolls and pitches about
  const NITRO_AT = [0.0115, 0.0135, -0.0595];      // where the rotary's and the saloon's nitro flames come out
  function makeCar(bodyMat, kind) {
    const car = new T3.Group(), g = new T3.Group();
    g.scale.setScalar(0.86);                       // leaves room in the lane on both sides
    car.add(g);
    const beam = new T3.Mesh(beamGeo, beamMat);
    beam.renderOrder = 2; beam.frustumCulled = false;
    g.add(beam);
    car.userData = { g, bodyMat, made: [], body: null, front: [], pops: [], tilt: 0, pop: 0, popAt: 0, roll: 0, pitch: 0, steer: 0 };
    dressCar(car, kind);
    return car;
  }
  // Its paint with an arch over any tyre that would stand up through the body: worked out once for each kind of car by
  // the garage's code (openingsOf, src/65-room.js), so the car on the planet is the car in the garage.
  const archedPaint = (kind, K) => { try { return openingsOf(kind, false).paint; } catch (e) { return K.paint; } };
  // Make a car another kind of car (its springs, lamps and beams carry on as they were).
  function dressCar(car, kind) {
    const u = car.userData, K = carKind(kind), g = u.g, M = Object.assign(carMats(), K.mats);
    if (u.kind === kind) return;
    for (const o of u.made) g.remove(o);
    const body = new T3.Group(), shell = new T3.Group();
    body.position.y = CG; shell.position.y = -CG;
    body.add(shell); g.add(body);
    const part = (shape, m, x = 0, y = 0, z = 0, into = shell) => { const mesh = shadowed(new T3.Mesh(shape, m)); mesh.position.set(x, y, z); into.add(mesh); return mesh; };
    part(archedPaint(kind, K), u.bodyMat);
    for (const k in M) if (K[k]) part(K[k], M[k]);
    const made = [body], front = [], pops = [];
    const axles = K.axles || K.wheels.map((z) => [z, WHEEL.r, WHEEL.w, K.track]);
    [1, -1].forEach((side) => {
      if (K.pop) {                                 // a lamp that lies flat in the bonnet, its glass underneath, and turns up on its back edge
        const hinge = new T3.Group();
        hinge.position.set(side * K.pop.at[0], K.pop.at[1], K.pop.at[2]);
        hinge.rotation.x = K.pop.tilt;              // down the bonnet's slope
        shell.add(hinge);
        part(K.pop.lid, u.bodyMat, 0, 0, 0, hinge);
        part(K.pop.lamp, mat.lamp, 0, 0, 0, hinge);
        pops.push(hinge);
      }
      axles.forEach(([z, r, w, track]) => {
        const hub = new T3.Group(), [wg, hg] = wheelOf(r, w);
        hub.position.set(side * track, r, z);
        g.add(hub);
        part(wg, mat.dark, 0, 0, 0, hub);
        part(hg, mat.hub, side * 0.0006, 0, 0, hub);
        made.push(hub);
        if (z > 0) front.push(hub);
      });
    });
    Object.assign(u, { kind, made, body, front, pops, tilt: K.pop ? K.pop.tilt : 0, pop: 0, exhaust: K.exhaust || NITRO_AT });
  }
  // The coupe's lamps go up where it is dark and fold away by day; sun: the sun's direction in the car's own frame
  // of reference (where the cars stand on the planet), as the car's place is.
  function popLamps(car, sun) {
    const u = car.userData;
    if (!u.pops.length) return;
    const now = performance.now(), dt = Math.min(0.1, (now - (u.popAt || now)) / 1000), p = car.position;
    u.popAt = now;
    const dark = (p.x * sun.x + p.y * sun.y + p.z * sun.z) / (p.length() || 1) < POP.dark;
    u.pop = clamp(u.pop + (dark ? dt : -dt) / POP.secs, 0, 1);
    const turn = u.tilt - POP.turn * smooth(0, 1, u.pop);
    for (const h of u.pops) h.rotation.x = turn;
  }
  // Lean a car's body and turn its front wheels: roll and pitch in radians, steer in radians.
  function poseCar(car, roll, pitch, steer) {
    const u = car.userData;
    u.body.rotation.set(pitch, 0, roll);
    u.front.forEach((w) => { w.rotation.y = steer; });
  }

