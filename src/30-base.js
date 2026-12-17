
const TAU = Math.PI * 2;
const R = 2;          // planet radius, scene units. Lengths over the planet's face are in planet radii (worked out on a
                      // ball of radius 1); heights over it, and the models, are in scene units
const HW = 0.035;     // half the track width
const M = 1440;       // track samples round the lap
const SECTORS = 4;    // the quarters the AI can remake, one at a time, while a race is on
const PIECES = 16;    // the stretches what stands on the road is worked out in: two corner signs at most in
                      // each, a tunnel at most in each two side by side; a quarter is remade with the stretches round it
const KMAX = 17;      // the tightest bend the road may have (1 / radius)
const BRIDGE_RAMP = 16;  // samples of road that climb onto a bridge, and come down from it
const TUNNEL = { cut: 14, dip: 0.03, hill: 0.11 };   // a tunnel: samples of open cutting at each end, how far the road sinks, how high the hill over it stands
// Where the road crosses itself, one way goes over the other on a bridge: its deck stands `clear` over the road below
// (scene units) and spans that road's width and `margin` (planet radii) more, with `ramp` samples of road up to it and
// down from it. Nothing else (a tunnel, a canyon) comes within `keep` samples of a crossing, on either way. Over a road
// that is up on a deck already (higher than `deck`), the ramps are longer by as much as the deck stands higher. Where
// two bridges' ramps meet, the road between them is rounded over `round` samples (levelBetween).
const OVER = { clear: 0.065, margin: 0.06, ramp: 20, keep: 44, deck: 0.008, round: 8 };
// A canyon in Japan's mountains, for drifting between rock walls: how likely each block of two pieces is to have one,
// how long it runs (samples), over the bendiest stretch of dry road there with land on both sides; its walls' inner
// face and their top edge (from the road's middle, planet radii), how high the land stands over them (scene units),
// how far back it falls away (planet radii), and the samples it takes to rise at each end.
const CANYON = { odds: 0.85, n: [56, 150], wi: HW + 0.024, wo: HW + 0.05, high: 0.13, back: [0.1, 0.26], ramp: 12 };
// The characters a quarter of road can have, and how likely each is: how many corners it has, how tight they are
// (1 / radius), how far its biggest corner turns (degrees), and the least straight between two corners (planet radii).
// Then how many of its corners are Cs, and how likely it is to have an O (BIG, below).
const ROADS = {
  sweeping: { odds: 0.3, n: [4, 6], k: [5.2, 8.4], turn: [60, 110], gap: 0.15, C: [0, 1], O: 0.45 },
  technical: { odds: 0.25, n: [6, 8], k: [8, 12], turn: [70, 125], gap: 0.11, C: [1, 1], O: 0.2 },
  fast: { odds: 0.2, n: [4, 6], k: [3.6, 6], turn: [35, 75], gap: 0.2, C: [0, 1], O: 0.55 },
  hairpin: { odds: 0.25, n: [6, 6], k: [10, 14], turn: [105, 136], gap: 0.15, C: [1, 2], O: 0.15 }
};
// Japan's roads: a mountain pass (touge). More corners to a quarter and tighter, the straights between them allowed to
// climb steeper (`head`, degrees) so a bend can turn back on itself; still a run-up between any two, to drift each one.
const TOUGE = {
  pass: { odds: 0.4, n: [8, 8], k: [8.8, 12.4], turn: [95, 150], gap: 0.11, head: 76, C: [1, 2], O: 0.25 },
  esses: { odds: 0.35, n: [8, 10], k: [7.2, 10.4], turn: [60, 110], gap: 0.105, head: 62, C: [0, 1], O: 0.3 },
  switchback: { odds: 0.25, n: [6, 8], k: [11.6, 14.4], turn: [128, 152], gap: 0.12, head: 80, C: [2, 3], O: 0.1 }
};
// The big corners, for long drifts. A C: the straight into it runs steeply off along the loop (`into`, degrees), and it
// turns right round (`turn`, degrees) on a wide radius (1 / `k`). An O stands in a straight that runs within `along`
// degrees of the loop: an easy arc (`kIn`) leans the road off by `lean` degrees, a straight runs to where the road will
// cross itself and `run` on, the loop (`k`) turns it all the way round, and the same takes it out over the crossing; `room`
// of straight on each side of it. A quarter keeps off its neighbours past `ends` of road from each end, and off itself by
// `clear` (middle to middle) where two parts of it lie `apart` along the road, but where it crosses itself, `square`
// degrees or more, for a bridge.
const BIG = {
  C: { into: [62, 96], turn: [165, 195], k: [6.2, 8.6] },
  O: { along: 40, lean: [38, 50], k: [5.6, 7.4], kIn: [8, 11], run: [0.1, 0.15], room: 0.12 },
  ends: 0.35, clear: 0.13, apart: 0.45, square: 55
};
// The two kinds of country the AI grows, and the roads of each. Every quarter is of one kind; between two quarters the
// land is a little of each, more sharply the higher `sharp`. While you drive, the kind the AI grows changes every `every`
// seconds, so the far side it remakes after that is the other kind. Japan's mountains stand `peaks` times higher, and
// land is counted as Japan, for what grows there, past `japan` of the way.
const COUNTRY = { forest: ROADS, japan: TOUGE, ocean: ROADS };
const AREA = { every: 60, sharp: 4, peaks: 1.5, japan: 0.5 };
// The open sea, a third kind of country: where it is, the land lies `deep` under the waves, and the road runs all the way
// on a strip of land of its own, a few metres of grass and sand each side, with plants along it and nothing built on it.
// On the first screen the whole planet goes under: a tsunami `high` (scene units) rolls across it in `secs` seconds, its
// front `ahead` steep and `behind` long (along the front's direction); the land round the road's strip sinks over `sink`
// of the way behind it. The sea stays `stay` seconds, then draws back the same way with a lower wave (`back` of the height).
// The mountains stay up out of it as islands, as high as they were, with what stood on them: land that stood past `isle`
// (the land's own level, where its peaks begin at 0.2) comes up through the sea, all of it past `isle` + `coast`.
const OCEAN = { deep: 0.62, high: 0.05, secs: 16, ahead: 0.018, behind: 0.06, sink: 0.07, stay: 60, back: 0.4, isle: 0.2, coast: 0.12 };

