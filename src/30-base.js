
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
// down from it. Nothing else (a tunnel, a canyon) comes within `keep` samples of a crossing, on either way.
const OVER = { clear: 0.065, margin: 0.06, ramp: 20, keep: 44 };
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
const COUNTRY = { forest: ROADS, japan: TOUGE };
const AREA = { every: 60, sharp: 4, peaks: 1.5, japan: 0.5 };
// The first screen's slow change of country: after `first` seconds there and every `every` after, the whole planet turns
// to the other kind (forest or Japan). A front crosses it from the far side in `secs` seconds; each thing changes over
// `width` of the way across (along the front's direction, -1 to 1), a little early or late by up to `ragged` of that,
// in a puff of `puff` bits.
// Auto quality: on a phone that cannot keep up, the picture gets lighter a step at a time: less sharp, then smaller
// shadows, then none. Judged on the gaps between frames over `window` s at a time, once `settle` s have passed: a middle
// gap over `slow` ms takes a step down; a step that does not make the frames quicker (a phone held to 30 a second, or
// a slow script, not slow drawing) is taken back, and judging stops. The step reached is kept for next time, less one,
// so one busy moment does not keep the picture plain for good.
const QUALITY = { settle: 4, window: 3, slow: 26, gain: 0.9, steps: [{ dpr: 2, shadow: 2048 }, { dpr: 1.5, shadow: 1024 }, { dpr: 1.2, shadow: 1024 }, { dpr: 1, shadow: 0 }] };
const MORPH = { first: 30, every: 75, secs: 36, width: 0.09, ragged: 0.5, puff: 5 };
// Cherry petals in Japan, round your car in a race: the chance of one each puff of the trail, how far ahead and to each
// side, how high, how fast the wind carries them across, their size, life, and how fast they fall.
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
  3.1129,-.2153,-.3669,.5287,-.1516,-.2191,-.0416,-.1354,-.0307,.0754,-.0567,.1102,.2531,.1356,-.0118,-.1513,-.0339,
  -.0842,-.2842,-.1941,-.0297,.1808,-.0649,-.1749,-.3805,-4.4552,-.6472,-.8146,.5025,.0607,-.0404,.3169,.026,-.1586,
  -.3533,-.0269,.1921,.2764,.1713,.2761,-.0171,-.0052,-.2078,-.1449,-.2645,-.0799,.1572,.1791,-.1564,-.4816,-.2979,
  -.0339,-.4775,-.0369,3.379,.5595,-.0077,-.3487,.2107,-.1729,-.803,.7249,-.1895,-1.2845,-.0502,-.3408,-.0181,.131,
  .7675,.073,-.1652,.4188,.2664,.1183,.0936,-1.7536,-.759,-.7759,-1.2131,-.3711,-.1573,-.0562,.1261,.444,-.2899,.1905,
  .8778,-.0506,-.4404,-.2358,.2482,.1362,.128,-.107,.2415,-.0167,1.0153,.1031,.1819,-.3153,.5276,.2813,-2.1241,.7161,
  .1772,-.9281,-.2978,-.0788,.3757,-.2959,.3488,-.207,-.6299,-.4119,.5266,-1.2846,-.0236,.1154,-.5737,.2453,.0327,
  .0178,-.7308,7.6619,-.1435,-1.1024,-.1927,-5.4653,-.2476,.5971,-.6731,-1.4497,-.3431,-.9648,.0477,-.279,-.713,-.222,
  -.6786,.4516,-.8492,.3395,.2085,-.0542,.1666,.2001,.7973,.1957,.1036,-.1357,.0968,.5018,-1.8227,.8185,-.3448,-.9472,
  -2.2996,.0349,.1954,-.3918,-1.0085,-.6488,.9125,-.5439,-1.6391,-.5482,-1.1114,.0842,-1.6621,-.2974,-.0293,.3344,
  -.0275,.389,.094,.7988,.0638,.4343,-.1372,.2572,1.9011,2.9705,.2087,-.273,-.1634,-.5347,1.6748,-4.1901,1.5796,
  -1.7414,.5965,.0142,.006,-.5191,-.2039,.0208,-1.2289,-.3275,.0096,-.4491,-.1717,-.1687,-1.3664,-.1817,.7824,.1943,
  -.0883,-.0912,-.6585,-.4,-.55,.3719,.3722,-.9473,.3952,-1.1119,.1792,.2085,-.6644,.1001,.0194,.3853,-.2699,-.5674,
  -.0348,-.0001,-.2179,-3.574,-1.4215,.041,-.711,.475,3.8345,-2.568,.7968,-.7034,-.6883,-.2864,-.6502,-.365,-.5231,
  -.2995,-.0621,.1666,.0243,-.0386,.1278,.405,.3332,.4576,-.0061,-.5243,.1014,-.1498,-.1196,-.7888,-.3138,.1298,.4848,
  -.2571,.3439,.74,-.6075,.1473,.2493,-.4623,-.4776,.264,.0288,.0626,.1466,-.6009,-3.5371,4.4239,-1.0425,.6855,-.0478,
  -1.0064,-.1461,.6695,.9842,.8365,-.6377,-.0782,-.0851,.6828,.6033,-.2721,-.1242,-.0623,.3281,.0532,.0674,.0289,
  -.0592,-.2243,-.4115,.8832,.4028,.5137,1.5531,-.4297,-.1717,.0799,-.1993,-.3147,-.5599,-.0899,.067,.5721,-1.4364,
  -.2165,-.468,-.2135,.0655,-.8154,-.2192,-.0798,-.4353,-.1104,.1144,.1181,.0709,.17,.1603,-.2607,-.1113,3.3463,
  -1.4532,-.3837,-.2962,-.4288,-.2036,.111,-.2079,-.0579,-.1514,-.4771,1.849,-.1469,1.3809,-.3446,-.0341,.9824,-.1164,
  .2615,-.0049,.1944,-.9587,.7857,-1.216,.1111,-.9683,.009,.3151,-.549,-1.2939,-.0531,-.3218,.2158,-1.617,-.1994,.2913,
  -1.3168,1.7108,-1.0209,-.1126,-.2817,.1821,.2568,.0432,-.1444,.135,.0361,.1296,-1.1892,-.2228,-3.716,1.5924,.3267,
  .7027,.0509,.0981,-.9162,.5404,.7957,-.2585,.292,-1.0879,-.5722,-2.3694,-.107,.2093,-1.3225,.0365,-.0337,-.2551,
  -.1918,-.0841,-4.2061,.1233,.1033,1.3111,-.1884,.2817,1.4741,1.1859,-.1291,.1885,-.2716,2.5828,.5862,-2.8314,1.6834,
  1.6131,.0136,.5936,-.0556,.7521,-.0526,.0105,.0569,.284,.1737,.2081,-.3919,-.1939,.5923,.024,.4265,-1.1346,-3.9679,
  -.5454,.1051,.0326,-2.1577,-.6649,-.1578,-.7028,-.7835,-2.0003,.456,.1984,-.3159,.1036,-.0579,.0029,-.0296,.1675,
  .2733,-.5525,-.2893,5.6822,-.6119,-.039,-.228,.07,.7909,-1.0247,.393,-.4547,-.2067,-.079,-.7885,-.166,-.3907,.0128,
  .046,-.0336,.0547,-.0141,-.3165,.4609,.1981,.2413,.7752,.1607,-.0176,.0736,.0529,-.2114,-.9165,.1892,.4211,-.5032,
  .5874,.0846,-.3427,-.4814,1.4841,-.0277,-.3125,-.3077,.5513,.0944,-.1428,.1859,-.0593,.014,-.2825,-2.1778,1.6368,
  -.1548,-.2236,.0014,.9376,-.4645,-.5454,.4673,-.2842,2.1381,-1.3447,-3.0434,.1585,2.3914,1.48,-.2999,.0431,.2464,
  -1.8713,-1.0592,3.351,-.3029,.3612,-.2341,-.6854,.2118,1.758,-.0687,-.0029,-.2031,.4926,-2.5911,-.0273,2.2807,-.3117,
  -1.2107,-2.6166,-.3128,-2.643,-.9321,1.6798,.1811,.0462,.054,.4576,1.8248,-1.4332,.2164,.0601,-.5666,-.7011,-.9174,
  -.0683,1.293,-.1156,1.4044,.4328,.2202,-1.6735,1.1208,.4728,.3905,1.5961,-.3876,-1.4848,.0778,-.0164,-1.1579,1.6055,
  .2936,-.0893,-1.3847,1.0348,.314,.0998,-.0014,.243,-2.7539,-.0544,2.5603,-.3343,.3766,2.0087,-1.1798,-1.9315,-.3013,
  -.7793,-1.1859,1.3495,-.1518,2.7328,1.2832,1.7191,-.4275,-1.6527,-.5006,-.0088,-.6637,.8934,-.0988,.6785,.1996,
  1.4035,.2442,-.0794,.2082,-.3065,-1.2435,.0241,-.8488,.3561,.1757,.1566,.1485,-.1478,.0292,-.1825,.2646,.1202,
  -1.5458,-.705,-.3396,-.2594,.3813,.0793,-1.2679,.3944,.0043,.0219,-.211,.1754,-.5028,-.5718,1.3533,.0677,.73,-.9114,
  -.6586,2.6759,.017,-.5785,.4032,.8238,.4036,-.1056,1.0513,.0253,-1.5221,.1945,-.4736,-.5386,.7966,.9646,-.2652,.1757,
  .2912,.7168,.0421,.1086,-.0367,-.8634,-.5236,.4346,-.7519,.3294,-.2646,.3052,.1316,-.2638,1.0471,.4827,.0645,.5868,
  .1931,-.1176,.0232,-.2872,.4438,-.0489,-.1135,-1.5595,.4188,.0863,-.1227,1.7949,-.1812,-.0124,-1.0467,-1.5919,.2724,
  -1.4703,-.8126,.456,-.328,.1856,-.2616,-.0229,3.4565,.7537,4.6221,2.4537,-.545,.6717,2.8612,.5234,-.3662,.1791,
  1.0075,-.0646,-3.6148,.6991,2.7533,-2.5821,-.5125,1.5484,.2831,2.311,-.4319,2.1528,.3118,.2728,-.2705,-.2989,-.171,
  -.208,-3.3354,-.0311,.9978,-.0799,.2879,.9017,-.8894,-.2759,3.08,.2372,1.8066,-2.121,.494,1.0351,-2.2581,.4551,
  -.6276,-2.3298,1.5879,-.4971,-.5792,.9024,1.7925,.2076,-.6967,-.7312,-.6099,-1.3344,1.0985,1.6907,-.1186,.5333,
  -1.5255,-.9327,-.451,.2146,-1.4427,-2.0649,1.4829,.2215,.7191,.7746,1.187,-3.1539,.3095,1.4092,-.0443,.016,.0481,
  .5543,.4123,.0821,.1367,.2825,.0879,-.8448,-.0431,-1.4108,-4.0476,-5.0566,-1.488,-1.4348,.6686,2.5923,-.4424,-.3526,
  -1.5147,-.9466,-3.9559,-.1581,.142,.0348,2.7415,3.1055,-1.8539,2.9369,-.8553,1.6273,5.4039,2.3039,-3.4331,2.7184,
  .8375,-.6787,-2.2854
];
// The first screen's tandem, as at a drift event: a lead car and a chase car on the same line, the chase `gap` behind
// (along the road, in planet radii). The chase goes faster by `pull` for each planet radius it is out, at most `most`
// faster or slower (shares of its top speed), and brakes when it is closer than `near`. Each `hold` seconds the two
// change places: the lead eases off by `ease` and the chase, now looking out for the other car, passes; it leads once it
// is `clear` ahead. `pace`: their top speed, a share of a race's. Smoke and marks past `smoke` of slide; driven in
// steps of `step` seconds, a puff every `puff`.
const TANDEM = { gap: 0.055, near: 0.032, pull: 1.4, most: 0.1, hold: 24, ease: 0.4, clear: 0.035, pace: 0.96, smoke: 0.17, step: 1 / 120, puff: 0.05 };
// The sky: seconds in a day and in the moon's month, and how far the sun's path leans off its axis. The sun and the moon
// are the backdrop, on an arc across the top of the stage: their size as a share of the stage's width (the sun's disc,
// the moon's ball), how wide the arc spans, its top in grid units from the planet's room (up into the header's row; in
// the race, from under the readout), where its
// ends rest down the free space on the first screen, how far back they are drawn (a share of the camera's reach), and
// how far below the horizon they fade.
const SKY = { day: 300, month: 95, decl: 0.28, sun: 0.13, moon: 0.085, wide: 0.42, top: -4, band: 0.34, depth: 0.92, fade: 0.08 };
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
const LIFE = {
  lattice: 18400,       // places looked at over the whole planet when the land is filled in, about 0.026 apart
  woods: 0.1,           // where the forest noise is above this, there is forest
  farms: 0.14,          // where the farm noise is above this (and no forest), farmland
  // Japan's own: how many of each a quarter grows ([least, most]), how much room each takes, its size, and how far it
  // keeps (`out`) from the road; a gate over the road needs a stretch no bendier than `bend`, `clear` samples from a
  // checkpoint, and `room` round it. Bamboo grows where the woods are `deep` past their edge. The farmhouse's size.
  japan: {
    volcano: { n: [1, 1], rad: 0.035, s: [0.85, 1.15], out: 0.1 },
    pagoda: { n: [1, 2], rad: 0.01, s: [0.9, 1.15], square: 0.55, out: 0.03 },
    koi: { n: [2, 4], rad: 0.007, out: 0.025 },
    gate: { n: [2, 3], rad: 0.01, room: 0.025, bend: 5, clear: 24 },
    sakura: { rad: 0.009, s: [0.5, 0.8] },
    bamboo: { rad: 0.006, s: [0.38, 0.52], deep: 0.12 },
    deer: [2, 3],
    farmhouse: { w: 0.026, h: 0.013, d: 0.02 }
  },
  // a street: half its width, each pavement, the spacing of its points, how far it stands off the ground, the kerb's step;
  // the round paved square where streets cross (its radius, how far it stands over the pavements, its border of kerbstones),
  // the shade tree in a second square, and the room a chapel takes beyond a street's end
  street: { w: 0.0085, walk: 0.00525, step: 0.009, lift: 0.0016, curb: 0.0016, plaza: 0.023, plazaLift: 0.0004, border: 0.86, shade: 0.55, chapel: 0.017,
    // the lane on to the race road: its most steps, the most it turns in one, where it stops past the road's edge (just
    // outside the kerb), how far off square it may meet the road, how many road samples round the join must be plain,
    // how far the road may move from its end before the village is made again, and the highest ground it crosses
    lane: { most: 26, turn: 0.3, join: 0.009, slant: 0.5, calm: 5, miss: 0.003, high: 0.045 } },
  // villages: how many on a planet; the main street's length (and the least worth building); cross streets' lengths,
  // the least, and how often one is left out
  village: { n: [3, 5], main: [0.07, 0.12], least: 0.065, side: [0.045, 0.08], sideLeast: 0.04, skip: 0.15 },
  // along a street: where the first house stands, the gap to the next, how often a garden comes first (and its width); a house's width, depth and height
  house: { first: [0.006, 0.016], gap: [0.0025, 0.0065], garden: 0.015, gardens: 0.14, w: [0.016, 0.024], d: [0.015, 0.022], h: [0.028, 0.052] },
  lampGap: 0.035,       // and the street lamps
  field: { lift: 0.0013, rows: 9 },
  herd: {               // how many in a herd, how far they roam from home, how fast they walk and run
    sheep: { n: [4, 8], roam: 0.0325, walk: 0.006, run: 0.03, size: 1.15, rest: [1.5, 6.5] },   // and how big each is drawn, and how long it stands between walks
    cow: { n: [3, 5], roam: 0.0375, walk: 0.0045, run: 0.0225, size: 1.15, rest: [1.5, 6.5] },
    deer: { n: [2, 4], roam: 0.07, walk: 0.01, run: 0.055, size: 1.15, rest: [1.5, 6.5] },
    rabbit: { n: [2, 5], roam: 0.025, walk: 0.008, run: 0.04, size: 1.25, rest: [0.4, 1.9] },
    croc: { n: [2, 4], roam: 0.02, walk: 0.0022, run: 0.018, size: 1.2, rest: [5, 16] }   // basking on the sand, and slow about it
  },
  spread: 0.006,        // how far from a grazing spot (or a spot it runs to) an animal stops
  flee: 0.085,          // a car this close sends animals running
  boat: { sail: 0.0065, motor: 0.016 },   // speed round a boat's course
  // a pod of dolphins: how many, how fast round their circle, how long between leaps, how long a leap lasts and how high it goes,
  // how far apart they swim, how deep they cruise with the fin showing, how deep they go after a leap and for how long, how big
  pod: { n: [2, 4], speed: 0.018, gap: [2.5, 6], leap: 0.9, high: 0.011, behind: 0.012, under: 0.0055, deep: 0.006, dive: 0.9, size: 1.25 },
  wake: { stern: 0.016, every: { sail: 0.16, motor: 0.07 }, size: { sail: 0.011, motor: 0.016 } },   // the foam behind a boat: how far back, how often, how big
  walker: { speed: 0.0055, stride: 0.00225, bob: 0.0004 },   // people strolling along a pavement: speed, the length of a step, the lift of each step
  tractor: { size: 1.1, dust: 0.5, dustAt: 0.022 },        // drawn this big; a puff of dust this often, this high
  smoke: { house: { every: 3.2, size: 0.016 }, factory: { every: 0.6, size: 0.02 }, camp: { every: 0.7, size: 0.012 }, volcano: { every: 1.1, size: 0.034 } },
  // now and then a wave rolls out over the sea from a point far out: how often (the first after `first` s, then every
  // `every` s give or take `jitter` of it), how fast and wide and high, how soon it is up, and over what distance it dies away
  surge: { every: 14, first: 6, jitter: 0.3, speed: 0.055, width: 0.015, height: 0.006, rise: 0.03, fade: [0.3, 0.7] }
};
const SEA = -0.016;    // the sea's surface, measured from the planet's radius (scene units)
const FOAM = 0.018;    // how deep the seabed is where the shore foam ends
const DEFAULT_SEED = 2607;
const PLACES = ['1st', '2nd', '3rd', '4th'];
const DEV = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));   // switches for tests, after # in the address: bot (an autopilot drives for you; bot=drift, one that drifts), speed=4 (the race runs faster), area=N (the country turns over every N s), morph=N (the first screen's country turns after N s and every N s after; 0: never), quality=N (a fixed step of QUALITY, 0 the best; no auto quality), debug