// Disasters, called up from the idea box. Each runs `secs` (times its power's share, `power` 0.6 small to 1.6 huge) and
// takes itself away. Angles over the ball in radians; sizes and heights in scene units; knocks as a share of the road's
// top speed. At most `most` at once: one more ends the oldest.
// meteors: one every `every` s (less at more power) over all the face in view, from `high` up, falling in `fall` s;
//   `size` the range of a rock across, and a `giant` one by chance [chance, size]. Each leaves a hole `crater` times
//   its size across and `deep` of it down, its rim's mark fading in `mark` s.
// tornado: `tall`, its foot `foot` and top `top` wide; it walks at `speed` (radians a second), turning up to `turn`;
//   it breaks what is within `wreck` and pulls cars within `reach` (`pull`, `spin`). On the first screen it stands
//   where the ground is `screen` of the way up the picture (-1 bottom, 1 top), so it is seen from the side.
// volcano: a mountain `wide` and `tall` pushes up off the road in `rise` s (on the first screen `screen` up the picture),
//   throws lava every `every` s (`throw` up, `side` out, `fall` its pull back) that knocks a car within `reach` and
//   leaves a splash `splat` across, cooling over `cool` s; it sinks away over `sink` s.
// fire: starts as `start` small fires by you, more catching over the globe at `jumps` s; it spreads `pace` (radians a
//   second), each place burns `burn` s and leaves black ground; up to `flames` flames, `size` tall; ends over `fade` s.
// tire: `size` its radius, `wide` its tread; it drops from `high` in `drop` s, rolls `laps` times round the planet
//   and leaves in `leave` s, breaking all it rolls on; its print fades over `printFade` s.
// The Moon's own. It has no air, so nothing there burns or blows, and the dust they throw up falls straight back down
// in clean arcs instead of drifting.
// quake: the ground shakes (`shake`) all the while; `cracks` cracks run out by the road ahead of you, one every
//   `every` s, each `len` long (radians) in `steps` jagged steps, running and opening over `open` s to `wide` across
//   and `deep` down, what stands within `reach` of them broken; the shaking knocks the cars about (`knock`, `spin`); the cracks' marks fade over `mark` s.
// asteroid: one rock `size` across comes in over `come` s from `high` up; it leaves a crater `crater` times its size
//   across and `deep` of it down, throws out `bits` rocks, pale rays `rays` times the crater across, a shock that
//   knocks cars within `reach` craters of it (`knock`, `spin`); its rays fade over `mark` s.
// flare: a solar storm: the sun swells to `sun` times and burns `light` times brighter, rising over `grow` s; `streaks`
//   of its particles stream past at `speed`; sparks jump on what is built every `sparks` s; the cars' electrics
//   glitch every `glitch` s (`spin`, `push`), and they grip `grip` as well while it lasts.
// collapse: a lava tube beside the road caves in: `pits` holes open one after another, `every` s apart, each where you
//   will be `ahead` s after it opens, `size` across and `deep` down, `warn` s of shaking and dust before each; a car on
//   the edge is pulled in (`pull`, within `reach` of the hole's size); the holes' dark fades over `mark` s, the hollows stay.
// vents: `n` vents open by the road ahead, one every `every` s, each up to `spread` (radians) from where you will be
//   `ahead` s after it first blows; each throws a jet of gas and dust up at `up` (scene units a second) pulled back by `grav`, in bursts of `burst` s with `rest` s between; a car within `reach`
//   of one blowing is thrown about (`knock`, `spin`).
// crash: a cargo ship comes down over `come` s from `high` up, skids `skid` (radians) over `slide` s gouging a trench
//   `wide` across and `deep` down, breaks up and blows up where it stops; the wreck smokes there, then is taken away.
//   Cars within `reach` of it are knocked (`knock`, `spin`); the trench's mark fades over `mark` s.
const HAZARD = {
  most: 3, shake: 0.02,
  meteors: { secs: 18, every: 0.7, high: 3.2, fall: 1.6, size: [0.035, 0.09], giant: [0.12, 0.14], crater: 2.4, deep: 0.55, reach: 2.6, knock: 1.1, spin: 3.5, mark: 60 },
  tornado: { secs: 26, tall: 0.8, foot: 0.035, top: 0.24, screen: 0.5, speed: 0.05, turn: 0.9, reach: 0.075, wreck: 0.05, pull: 0.9, spin: 5, grow: 2 },
  volcano: { secs: 26, wide: 0.2, tall: 0.2, screen: 0.25, flows: 5, rise: 2.5, sink: 3, every: 0.16, throw: [0.55, 1.0], side: 0.32, fall: 1.6, reach: 0.035, knock: 0.7, spin: 2.5, splat: 0.03, cool: 7, away: [0.11, 0.2] },
  fire: { secs: 75, burn: 12, pace: 0.001, start: 3, jumps: [9, 14, 19, 24, 29], flames: 2200, size: 0.15, fade: 15 },
  tire: { secs: 30, size: 0.55, wide: 0.34, laps: 2, drop: 2.5, leave: 2.5, high: 2.5, knock: 1.6, spin: 6, printFade: 45 },
  quake: { secs: 22, shake: 0.85, cracks: 4, every: 3.2, len: [0.2, 0.34], steps: 10, open: 4, wide: 0.014, deep: 0.03, reach: 0.02, knock: 0.3, spin: 1.5, mark: 90 },
  asteroid: { secs: 15, come: 5.5, high: 5, size: 0.2, crater: 1.5, deep: 0.5, bits: 46, rays: 2.6, reach: 2.8, knock: 2.2, spin: 7, mark: 120 },
  flare: { secs: 24, grow: 3, sun: 2.6, light: 1.8, streaks: 220, speed: 3.4, sparks: 0.12, glitch: 0.8, spin: 1.3, push: 0.25, grip: 0.75 },
  collapse: { secs: 20, pits: [5, 7], ahead: 0.6, size: [0.026, 0.038], deep: 0.085, every: 1.3, warn: 0.9, pull: 0.5, reach: 1.7, mark: 150 },
  vents: { secs: 24, n: [4, 6], every: 2.4, ahead: 0.8, spread: 0.08, up: [0.5, 0.66], grav: 0.45, burst: [1.4, 2.6], rest: [0.8, 2.4], reach: 0.05, knock: 0.9, spin: 3 },
  crash: { secs: 24, come: 4.5, high: 1.6, skid: 0.4, slide: 4, wide: 0.016, deep: 0.018, reach: 0.06, knock: 1.6, spin: 5, mark: 90 }
};
// The disasters' own timeline: the first `first` seconds after a quiet planet shows, then one of `kinds` (on the Moon,
// of `moon`; each in turn, shuffled) every `gap` seconds once the last has gone; never while the planet is changing or
// you draw. What they broke grows back `regrow` seconds after, over `grow` seconds.
const HZ_TIMELINE = { first: 40, gap: [70, 130], kinds: ['volcano', 'fire', 'tornado'], moon: ['meteors', 'quake', 'asteroid', 'flare', 'collapse', 'vents', 'crash'], regrow: 45, grow: 2.5 };   // (the Moon has its own)
// The weather, set from the idea box. Each kind: cloud `cover` (0 to 1, the shadows on the land), `rain` and `snow` (how many of
// the drops), `fog`, lightning (`bolts`) and how far the light `dim`s; the planet eases to it over about `ease` seconds.
// Rain and snow are drops fixed to the planet, so they turn with it when you spin it: `all` of them over the whole
// planet, as seen from the first screen; `near` ones, thicker, round your car in a race, in a box `box` across that goes
// along with you (each drop stays where it falls; the box only picks which are drawn). Each set: how many drops; their
// fall from `top` over the ground, rain `fall`ing that fast (a second) in streaks `len` long, `wide` and at least `px`
// screen pixels across; snow `slow`ly, flakes `flake` across, at least `flakePx` pixels, swaying `sway`, `flakes` of
// the drops at most; the wind leans the fall by `wind`. Fog `fogDense` thick; lightning strikes within `spread` of
// where you look (1 the planet's size), from `strike` over the ground. Snow settles on the land over `settle` seconds
// and melts over `melt`. Fog lies `fogTop` deep over the sea. A strike comes every `bolt` seconds in a storm. (The
// clouds themselves are not shown: their shadows drift over the land, as thick as the cover.)
const WEATHER = {
  ease: 3, settle: 22, melt: 16, fogTop: 0.08, bolt: [2.2, 6],
  kinds: {
    clear: { cover: 0, rain: 0, snow: 0, fog: 0, bolts: 0, dim: 1 },
    cloudy: { cover: 0.8, rain: 0, snow: 0, fog: 0, bolts: 0, dim: 0.8 },
    rain: { cover: 0.95, rain: 0.75, snow: 0, fog: 0.15, bolts: 0, dim: 0.55 },
    storm: { cover: 1, rain: 1, snow: 0, fog: 0.2, bolts: 1, dim: 0.38 },
    snow: { cover: 0.85, rain: 0, snow: 0.7, fog: 0.12, bolts: 0, dim: 0.85 },
    fog: { cover: 0.3, rain: 0, snow: 0, fog: 1, bolts: 0, dim: 0.85 }
  },
  all: { n: 16000, top: 0.16, fall: 0.5, len: 0.07, wide: 0.003, px: 1.1, slow: 0.045, flake: 0.008, flakePx: 2.2, flakes: 0.55, sway: 0.008, wind: 0.7, fogDense: 4.5, spread: 1.35, strike: 0.27 },
  near: { n: 9000, box: 1.6, top: 0.7, fall: 1.6, len: 0.07, wide: 0.0018, px: 1, slow: 0.12, flake: 0.0045, flakePx: 1.8, flakes: 1, sway: 0.008, wind: 0.25, fogDense: 3, spread: 0.6, strike: 1.0 }
};
// The first screen's slow change of country: after `first` seconds there and every `every` after, the whole planet turns
// to the other kind (forest or Japan). A front crosses it from the far side in `secs` seconds; each thing changes over
// `width` of the way across (along the front's direction, -1 to 1), a little early or late by up to `ragged` of that,
// in a puff of `puff` bits.
// Auto quality: on a phone that cannot keep up, the picture gets lighter a step at a time: less sharp, then smaller
// shadows, then none. Judged on the gaps between frames over `window` s at a time, once `settle` s have passed: a middle
// gap over `slow` ms takes a step down; a step that does not make the frames quicker (a phone held to 30 a second, or
// a slow script, not slow drawing) is taken back, and judging stops. The step reached is kept for next time, less one,
// so one busy moment does not keep the picture plain for good.
const QUALITY = { settle: 4, window: 3, slow: 26, gain: 0.9, steps: [{ dpr: 2, shadow: 2048, name: 'High' }, { dpr: 1.5, shadow: 1024, name: 'Medium' }, { dpr: 1.2, shadow: 1024, name: 'Low' }, { dpr: 1, shadow: 0, name: 'Lowest' }] };   // name: as the settings call it
const MORPH = { first: 30, every: 75, secs: 36, width: 0.09, ragged: 0.5, puff: 5 };
// Cherry petals in Japan, round your car in a race: the chance of one each puff of the trail, how far ahead and to each
// side, how high, how fast the wind carries them across, their size, life, and how fast they fall.
// After dark, the lights that come on (sizes in scene units). Along the race road, a light set in the kerb on both sides
// every `every` samples (none in tunnels), with its pool on the road and a bright `bead`; round each lit house a pool `house`
// times its size; and over the land, fireflies blinking over the woods and paper lanterns rising over Japan: how many
// of each are looked for, how high they float, how big each is drawn, and for lanterns how fast they rise and how high
// they go before they fade; and on Japan's waters, `afloat` lanterns drift (`float` across). Fireflies keep together in swarms (`each` to a swarm, `wide` across) at the woods' edge. `dim`: how much the land's soft light goes down when the place in view is at night, so the
// lights stand out.
const AFTER_DARK = {
  dim: 0.5,
  kerb: { every: 34, out: 0.017, step: 0.012, size: 2.6, pool: 0.12, bead: 0.024 },   // the road's lamps: every so many samples, this far out past its edge (and no more off its height), drawn this big
  house: 4, housePool: 0.4,   // a lit house's pool of light: this much its size, and no wider (a farmhouse is far bigger than a village's)
  bugs: { swarms: 90, each: [8, 14], wide: 0.022, high: [0.012, 0.06], size: 0.04, roam: 0.012 },
  lanterns: { n: 130, high: [0.004, 0.03], size: 0.05, rise: 0.011, top: 0.36, afloat: 130, float: 0.04 },
  colours: { bead: '#ffe2a0', bug: '#d4ff6a', lantern: '#ff9a3c' }
};
const PETALS = { chance: 0.55, ahead: 0.15, wide: 0.06, high: [0.03, 0.09], drift: 0.025, size: 0.007, life: 2.4, fall: 0.03 };
// How a quarter is laid: the steepest a straight may run (degrees off along the loop), the least any corner turns
// (degrees), the least straight at each end of a quarter, how far the levels where quarters meet go off the loop's lean,
// the furthest any of it goes toward a pole (radians of latitude), the tightest a corner may be drawn to fit, and the
// most a remade quarter's corners may be stretched to keep the lap as long as the first.
const ROAD_SHAPE = { head: 68, least: 25, lead: 0.05, level: 0.3, reach: 0.75, tightest: 14.4, stretch: 1.4 };
const LANE = 0.018;   // each car's offset from the middle of the track
// How the cars drive. Speeds are in planet radii a second, pulls in radii a second squared.
const DRIVE = {
  power: 0.35,        // the engine's pull from standstill; it fades toward top speed
  // the speed the road is timed at (its clock, the rivals' laps): a careful driver's pull in the bends, power and brakes
  aiGrip: 0.36, aiPower: 0.15, aiBrake: 0.25,
  // a drift held this long (s) gives a boost when it ends, and held for `big` a bigger one: extra top speed (a share of
  // it), for how long
  charge: 0.45, big: 1.0, boost: { small: [0.12, 0.7], big: [0.22, 1.0] },
  rough: 0.5,         // off the road the top speed drops to this share
  // the autopilot: how hard it steers on how far the car's turn is off the one it wants; the share of the grip it takes
  // a bend at; and, drifting, bends tighter than `tight` (1 / radius) it takes `margin` faster and throws the car in
  // once they ask `commit` of the tightest the tyres hold, with the handbrake if it is faster than `kick[0]`, until
  // the car is `kick[1]` radians sideways
  auto: { gain: 1.2, fast: 0.6, tight: 3, margin: 0, commit: 0.35, kick: [0.1, 0.2] },
  // Every car, yours and the AI drivers': a body on its tyres that goes where their grip pushes it. Its axles' distance
  // from its middle and how hard it is to turn (its radius of gyration, squared); half its length and width, wheels and
  // all, for what it hits.
  car: { a: 0.016, b: 0.017, gyr: 0.0003, half: [0.0275, 0.012],
    // the road is slick, like oil: the most pull its tyres give, along and across together (a share of the weight: the
    // grip); their grip curve: how stiff (the slip, radians, of the most grip is tan(pi / 2 / shape) / stiff), and how
    // far it falls past the most, so a slide, once begun, wants to go on; a locked tyre's grip, sliding
    grip: 0.42, tyre: { stiff: 6, shape: 1.6 }, locked: 0.75, rear: 0.85, curve: 4,
    // the steering: how fast it goes over (a second) standing, and from `ramp[3]` speed on, so a tap at speed only nudges
    // the car; how fast it comes back to the middle; how much of the front tyres' own travel the wheels follow (their
    // caster, and the driver's hands), the front wheels' most angle (radians) standing, fading by `lockFade` of speed to
    // `over` times the slip of the tyres' most grip; and how fast the wheels turn (radians a second). The tightest a slow
    // car turns (1 / radius) and, at speed, how much of the grip a bend may ask: for the autopilot's judgement
    ramp: [5, 2.6, 8, 0.225], caster: 0.92, lock: 0.62, lockFade: 0.05, over: 1.12, rate: 9, klow: 17,
    // below what speed the tyres' angles are reckoned as at that speed; load to the front for each unit of braking (a
    // share of the weight for each grip's worth of pull); how much of the rear's grip the pull along the car uses up; the
    // drag with the throttle shut
    floor: 0.04, transfer: 0.18, circle: 0.95, roll: 0.06, hands: { angle: 0.6, lead: 0.25, catch: 3, slack: 0.08 },
    // the brakes' pull, as a share of the grip, and how much of it the front wheels take
    brake: 0.6, front: 0.65,
    // the driver's foot: full throttle, easing from `ease` of rear slip (radians) over `span` down to `least`, and to `lift`
    // while the front tyres are past their grip; how fast it moves (a second)
    foot: { ease: 0.45, span: 0.6, least: 0.3, lift: 0.85, rate: 8 },
    // what counts as a drift (for the eye, the boosts and the score; nothing makes one): sideways past `enter` radians,
    // faster than `speed`, until under `out` or slower than `least`; one the other way within `link` seconds is a link
    drift: { enter: 0.15, out: 0.08, speed: 0.09, least: 0.05, link: 0.6 },
    // the grip left on the grass; a wall's and another car's bounce and rub, and the other cars' weight against yours
    grass: 0.65, wall: { give: 0.25, rub: 0.35 }, hit: { give: 0.3, rub: 0.3, mass: 1.2 },
    // how far from the road's middle a tunnel's walls stand at the car's height, a bridge's parapets or a cutting's walls,
    // and a canyon's
    walls: { tube: 0.037, side: 0.044, canyon: 0.057 },
    // steps of the car a second; below what speed, for how long (s), a car counts as stuck and is put back on the road
    steps: 240, stuck: [0.025, 1.2],
    // the body on its springs: it rolls out of a bend by `roll` for its pull, at most `most` (radians), on a spring this
    // stiff and damped; it dips its nose by `pitch` for its braking, at most `dip`, taking it up at `rate` a second
    sway: { roll: 0.13, most: 0.1, spring: 90, damp: 5, pitch: 0.2, dip: 0.05, rate: 6 } }
};
// The AI drivers: a small neural network at the wheel of the same car you drive. It looks `rate` times a second and
// sees (in planet radii along the road) the bends at `bends`, where the road's middle lies at `aims`, and the nearest car
// from `traffic[0]` behind to `traffic[1]` ahead; its layers' sizes. AI_NET holds its weights, learned by driving.
const AI = { rate: 30, bends: [0.03, 0.07, 0.12, 0.18, 0.26, 0.36], aims: [0.04, 0.09, 0.16, 0.26], traffic: [-0.04, 0.16], layers: [25, 20, 12, 3] };
const AI_NET = [
  3.0142,-.5905,-.5566,.4623,.1001,-.4888,-.6134,-.2366,.0361,.0826,.1051,-.3285,.0501,.0053,-.0081,.1545,.0963,.0567,
  -.4154,.0768,-.2584,.6743,-.4263,-.5077,-.5751,-4.5637,-.7878,-.9933,.2744,-.0687,-.557,-.2082,.2663,.1691,-.3806,
  -.0125,.0016,.6551,.5394,.3946,-.209,.2375,-.3785,-.4598,-.331,.2257,.2042,.1734,-.4193,-.22,-.1418,.2897,-.4957,
  .0482,3.1355,.3399,-.0903,-.1003,.0167,-.3088,-.6561,.3111,-.1503,-1.5524,-.3078,-.2304,-.0753,.2396,.9394,-.0173,
  -.063,.5994,.6594,.2258,-.0742,-1.8289,-.534,-.5483,-.8183,.0409,-.3876,.2456,.1235,.4068,-.5154,-.0315,1.0602,
  -.2897,-.0813,-.6063,.6737,-.0236,.3427,-.1405,.3046,.4255,.8605,.0723,.2445,-.3542,.7406,.5445,-2.0303,.6187,.2433,
  -1.0584,-.3042,-.0528,.5225,-.5905,.103,.0286,-.7304,-.4239,-.0538,-.7793,-.484,-.0469,-.4073,.1603,.279,.0753,
  -.9292,8.2296,-.6207,-.7634,-.3254,-5.5942,.0824,.6714,-.6099,-1.5637,-.5349,-1.0745,.0789,-.2042,-.6722,-.1367,
  -.6181,.4103,-1.0461,-.0927,-.2015,-.089,.2728,.1301,.86,.2214,.3137,-.5226,-.1144,.8326,-1.524,.4703,-.3864,-1.0534,
  -2.5269,-.3814,.3982,-.7067,-1.2353,-.8145,.8263,-.4947,-1.3621,-1.1002,-.4259,.2233,-1.9118,-.2513,.1232,.3568,
  -.0096,.4256,.0289,.9484,-.5865,.3603,-.4117,.396,1.819,2.6352,.1543,-.5376,-.0694,-.3833,1.887,-4.2897,1.5653,
  -1.5908,.8381,.1238,-.2984,-.1596,.0779,-.0481,-1.3138,-.2858,.1295,-.4829,-.132,-.3689,-1.2688,-.2245,.7426,.3035,
  .1233,.0327,-.6387,-.2927,-.5032,.5996,.241,-.8491,.2756,-.9476,.0418,.0731,-.3377,.1555,-.132,-.1459,-.2689,-.8357,
  -.0904,-.276,-.2025,-3.6764,-1.1329,-.1309,-.7996,.5257,3.8196,-2.1072,1.0021,-.4771,-.65,-.9478,-.2617,-.4745,
  -.6773,-.7931,.043,.3269,.1986,-.1837,.0848,.4654,.172,.658,.13,-.6491,.2696,-.0118,-.0439,-.8434,-.1256,-.0446,
  .3676,-.1861,.4094,.917,-.3524,.3116,.0218,-.6836,-.4995,-.029,-.0234,-.0018,.3709,-.7297,-3.6398,4.4873,-1.4182,
  1.0449,-.4657,-1.1548,.0488,.35,.6893,.8461,-.1171,-.2323,.0667,.2587,.6757,-.4767,-.5467,.0442,.3012,-.175,.0445,
  .2098,.2396,-.3205,-.4577,1.2993,.2873,.7058,1.7723,-.3491,-.3324,-.3892,-.2429,-.3212,-.3168,.1619,-.5251,.4882,
  -.9917,-.7585,-.6753,-.2265,-.0728,-.6081,-.3494,-.2123,-.4163,.1275,-.0384,.0826,.0889,.3035,.3105,-.5378,.2708,
  3.4637,-1.1334,-.149,-.3637,-.1357,-.2829,.2563,-.2021,-.0385,-.1182,-.4305,2.0184,.0044,1.3966,-.57,-.0549,1.2652,
  -.2533,.2345,-.1369,.0222,-.525,.7542,-1.158,.2169,-1.2917,-.7265,.6728,-.3628,-1.5446,-.0205,-.4543,-.222,-1.1165,
  -.5957,.2722,-1.2455,1.5069,-1.1348,.1,-.2011,.398,-.0267,-.2625,.2292,-.1634,.1492,-.3677,-1.0865,.1519,-3.9407,
  1.3056,.1987,.8542,.1839,.3564,-.7674,.423,.8729,-.1497,.1154,-1.3723,-.6195,-2.5905,.0862,.4552,-1.5584,.0585,.4651,
  -.2741,-.4915,-.7916,-3.7302,.2363,.1502,1.1931,-.3446,.2821,1.712,1.5695,-.1711,.3705,-.2774,2.7307,.5735,-2.5158,
  1.9205,1.1693,-.2738,.3103,-.1116,1.0653,-.2544,.1443,.1432,.086,-.2602,.4912,-.0412,-.0822,.5793,-.255,.3924,-.9944,
  -3.8589,-.5698,.3218,.2495,-2.0715,-.1681,-.2668,-.425,-.9255,-1.9176,.1447,.2828,-.7275,.3143,.2009,-.4486,-.0021,
  -.0096,-.1941,-.5157,.0629,5.8312,-.2089,.2645,-.1386,-.4333,1.0088,-1.0537,.1317,-.5892,-.3065,-.2479,-.5043,.0064,
  -.287,-.0441,-.111,.0534,-.0389,-.164,-.4782,.4033,.2105,.3423,.8602,-.2352,-.2603,.6419,.1281,-.3143,-1.4469,.1223,
  .9186,-.7868,.7891,.0155,-.082,-.2558,1.5974,-.1966,-.2336,-.3748,.7879,-.2082,-.0874,-.0306,-.3101,.117,-.422,
  -1.9177,1.835,-.822,-.081,.0404,.7157,-.8916,-.5282,.4378,-.4434,2.2806,-1.5717,-3.0587,.08,2.6556,1.6316,-.3023,
  .0919,.012,-1.9414,-1.1406,3.1713,-.7952,.3235,-.3428,-.5082,.6845,1.8956,.1786,-.0244,-.588,.4832,-2.9438,.3156,
  2.1582,-.6242,-1.0848,-2.5499,.0009,-2.305,-.5426,1.9604,.1125,.1465,.0518,.5106,1.6797,-1.9121,.3686,.1994,-.8982,
  -.2975,-.7401,-.3492,.965,-.0555,1.3124,.4943,-.0107,-1.9486,1.3442,.6259,.4517,1.2564,-.0486,-1.3199,.0991,.2517,
  -.5394,1.7053,.4394,.0886,-1.3797,1.1802,.4777,-.1862,-.0018,.1516,-3.0661,.0123,2.2788,-.446,.1784,1.5752,-1.2117,
  -2.0285,-.5524,-.4878,-1.3581,1.0705,-.1673,2.6217,1.4005,1.6873,-.5597,-1.5144,-.4663,.0259,-.9618,.9986,.0668,
  .8414,.0524,1.3681,.051,.0549,.1867,-.2298,-1.4152,.1968,-.8317,.4858,-.1485,-.1135,.0615,-.258,.0843,.1043,.2809,
  .0305,-.9835,-.9852,-.3814,-.1345,.2928,.0858,-1.2883,.5998,.1706,-.0218,.2073,.2991,-.7337,-.2384,1.2653,.2397,
  .7024,-1.0704,-.5597,2.7303,.1002,-.5637,.5597,1.033,.8877,-.1406,.9924,.2171,-1.4763,.1434,-.8602,-.0973,1.5439,
  .8429,-.4195,-.142,.4438,1.0366,.1698,-.0659,-.1927,-.9863,-.5439,.5238,-1.0996,.3468,-.2176,.4326,.1353,-.1566,
  .9168,.1959,-.0479,1.0494,.5606,-.0915,-.1454,-.4356,.4603,-.0699,-.032,-1.8191,.3964,-.1316,.0632,1.832,-.4377,
  -.1609,-1.0801,-.9959,.3461,-1.0428,-1.0083,.295,-.5282,.4174,-.4648,.1063,3.3652,1.0842,4.7014,2.6619,-.7514,.5574,
  2.7422,-.0129,-.5102,-.2879,1.3314,.2533,-3.5702,.274,2.8385,-2.4576,-.6713,1.6818,.0682,2.4578,-.1702,1.996,.2899,
  .4228,-.4604,-.3917,-.2084,-.1548,-3.1521,-.421,1.0475,-.2151,.3096,.9365,-1.0029,-.3958,3.1201,.2045,1.8362,-2.1709,
  .4241,.9315,-2.2945,.455,-.2211,-2.8403,1.5126,-.3209,-.9557,.9182,1.9436,.6682,-1.0539,-.2958,-.4634,-1.6133,1.1901,
  1.6289,-.1258,.9599,-2.0384,-.7289,-.3226,.3031,-1.2697,-2.2349,1.3214,.2973,.9902,1.2837,1.3918,-3.3399,.6584,
  1.4858,.0149,-.0596,.0344,.3233,.7141,.1161,.0842,.2962,.3273,-.2284,-.0149,-1.416,-3.9538,-5.551,-1.4014,-1.3576,
  .2286,3.0022,-.4057,-.0901,-1.5095,-1.1705,-4.2107,-.197,.0258,-.2723,2.9522,3.1191,-2.2374,2.5972,-.6968,2.0761,
  5.1603,1.9877,-3.1693,2.508,.798,-.3783,-2.4347
];
// The first screen's tandem, as at a drift event: a lead car and a chase car on the same line, the chase `gap` behind
// (along the road, in planet radii, from the middle of one car to the middle of the other; a car is 0.055 long). The
// chase goes faster by `pull` for each planet radius it is out, at most `most` faster or slower (shares of its top
// speed), and brakes when it is closer than `near`; the lead eases off by `wait` for each planet radius the chase has
// fallen back, at most by `ease`. They do not change places on purpose: two drifting cars cannot pass on a road this
// narrow without rubbing, so whichever is ahead leads. `pace`: their top speed, a share of a race's. Smoke and marks
// past `smoke` of slide; driven in steps of `step` seconds, a puff every `puff`.
const TANDEM = { gap: 0.09, near: 0.07, pull: 1.4, most: 0.1, wait: 4, ease: 0.4, pace: 0.96, smoke: 0.17, step: 1 / 120, puff: 0.05 };
// The shop. Every lap your car drives on the first screen pays `perKm` dollars a kilometre of road (at the size of the
// cars on it: a lap is most of a kilometre); the money buys upgrades to the dice's rolls, each up to its `levels` times
// (`levels` here, unless its own), the first for `cost`, each next one `grow` times dearer (rounded to a round price):
// faster rolls (each level a roll comes `step` times as soon), more rolls at once (each level one more thing on every
// roll: all are kept, the rarest is shown), more luck (each level `step` more). The show runs at `top` of its top speed.
const SHOP = {
  perKm: 100, levels: 8, top: 0.95, most: 999e12,   // most: as much money as it keeps ($999T, the last figure it can write)
  start: 100000,                  // while the game is tested: money given once to every player, new or not (0 for the real game)
  parts: {
    faster: { name: 'Faster rolls', note: 'Your dice roll by themselves more often.', cost: 150, grow: 1.9, step: 0.88 },
    more: { name: 'More rolls', note: 'Each roll lands on more things at once.', cost: 500, grow: 3, levels: 4 },
    luck: { name: 'Luck', note: 'Rare cars and parts come up more often.', cost: 300, grow: 2.1, step: 0.5 }
  }
};
// The dice. A die rolls by itself every `every` seconds (or at a tap, as often), showing its spin for `spin` of them,
// and what it rolls goes into your bag. Each thing has its odds, 1 in `n`: a roll looks at them from the rarest down
// and takes the first that comes up (each comes up `luck` times in n), else the commonest. Your luck is 1, `luckyGain`
// times that on every `lucky`th roll, times a bought roll's own (a pack: `rolls` rolls at `luck`, for `cost`; the
// luckiest you have go first). The bag keeps every one, counted. In the garage you pick the car you drive (`pay`: a
// lap pays that many times as much; its colour, `hex`, and the paint of its tier, `finish`: how rough, how metal, how
// much it glows) and fit it with the parts you have, one in each slot: an engine, a turbo, tyres (`speed`: laps that
// share quicker, each on top of the others) and a nitro (every `every` s, `secs` s at `gain` times the pace, flames
// out of the back). A fitted part is on that car and no other; a car with nothing fitted has its `stock` engine and
// tyres. `model`: the part's 3D model (partModels). With the best of everything the first screen's show runs at most
// `cap` times the stock car's pace, `burst` in a nitro (measured: the script's cost a frame hardly moves up to 5.5,
// shop/dice/cost.js). From 1 in `show`, what is rolled is shown big over the planet, to turn in 3D, the first time it
// comes (never again: a repeat stays in its reel). The tiers name the odds from their own 1 in `n` up.
const DICE = {
  every: 3, spin: 1.3, lucky: 10, luckyGain: 2, show: 100, cap: 3.2, burst: 4.5,
  tiers: [{ n: 1, name: 'Common' }, { n: 10, name: 'Uncommon' }, { n: 100, name: 'Rare' }, { n: 1000, name: 'Epic' }, { n: 10000, name: 'Legendary' }, { n: 100000, name: 'Mythic' }],
  slots: { car: 'Car', engine: 'Engine', turbo: 'Turbo', tyres: 'Tyres', nitro: 'Nitro' },
  starter: { id: 'rotary', slot: 'car', name: 'Opical Rota', type: 'Rotary coupe', n: 1, pay: 1 },   // the car you start in: yours from the first, never rolled
  finish: [{ rough: 0.5, metal: 0 }, { rough: 0.4, metal: 0 }, { rough: 0.3, metal: 0.1 }, { rough: 0.2, metal: 0.25 }, { rough: 0.15, metal: 0.4, glow: 0.08 }, { rough: 0.1, metal: 0.5, glow: 0.2 }],
  items: [
    { id: 'roadster', slot: 'car', name: 'Mireva Sola', type: 'Roadster', n: 2, pay: 1.1, hex: '#f27aa0' },
    { id: 'coupe', slot: 'car', name: 'Calder Ondra', type: 'Sports coupe', n: 4, pay: 1.15, hex: '#ff7a2a' },
    { id: 'drift', slot: 'car', name: 'Tarsis Kaido', type: 'Drift car', n: 7, pay: 1.2, hex: '#f2c230' },
    { id: 'gt', slot: 'car', name: 'Opical GTL', type: 'Grand tourer', n: 12, pay: 1.3, hex: '#24356b' },
    { id: 'track', slot: 'car', name: 'Arkada Apex', type: 'Track car', n: 20, pay: 1.4, hex: '#5cc8d6' },
    { id: 'spider', slot: 'car', name: 'Mireva Ventra', type: 'Spider', n: 35, pay: 1.5, hex: '#9a6ad6' },
    { id: 'supercar', slot: 'car', name: 'Zephra S', type: 'Supercar', n: 60, pay: 1.65, hex: '#9be22a' },
    { id: 'v12', slot: 'car', name: 'Varenne Dodici', type: 'V12 supercar', n: 100, pay: 1.8, hex: '#1f5e3c' },
    { id: 'gtracer', slot: 'car', name: 'Opical GTL-R', type: 'GT racer', n: 180, pay: 2, hex: '#2a5fc0' },
    { id: 'aero', slot: 'car', name: 'Zephra Vortice', type: 'Track supercar', n: 300, pay: 2.3, hex: '#a3195b' },
    { id: 'electric', slot: 'car', name: 'Nordhaus Kelvin', type: 'Electric supercar', n: 500, pay: 2.6, hex: '#2fa395' },
    { id: 'lemans', slot: 'car', name: 'Halvar 24', type: 'Endurance racer', n: 900, pay: 3, hex: '#f2f3f5' },
    { id: 'hypercar', slot: 'car', name: 'Solano Nox', type: 'Hypercar', n: 1500, pay: 4, hex: '#24262c' },
    { id: 'hybrid', slot: 'car', name: 'Solano Flux', type: 'Hybrid hypercar', n: 3000, pay: 5, hex: '#c46a32' },
    { id: 'longtail', slot: 'car', name: 'Varenne Lunga', type: 'Speed hypercar', n: 6000, pay: 6.5, hex: '#cdb47a' },
    { id: 'junior', slot: 'car', name: 'Arkada Formula J', type: 'Junior formula', n: 12000, pay: 8, hex: '#7fdcae' },
    { id: 'classicf1', slot: 'car', name: 'Calder 67', type: 'Classic F1', n: 25000, pay: 10, hex: '#efe8c8' },
    { id: 'retrof1', slot: 'car', name: 'Tarsis 84', type: 'Retro F1', n: 60000, pay: 13, hex: '#7a1630' },
    { id: 'concept', slot: 'car', name: 'Zephra Lumen', type: 'Concept racer', n: 250000, pay: 18, hex: '#c9ced6' },
    { id: 'formula', slot: 'car', name: 'Halvar Zero', type: 'F1 car', n: 1000000, pay: 25, hex: '#e0301e' },
    { id: 'eng_i6', slot: 'engine', name: 'Straight-six', model: 'i6', n: 3, speed: 0.01 },
    { id: 'eng_v6', slot: 'engine', name: 'V6', model: 'v6', n: 14, speed: 0.02 },
    { id: 'eng_flat6', slot: 'engine', name: 'Flat-six', model: 'flat6', n: 70, speed: 0.035 },
    { id: 'eng_v8', slot: 'engine', name: 'V8', model: 'v8', n: 350, speed: 0.055 },
    { id: 'eng_v10', slot: 'engine', name: 'V10', model: 'v10', n: 2500, speed: 0.08 },
    { id: 'eng_v12', slot: 'engine', name: 'V12', model: 'v12', n: 18000, speed: 0.11 },
    { id: 'eng_w16', slot: 'engine', name: 'W16', model: 'w16', n: 150000, speed: 0.15 },
    { id: 'tb_single', slot: 'turbo', name: 'Single turbo', model: 'single', n: 8, speed: 0.01 },
    { id: 'tb_scroll', slot: 'turbo', name: 'Twin-scroll turbo', model: 'scroll', n: 90, speed: 0.025 },
    { id: 'tb_charger', slot: 'turbo', name: 'Supercharger', model: 'charger', n: 800, speed: 0.04 },
    { id: 'tb_twin', slot: 'turbo', name: 'Twin turbo', model: 'twin', n: 7000, speed: 0.06 },
    { id: 'tb_quad', slot: 'turbo', name: 'Quad turbo', model: 'quad', n: 90000, speed: 0.09 },
    { id: 'ty_sport', slot: 'tyres', name: 'Sport tyres', model: 'sport', n: 4, speed: 0.01 },
    { id: 'ty_semi', slot: 'tyres', name: 'Semi-slicks', model: 'semi', n: 30, speed: 0.02 },
    { id: 'ty_hard', slot: 'tyres', name: 'Hard slicks', model: 'hard', n: 220, speed: 0.035 },
    { id: 'ty_medium', slot: 'tyres', name: 'Medium slicks', model: 'medium', n: 1600, speed: 0.05 },
    { id: 'ty_soft', slot: 'tyres', name: 'Soft slicks', model: 'soft', n: 30000, speed: 0.08 },
    { id: 'n2_small', slot: 'nitro', name: 'Nitro shot', model: 'small', n: 12, every: 40, secs: 1.5, gain: 1.25 },
    { id: 'n2_big', slot: 'nitro', name: 'Nitro bottle', model: 'big', n: 160, every: 30, secs: 2, gain: 1.35 },
    { id: 'n2_twin', slot: 'nitro', name: 'Twin nitro bottles', model: 'twin', n: 2200, every: 22, secs: 2.8, gain: 1.5 },
    { id: 'n2_port', slot: 'nitro', name: 'Direct-port nitro', model: 'port', n: 40000, every: 16, secs: 3.5, gain: 1.75 }
  ],
  // what every car has before anything is fitted (no thing of the dice: it cannot be rolled or taken away)
  stock: { engine: { name: 'Inline-four', model: 'i4' }, turbo: null, tyres: { name: 'Road tyres', model: 'stock' }, nitro: null },
  // a save from before the tuning parts had their names: what each old part counts as now
  old: { tuned: 'eng_i6', sport: 'eng_v6', race: 'eng_v8', rocket: 'eng_v12', turbo: 'tb_single', twin: 'tb_twin', street: 'ty_sport', grippy: 'ty_semi', slicks: 'ty_hard', hot: 'ty_medium', magnet: 'ty_soft', spark: 'n2_small', nitro: 'n2_big', big: 'n2_twin', plasma: 'n2_port', hyper: 'n2_port' },
  packs: [{ luck: 3, rolls: 10, cost: 600 }, { luck: 10, rolls: 10, cost: 5000 }, { luck: 50, rolls: 5, cost: 40000 }]
};
// The road dresses for the car you drive (TRACK_OF, by the car's id; any other car drives a country road), the same road
// in the same place. Each look: `dashes`, the middle line (a country road's); `edge`, a white line along each edge; the
// kerbs, `kerb` along the road and `stripe` in the bends (taking turns every `every` samples, where the bend is at least
// `bend`; none: plain). Outside each bend, `bands` painted on the ground from the kerb out ([from, to] past its edge, in
// planet radii; their colours taking turns every `every` samples), a `wall` behind them (`at` past the kerb, `high`
// scene units: concrete under bright banners, a steel rail on posts, or a wall of tyres), and on the inside of the
// tightest bends a stack of tyres (`stack`). `stands`: grandstands by the start; `grid`: the start grid's boxes. Where
// anything stands in its way (a house, a lane, a lamp), or the land beside the road is not at its height (a bridge, a
// tunnel, a cutting), a piece is left out.
const TRACKS = {
  road: { name: 'Country road', dashes: true, kerb: '#f4f1ea', stripe: ['#e5483a', '#f4f1ea'], every: 4, bend: 2.2 },
  drift: { name: 'Drift course', edge: true, kerb: '#c9ccd2', stripe: ['#3a3e46', '#c9ccd2'], every: 2, bend: 1.8,
    bands: [{ from: 0, to: 0.008, colours: ['#e5483a', '#ffffff'], every: 2 }],                         // the clipping zones
    wall: { kind: 'banner', at: 0.009, high: 0.014, colours: ['#7a5cff', '#14b8c4', '#ffd23f', '#ff5c8a', '#00a86b'], every: 6 },
    stack: 2.6 },
  gt: { name: 'GT circuit', edge: true, kerb: '#f4f1ea', stripe: ['#e5483a', '#f4f1ea'], every: 3, bend: 1.6,
    bands: [{ from: 0, to: 0.009, colours: ['#cfcabd', '#c4beb0'], every: 5 }],                         // the gravel traps
    wall: { kind: 'rail', at: 0.011, high: 0.008 }, stands: 1, grid: true },
  f1: { name: 'Grand Prix circuit', edge: true, kerb: '#f4f1ea', stripe: ['#e5483a', '#f4f1ea'], every: 3, bend: 1.4,
    bands: [{ from: 0, to: 0.0025, colours: ['#2fa14a', '#ffffff'], every: 3 }, { from: 0.0025, to: 0.01, colours: ['#2f6fd6', '#e5483a'], every: 8 }],   // a green kerb, then run-off painted in stripes
    wall: { kind: 'tyres', at: 0.012, high: 0.008, colours: ['#2f6fd6', '#ffffff'], every: 2 }, stands: 2, grid: true }
};
const TRACK_OF = { drift: 'drift', track: 'gt', gtracer: 'gt', aero: 'gt', lemans: 'gt', junior: 'f1', classicf1: 'f1', retrof1: 'f1', concept: 'f1', formula: 'f1' };
// The sky: how many seconds the daylight lasts (from 6 to 18 on the clock of the place in view) and how many the night,
// and the seconds in the moon's month. The sun and the moon
// are the backdrop, on an arc across the top of the stage: their size as a share of the stage's width (the sun's disc,
// the moon's ball), how wide the arc spans, its top in grid units from the planet's room (up into the header's row; in
// the race, from under the readout), where its
// ends rest down the free space on the first screen, how far back they are drawn (a share of the camera's reach), and
// how far below the horizon they fade.
const SKY = { day: 200, night: 130, month: 95, sun: 0.13, moon: 0.085, wide: 0.42, top: -4, band: 0.34, depth: 0.92, fade: 0.08 };
// The endless run: a clock that runs down, and a checkpoint at each quarter of the loop that adds time.
const RUN = {
  start: 15,          // seconds on the clock at the start, on top of the drive to the first checkpoint
  bonus: 1.2,         // a checkpoint adds this share of the fastest AI's time to the next one ...
  fade: 0.025,        // ... a little less at each checkpoint ...
  least: 0.9,         // ... down to this share
  low: 5              // seconds left when the clock turns urgent
};
// The living world: how thickly the land is filled in, and the sizes and speeds of what lives on it: lengths over the land
// and speeds in planet radii (and seconds), heights and the models' sizes in scene units.
// The farms, the tractors, the boats and the planes stand at their true size against the car (the coupe is 4.3 m long, the road
// 5 m wide). A metre in scene units (heights, the models), and over the planet's face in planet radii:
const METRE = 1 / 36, METRE_PR = METRE / R;
// How much bigger than its model a farm's buildings are drawn. Everything else is drawn at its model's size (times its
// own `s`). The bale is drawn at its true size, with the fields and the tractor it lies among; the buildings are not:
// they stand with the village houses, a barn about twice the biggest house, a silo a little taller than the barn, a
// greenhouse the size of a house (at their true size they stood over the villages like giant houses).
const TRUE = {
  barn: 2.1,            // 0.07 by 0.1 across, 0.085 high (the biggest house: 0.048 by 0.044, 0.086 to its ridge)
  silo: 2.4,            // 0.14 high
  greenhouse: 1.8,      // 0.08 by 0.05
  hay: 4.3              // a bale 0.33 to 1.4
};
const sizeOf = (d) => (d.s || 1) * (TRUE[d.type] || 1);   // how big a thing is drawn, against its model
// The planes likewise: a little plane 8 m long with 11 m of wing, a business jet 16 m across its wings.
const SKY_CRAFT = { prop: 5.7, jet: 7.5 };

const LIFE = {
  lattice: 18400,       // places looked at over the whole planet when the land is filled in, about 0.026 apart
  woods: 0.1,           // where the forest noise is above this, there is forest
  farms: 0.14,          // where the farm noise is above this (and no forest), farmland
  // The verges of the road's own strip of land out in the open sea: a place looked at every `step` samples on each side,
  // a small tree there one time in so many (`trees`, of size `treeS`), a bush (`bushes`), else grass or (`flowers`) flowers.
  verge: { step: 2, trees: 0.12, bushes: 0.26, flowers: 0.3, treeS: [0.45, 0.62] },
  // Japan's own: how many of each a quarter grows ([least, most]), how much room each takes, its size, and how far it
  // keeps (`out`) from the road; a gate over the road needs a stretch no bendier than `bend`, `clear` samples from a
  // checkpoint, and `room` round it. Bamboo grows where the woods are `deep` past their edge. The farmhouse's size.
  japan: {
    volcano: { n: [1, 1], rad: 0.035, s: [0.85, 1.15], out: 0.1, ring: 0.06, alone: 0.6 },   // (the land round its foot kept clear, `ring` wide; no other within `alone`)
    pagoda: { n: [1, 2], rad: 0.01, s: [0.9, 1.15], square: 0.55, out: 0.03 },
    koi: { n: [2, 4], rad: 0.007, out: 0.025 },
    gate: { n: [2, 3], rad: 0.01, room: 0.025, bend: 5, clear: 24 },
    sakura: { rad: 0.009, s: [0.5, 0.8] },
    bamboo: { rad: 0.006, s: [0.38, 0.52], deep: 0.12 },
    deer: [2, 3],
    // a farm's farmhouse and its storehouse, in scene units: the farmhouse a little bigger than the biggest village house
    // (at 9 by 7.5 m it stood over the villages like a giant machiya)
    farmhouse: { w: 0.058, h: 0.054, d: 0.05 }, store: { w: 0.036, h: 0.042, d: 0.03 }
  },
  // a street: half its width, each pavement, the spacing of its points, how far it stands off the ground, the kerb's step;
  // the round paved square where streets cross (its radius, how far it stands over the pavements, its border of kerbstones),
  // the shade tree in a second square, and the room a chapel takes beyond a street's end
  street: { w: 0.0085, walk: 0.00525, step: 0.009, lift: 0.0016, curb: 0.0016, plaza: 0.023, plazaLift: 0.0004, border: 0.86, shade: 0.55, chapel: 0.017,
    // the lane on to the race road: its most steps, the most it turns in one, where it stops past the road's edge (just
    // outside the kerb), how far off square it may meet the road, how many road samples round the join must be plain,
    // how far the road may move from its end before the village is made again, and the highest ground it crosses
    lane: { most: 26, turn: 0.3, join: 0.009, slant: 0.5, calm: 5, miss: 0.003, high: 0.045 } },
  // The plan the land is built to: nothing stands on its own. Every building is one of a group laid out by rules (a
  // village's streets and plots, a farm's yard, a landmark with its own few buildings), and every group is joined to the
  // rest by a street, a lane or a footpath: on to the race road, into a lane already laid, or at the free end of a
  // village street (a gate, `gate` beyond its end). A lane: half its width, a footpath's, an apron's (a filling
  // station's, on to the road); the most steps it takes (of a street's step), the most it turns in one (radians), the
  // steepest it climbs (height over distance, scene units; `steep` up to a landmark on a hill, `hill` steps), what a
  // turn and a climb cost it against going straight on; how far off the race road's kerb it lines up to meet it square.
  // A group stands at least reach[0] and at most reach[1] from the network it joins (planet radii). A farm's yard: its
  // radius; a factory's forecourt.
  plan: { lane: 0.0046, path: 0.0026, apron: 0.011, most: 46, turn: 0.5, grade: 0.34, steep: 0.5, hill: 80, bend: 0.0012, climb: 0.0025, approach: 0.02, gate: 0.024,
    reach: [0.035, 0.26], yard: 0.022, court: 0.016 },
  // villages: how many on a planet; the main street's length (and the least worth building); cross streets' lengths,
  // the least, and how often one is left out
  village: { n: [3, 5], main: [0.07, 0.12], least: 0.065, side: [0.045, 0.08], sideLeast: 0.04, skip: 0.15 },
  // along a street: where the first house stands, the gap to the next, how often a garden comes first (and its width); a house's width, depth and height
  house: { first: [0.006, 0.016], gap: [0.0025, 0.0065], garden: 0.015, gardens: 0.14, w: [0.016, 0.024], d: [0.015, 0.022], h: [0.028, 0.052] },
  lampGap: 0.035,       // and the street lamps
  // cities: a grid of tall buildings (so many across by so many along), in blocks of two by two with a street between
  // blocks and a pavement round each; how often each size comes, and how many a planet tries for (times 4, over all the
  // land). A lot's width, the pavement, a street's width (over the land, in planet radii); the floors (the fewest, the
  // most in the middle of a small city, the most in the middle of the biggest) and a floor's height; how much of its
  // lot a building fills; how often a lot out toward the edge is a little park.
  city: { sizes: [[4, 4], [4, 8], [8, 8], [8, 12], [16, 12]], odds: [3, 3, 2, 1.5, 1], n: [0.5, 0.8], lot: 0.018, walk: 0.004, street: 0.012,
    floors: [2, 5, 14], floor: 0.011, fill: [0.74, 0.9], park: 0.12 },
  // an airport, at most one on a planet, laid out square on wide level land (planet radii, x along the runway, y across
  // it toward the buildings): the runway's length and half its width, the taxiway's half width and how far out its
  // middle runs, its links to the runway (x), the apron's half length and depth, the planes parked on it (x, and how
  // big they are drawn against the planes that fly, so they suit the little airfield), and the buildings along its back: the hangar, the terminal and the tower (x, how far behind the apron, and the room each
  // takes); how finely its ground is checked and held, and how much it may rise or fall along the runway
  airport: { len: 0.36, half: 0.038, taxi: 0.012, taxiAt: 0.075, links: [-0.15, 0.15], apron: [0.17, 0.13], stands: [-0.11, 0, 0.11], parked: 0.62,
    hangar: [-0.11, 0.055, 0.075], terminal: [0.03, 0.033, 0.085], tower: [0.15, 0.028, 0.02], sock: [0.12, -0.055],
    step: 0.03, cover: 0.022, level: 0.04, looks: 300, room: 0.16, tries: 24, turns: 8, lane: 110 },
  // a farm's fields (half their length and width, and the track between them), the rows of crops in one
  field: { lift: 0.0013, rows: 12, a: [7 * METRE_PR, 11 * METRE_PR], b: [5 * METRE_PR, 7.5 * METRE_PR], gap: 2 * METRE_PR },
  herd: {               // how many in a herd, how far they roam from home, how fast they walk and run
    sheep: { n: [4, 8], roam: 0.0325, walk: 0.006, run: 0.03, size: 1.15, rest: [1.5, 6.5] },   // and how big each is drawn, and how long it stands between walks
    cow: { n: [3, 5], roam: 0.0375, walk: 0.0045, run: 0.0225, size: 1.15, rest: [1.5, 6.5] },
    deer: { n: [2, 4], roam: 0.07, walk: 0.01, run: 0.055, size: 1.15, rest: [1.5, 6.5] },
    rabbit: { n: [2, 5], roam: 0.025, walk: 0.008, run: 0.04, size: 1.25, rest: [0.4, 1.9] },
    croc: { n: [2, 4], roam: 0.02, walk: 0.0022, run: 0.018, size: 1.2, rest: [5, 16] },   // basking on the sand, and slow about it
    astro: { n: [2, 4], roam: 0.05, walk: 0.007, run: 0.02, size: 1.2, rest: [1.5, 5] }   // astronauts round a moon site, hopping as they go
  },
  spread: 0.006,        // how far from a grazing spot (or a spot it runs to) an animal stops
  flee: 0.085,          // a car this close sends animals running
  boat: { sail: 2.5 * METRE_PR, motor: 6 * METRE_PR },   // speed round a boat's course (true size: a sailing boat 7 to 10 m long, a motor boat 6 to 7.5)
  // a pod of dolphins: how many, how fast round their circle, how long between leaps, how long a leap lasts and how high it goes,
  // how far apart they swim, how deep they cruise with the fin showing, how deep they go after a leap and for how long, how big
  pod: { n: [2, 4], speed: 0.018, gap: [2.5, 6], leap: 0.9, high: 0.011, behind: 0.012, under: 0.0055, deep: 0.006, dive: 0.9, size: 1.25 },
  wake: { stern: 0.04, every: { sail: 0.16, motor: 0.07 }, size: { sail: 0.026, motor: 0.034 } },   // the foam behind a boat: how far back, how often, how big
  walker: { speed: 0.0055, stride: 0.00225, bob: 0.0004 },   // people strolling along a pavement: speed, the length of a step, the lift of each step
  tractor: { size: 4.4, dust: 0.5, dustAt: 0.07 },        // drawn this big (3.5 m long), a puff of dust this often, this high
  smoke: { house: { every: 3.2, size: 0.016 }, factory: { every: 0.6, size: 0.02 }, camp: { every: 0.7, size: 0.012 }, volcano: { every: 1.1, size: 0.034 } },
  // now and then a wave rolls out over the sea from a point far out: how often (the first after `first` s, then every
  // `every` s give or take `jitter` of it), how fast and wide and high, how soon it is up, and over what distance it dies away
  surge: { every: 14, first: 6, jitter: 0.3, speed: 0.055, width: 0.015, height: 0.006, rise: 0.03, fade: [0.3, 0.7] }
};
const SEA = -0.016;    // the sea's surface, measured from the planet's radius (scene units)
const FOAM = 0.018;    // how deep the seabed is where the shore foam ends
const DEFAULT_SEED = 2607;
const PLACES = ['1st', '2nd', '3rd', '4th'];
const DEV = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));   // switches for tests, after # in the address: debug (a tap on the planet, or Enter, starts a race: for players that way in is cut for now), bot (an autopilot drives for you; bot=drift, one that drifts), speed=4 (the race runs faster), area=N (the country turns over every N s), morph=N (the first screen's country turns after N s and every N s after; 0: never), quality=N (a fixed step of QUALITY, 0 the best; no auto quality), debug