const $ = (s, root = document) => root.querySelector(s);
const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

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
  carDark: '#1c1e23', carGlass: '#2a3240', hub: '#d9dde3', lamp: '#fff3c4', tail: '#ff3b30', rivalCar: '#ffffff',
  foam: '#ffffff', sail: '#ffffff', window: '#4a6282', door: '#7a5238',
  bridge: '#f1ece0', pier: '#cfc7b6', tunnel: '#2f333b', portal: '#e6dfd0', canyonWarm: '#c99a6b', pad: '#ffd23f', bird: '#3a3e46',
  skid: '#202227',
  // the sky: the sun's disc and glow, its light low in the sky, the light of the night side, the sky round the car by day
  // (horizon, overhead) and by night, the moon's face and its seas, and what lights up after dark
  sunDisc: '#ffd23f', sunEdge: '#ffa62b', sunGlow: '255,186,64', dusk: '#ffae78', nightLight: '#5a6fb0',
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
  base: '#ffffff', builder: '#ffffff', halo: '255,255,255',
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
const PAINTS = [
  { id: 'vermilion', name: 'Vermilion', hex: '#ff4a1c' },
  { id: 'cobalt', name: 'Cobalt', hex: '#2348ff' },
  { id: 'mint', name: 'Mint', hex: '#00a86b' },
  { id: 'graphite', name: 'Graphite', hex: '#3a3e46' }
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
const formatLeft = (t) => {             // the run's clock: minutes, seconds and tenths
  const m = Math.floor(t / 60);
  return m + ':' + (t - m * 60).toFixed(1).padStart(4, '0');
};