const $ = (s, root = document) => root.querySelector(s);
const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// The screen's edges. In the Android app the page fills the whole screen, under the notch and the hidden bars, and the
// keyboard never makes it smaller: the app says (grandEarthEdges, and GrandEarthApp.edges() as the page starts) how far
// in from each edge to keep the buttons, how round the screen's bottom corners are and how tall the keyboard is, in CSS
// px, and the style takes them (--app-*). On the web, where the browser can, the keyboard is laid over the page the same
// way and the browser says how tall it is.
const IN_APP = /GrandEarthApp/.test(navigator.userAgent);
window.grandEarthEdges = (o) => {
  const s = document.documentElement.style;
  for (const k of ['top', 'right', 'bottom', 'left', 'corner', 'kb']) {
    const v = Number(o && o[k]);
    s.setProperty('--app-' + k, (Number.isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : 0) + 'px');
  }
};
if (window.GrandEarthApp && typeof window.GrandEarthApp.edges === 'function') {
  try { window.grandEarthEdges(JSON.parse(window.GrandEarthApp.edges())); } catch (e) {}
} else if (!IN_APP && window.top === window && navigator.virtualKeyboard) {
  try {
    navigator.virtualKeyboard.overlaysContent = true;
    navigator.virtualKeyboard.addEventListener('geometrychange', (e) => document.documentElement.style.setProperty('--app-kb', Math.round(e.target.boundingRect.height) + 'px'));
  } catch (e) {}
}

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem('pebblegp.' + key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  },
  set(key, value) { try { localStorage.setItem('pebblegp.' + key, JSON.stringify(value)); } catch (e) {} }
};

/* ---------- colours of the 3D scene, all in one place ---------- */
const SCENE = {
  skyLight: '#eef5ff', sunLight: '#fff3df',
  floorShadow: '21,23,27',
  road: '#2a2e36', kerb: '#f4f1ea', kerbStripe: '#e5483a', roadLine: '#ffffff', gate: '#ffffff',
  cloud: '#ffffff',
  carDark: '#1c1e23', carGlass: '#2a3240', hub: '#d9dde3', lamp: '#fff3c4', tail: '#ff3b30', rivalCar: '#ffffff', carTrim: '#f4f5f7', neon: '#7fe9ff',
  foam: '#ffffff', sail: '#ffffff', window: '#4a6282', door: '#7a5238',
  bridge: '#f1ece0', bridgeTop: '#fffdf8', bridgeUnder: '#b5ad9e', bridgeSteel: '#5b6370', pier: '#cfc7b6', tunnel: '#2f333b', portal: '#e6dfd0', canyonWarm: '#c99a6b', pad: '#ffd23f', bird: '#3a3e46',
  skid: '#202227',
  // the sky: the sun's disc and glow, its light low in the sky, the light of the night side, the sky round the car by day
  // (horizon, overhead) and by night, the moon's face and its seas, and what lights up after dark
  sunDisc: '#ffd23f', sunEdge: '#ffa62b', sunGlow: '255,186,64', dusk: '#ffae78', nightLight: '#44559a',
  sunCore: '#ffffff', skyDay: ['#ffffff', '#cfe6ff'], skyNight: ['#2b3d72', '#0a1130'], skyDusk: '#ffc59a', star: '#ffffff',
  moonFace: '#f1ede4', moonSea: '#c9c4ba', windowGlow: '#ffc35c', beam: '#fff0c4', marking: '#ffffff',
  // the living world: village streets, their pavements and kerbs, building materials, tents and fire, light from lamps,
  // a mast's warning light, animals, people's skin and clothes, boats and the plane
  street: '#5f6570', walk: '#f1ebdf', curb: '#d3cbbb', stone: '#d9d1c1', darkStone: '#a59d8f', brick: '#d46b4f', wood: '#a8754d',
  metal: '#dde1e6', steel: '#8a919b', glassHouse: '#d9f4f8', dome: '#f5f5f2', stripe: '#ef4b3c', canvas: ['#ff8a3a', '#49a9ee', '#ffd23f'],
  fire: '#ff9d3a', lampLight: '#ffd27a', beacon: '#ff3b30', hay: '#efc75a', water: '#8fd3ff',
  wool: '#ffffff', woolFace: '#3a3e46', cow: '#ffffff', cowPatch: '#2f3237', deer: '#b5784a', deerTail: '#f4e6d2', rabbit: '#c9b6a1', hoof: '#3a3e46',
  croc: '#5f7f4a', crocBelly: '#c9c28e', dolphin: '#8fa3b5', dolphinBelly: '#eef3f7',
  skin: ['#f3c9a8', '#d59a70', '#8f5d3e'], cloth: ['#49a9ee', '#ff6b4a', '#ffd23f', '#00a86b', '#3a3e46', '#ffffff', '#b79cf0'],
  motorBoat: '#ffffff', plane: '#ffffff', planeStripe: '#ef4b3c',
  // the airport: its runway and taxiways, the apron's concrete, the lines painted on them
  runway: '#43474f', apron: '#d5d3cd', taxiLine: '#ffc928', runwayEnd: '#3ddc84',
  // the Moon's base: solar panels, the lander's gold foil, a rover's tyres; the Earth in the Moon's sky, its sea and land
  solar: '#23386b', foil: '#e8b54a', earthSea: '#2f6fd0', earthLand: '#5fae55', moonPath: '#cfceca', moonCurb: '#8e8d88',
  // and the rest of the Moon's: printed regolith, ore, the rock round a lava tube's mouth and the dark down in it
  regolith: '#bcb8ae', ore: '#857e73', caveRock: '#8f8d88', hole: '#0b0c10',
  base: '#ffffff', builder: '#ffffff', halo: '255,255,255', haloNight: '#3d5fb8', haloSpace: '#1c1f27',
  smoke: '#ffffff', spark: ['#ffd23f', '#ffffff', '#ff8a3a'],
  // Japan's paint: shrine vermilion, dark tile and wood, a castle's gold, the koi
  vermilion: '#e5482f', tile: '#3a404a', darkWood: '#5a3b2c', gold: '#f2c14e', koi: ['#ff7a2f', '#ffffff']
};
const BIOMES = [
  { id: 'meadow', deep: '#2b7fd6', water: '#55b3f2', sand: '#f3dfa2', land: ['#86d35f', '#6fc24d'], rock: '#a3a9ad', snow: '#ffffff', tree: ['#2f9150', '#43a85c', '#3d9a3f'], trunk: '#8a5a3c', wall: ['#fff8ee', '#fdeccd', '#eef4f7'], roof: ['#ff6b4a', '#ffb03a', '#4f8fe0'], sky: '#8fd0ff', dust: ['#ffd23f', '#49a9ee', '#ff6b4a'],
    bush: ['#4fae4f', '#68c15a', '#3f9a4a'], grass: ['#5fbf45', '#78cf52'], flowers: ['#ffffff', '#ffd23f', '#ff8fb1', '#b79cf0', '#ff6b4a'], crops: ['#f2cf5b', '#a3d65a', '#c58f5d', '#b9a3f0', '#e9b04a'],
    // Japan's: fresh meadows, a floor of fallen petals under the groves, cherry blossom, bamboo, plaster walls under dark
    // tile, young rice in the paddies, and the blue of a far mountain
    japan: { land: ['#9fd468', '#f5d0cf'], blossom: ['#ffc3d5', '#ffaccb', '#ffdbe7'], bamboo: ['#78bd4a', '#94cf5c', '#5fa63f'],
      wall: ['#f7f1e3', '#efe3cb', '#f3ead8'], roof: ['#3b414c', '#4a515d', '#2e333b'], paddy: ['#8fd47c', '#a6dd86', '#7dc8a0'], mountain: '#7f8db0' } }
];
// The Moon, a world of its own (genPlanet's `world` 'moon'): grey dust and rock, no sea, no air and no life. Where an
// earth would have sea it has flat dark plains; its land stands `lift` higher than an earth's, and craters are pressed
// into it (`craters` of them, `rad` radians across, a bowl down to `deep` at the middle with a rim round it). A black sky
// with the stars out by day, and the Earth in it. The Moon is not one of BIOMES: an earth draws its biome from those,
// and stays as it was.
// What stands on it is laid out in sites, each square on level ground clear of all (`span`: x along its length, y to
// its front, planet radii; no more than `level` up or down under it), a lane on from its front into the network:
//   camp: the base. White domes joined by tubes, solar panels behind, a radio dish, a landing pad with a lander, a
//     rover by the door and a flag; at one end a new dome being printed, at the other front corner the rovers' garage
//     with two parked at its chargers.
//   mine: out at the end of a monorail from the base (`rail`: how far, how high its beam stands over the highest ground
//     under it, its pylons' spacing): a digger, a conveyor up to the loading hopper by the station, ore piles.
//   port: the spaceport. A rocket on its launch pad beside the service tower, the fuel and oxygen tanks, the cargo
//     depot (containers under a gantry crane).
//   solar: a solar farm, rows of panels and the box they feed. lab: a science station, its hut, a sensor mast, a
//     seismometer and a laser mirror. cave: the way down into a lava tube, a lit ramp into the dark.
const MOON = {
  lift: 0.012, craters: [18, 28], rad: [0.03, 0.15], deep: 0.022, bright: 0.06,   // (bright: how much paler a rim shows)
  sky: ['#04050a', '#0b0e18'],                    // the sky round the car (horizon, overhead); the page round it is .frame.is-space's
  camp: {
    domes: [[0, 0, 1], [-0.085, -0.02, 0.62], [0.085, -0.02, 0.62]], dome: 0.035,   // x, y, size; the big dome's radius
    solar: [[-0.075, -0.085], [-0.025, -0.085], [0.025, -0.085], [0.075, -0.085]], dish: [-0.135, -0.08], pad: [-0.17, 0.035],
    rover: [0.045, 0.07], flag: [-0.04, 0.06], print: [0.18, -0.02], garage: [0.15, 0.085], parked: [[0.132, 0.128], [0.168, 0.128]],
    span: [-0.21, 0.22, -0.11, 0.14], level: 0.022, looks: 120, tries: 24, lane: 90
  },
  mine: { station: [-0.09, 0], hopper: [-0.05, 0.035], belt: [[-0.045, 0.035], [0.062, 0.035]], digger: [0.085, 0.035], ore: [[0, -0.045, 1], [0.05, -0.05, 0.8], [0.1, -0.03, 1.1]],
    span: [-0.12, 0.13, -0.08, 0.07], level: 0.024 },
  rail: { reach: [0.32, 0.4, 0.48], high: 0.032, step: 0.03, level: 0.035, fan: 0.35 },
  port: { pad: [0.1, 0], rocket: [0.1, 0], tower: [0.1, -0.05], tanks: [-0.02, -0.035], cargo: [-0.11, 0.01],
    span: [-0.17, 0.16, -0.08, 0.07], level: 0.02, looks: 90, tries: 16, lane: 90 },
  solar: { rows: [-0.05, 0, 0.05], cols: [-0.125, -0.075, -0.025, 0.025, 0.075, 0.125], box: [0.17, 0],
    span: [-0.16, 0.2, -0.08, 0.08], level: 0.022, looks: 90, tries: 16, lane: 90 },
  lab: { hut: [0, -0.03], mast: [-0.05, 0.01], seismo: [0.04, 0.03], mirror: [0.05, -0.03], span: [-0.08, 0.08, -0.06, 0.06], level: 0.02, looks: 70, tries: 12, lane: 90 },
  cave: { span: [-0.06, 0.06, -0.06, 0.06], level: 0.03, looks: 70, tries: 12, lane: 90 },
  step: 0.03, cover: 0.022, turns: 8,             // the grid a site's ground is checked on, the room held round each point, the ways it is turned
  rover: 0.012, roverWait: 3, roverEnd: 0.012,    // how fast a rover drives along its site's lane (radians a second), how long it stops at each end, how far short of the road it turns
  train: { speed: 0.03, wait: 4, stop: 0.025 },   // the monorail's train: how fast, how long it stands at each end, and how far in from the beam's end it stops (at the deck)
  sats: 3,                                        // satellites going round (the planes of an earth)
  rocks: 0.16                                     // of the places looked at, how many get a boulder
};
const MOON_BIOME = Object.assign({}, BIOMES[0], {
  id: 'moon', land: ['#b4b3ae', '#a09f9a'], sand: '#7f7e7a', rock: '#cac9c4', snow: '#e6e5e0', sky: '#5d6270', deep: '#3a3c42', water: '#6b6e75',
  dust: ['#dddcd7', '#a3a29d', '#ffffff'],
  japan: Object.assign({}, BIOMES[0].japan, { land: ['#b9b8b3', '#a3a29d'] })
});
const PAINTS = [
  { id: 'vermilion', name: 'Vermilion', hex: '#ff4a1c' },
  { id: 'cobalt', name: 'Cobalt', hex: '#2348ff', night: '#7d93ff' },
  { id: 'mint', name: 'Mint', hex: '#00a86b' },
  { id: 'graphite', name: 'Graphite', hex: '#3a3e46', night: '#a9afbd' }
];

/* ---------- vector maths on plain arrays, so a planet generates without the 3D library ---------- */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// Two directions along the ground at p. A model's yaw is measured in this frame, by the generator and by the view alike.
const frameAt = (p) => { const t = norm(cross(Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], p)); return [t, cross(p, t)]; };
const yawOf = (p, f) => { const [t, s] = frameAt(p); return Math.atan2(dot(f, s), dot(f, t)); };
const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function blur(arr, radius, passes) {
  let a = arr.slice();
  const n = a.length;
  for (let p = 0; p < passes; p++) {
    const b = new Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let d = -radius; d <= radius; d++) s += a[(i + d + n) % n];
      b[i] = s / (radius * 2 + 1);
    }
    a = b;
  }
  return a;
}

// Smooth 3D noise in about -1..1, three layers.
function makeNoise(seed) {
  const hash = (x, y, z) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1103515245) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const n3 = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = ease(x - xi), v = ease(y - yi), w = ease(z - zi);
    return mix(
      mix(mix(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), mix(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
      mix(mix(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), mix(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
      w) * 2 - 1;
  };
  return (p, f) => n3(p[0] * f + 11.3, p[1] * f + 5.7, p[2] * f + 3.1) * 0.6
    + n3(p[0] * f * 2.1 + 1.7, p[1] * f * 2.1 + 9.2, p[2] * f * 2.1 + 4.4) * 0.28
    + n3(p[0] * f * 4.3 + 7.9, p[1] * f * 4.3 + 2.6, p[2] * f * 4.3 + 6.5) * 0.12;
}

const formatLap = (t) => {
  const m = Math.floor(t / 60);
  return m + ':' + (t - m * 60).toFixed(2).padStart(5, '0');
};
const formatKm = (km) => km.toFixed(2) + ' km';
// Money, in as few figures as tell it: every dollar up to ten thousand, then three figures and K, M, B or T. Never
// rounded up: it does not show more than there is.
const formatCash = (n) => {
  if (n < 1e4) return '$' + Math.floor(n).toLocaleString('en-US');
  let v = n, i = -1;
  while (v >= 1000 && i < 3) { v /= 1000; i++; }
  const d = v >= 100 ? 0 : v >= 10 ? 1 : 2, f = Math.pow(10, d);
  return '$' + (Math.floor(v * f + 1e-9) / f).toFixed(d) + 'KMBT'[i];
};
// A round price near x: two figures, the second a 0 or a 5 (95, 150, 2,500).
const roundPrice = (x) => { const m = Math.pow(10, Math.floor(Math.log10(x)) - 1) * 5; return Math.max(m, Math.round(x / m) * m); };
const formatLeft = (t) => {             // the run's clock: minutes, seconds and tenths
  const m = Math.floor(t / 60);
  return m + ':' + (t - m * 60).toFixed(1).padStart(4, '0');
};

