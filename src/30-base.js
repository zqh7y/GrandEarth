
const TAU = Math.PI * 2;
const R = 2;          // planet radius, scene units. Lengths over the planet's face are in planet radii (worked out on a
                      // ball of radius 1); heights over it, and the models, are in scene units
const HW = 0.035;     // half the track width
const M = 1440;       // track samples round the lap
const SECTORS = 4;    // the quarters the AI can remake, one at a time, while a race is on
const PIECES = 16;    // the stretches what stands on the road is worked out in: a boost pad and two corner signs at most in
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
  power: 0.22,        // the engine's pull from standstill; it fades toward top speed
  // the speed the road is timed at (its clock, the rivals' laps): a careful driver's pull in the bends, power and brakes
  aiGrip: 0.36, aiPower: 0.15, aiBrake: 0.25,
  // a drift held this long (s) gives a boost when it ends, and held for `big` a bigger one: extra top speed (a share of
  // it), for how long
  charge: 0.45, big: 1.0, boost: { small: [0.12, 0.7], big: [0.22, 1.0] },
  pad: { lift: 0.2, time: 0.9 },   // a boost pad: extra top speed (a share of it), for how long
  rough: 0.5,         // off the road the top speed drops to this share
  // Every car, yours and the AI drivers': a body on its tyres that goes where their grip pushes it. Its axles' distance
  // from its middle and how hard it is to turn (its radius of gyration, squared); half its length and width, wheels and
  // all, for what it hits.
  car: { a: 0.016, b: 0.017, gyr: 0.0003, half: [0.0275, 0.012],
    // the road is slick, like oil: the most sideways pull its tyres give; their grip curve, soft (a wide slip angle before
    // the peak) and falling well away past it, so a slide, once begun, wants to go on
    grip: 0.42, tyre: { stiff: 5, shape: 1.45 },
    // the steering: how fast it goes over (a second) standing, and from `ramp[3]` speed on, so a tap at speed only nudges
    // the car; how fast it comes back to the middle; the front wheels' most angle (radians) and how fast they turn (radians
    // a second); the tightest a slow car turns (1 / radius); and at speed, how much of the tyres' grip full steering asks
    // for: a little more than they have, so a bend taken too fast runs wide
    ramp: [5, 2.6, 8, 0.225], lock: 0.62, rate: 9, klow: 17, over: 1.12,
    // how fast the wheels close on the turn the steering asks (a second; gripping, then in a drift), and below what speed
    // the tyres' angles are reckoned as at that speed
    yaw: [14, 12], floor: 0.04,
    // load to the front for each unit of braking; how much of the rear's grip the engine's pull uses up; the throttle a
    // driver leaves on when the front tyres cannot hold the turn; the drag with the throttle shut
    transfer: 0.36, circle: 0.7, lift: 0.35, roll: 0.06,
    // the brakes' pull, as a share of the grip, and how much of it the front wheels take
    brake: 0.6, front: 0.65,
    // the rear tyres' share of their grip: in a drift, for a moment as it breaks loose, as it straightens up, under the
    // handbrake; how fast they let go and how fast they bite again (a second); and the handbrake's pull, a share of their grip
    rear: { slide: 0.6, kick: 0.42, kickTime: 0.14, exit: 0.9, hand: 0.3, drop: 30, back: 2.5, pull: 0.75 },
    // a drift: it starts once the car is this fast, the steering has been past `firm` this long (s) and the tyres pull
    // this share of their grip, or when the tail has gone this far by itself (radians) and the last drift ended `calm`
    // seconds ago; it ends below `least` speed, or, once it has lasted `stay` seconds, when the steering no longer holds
    // it and the angle is under `out`. Steered into, it holds an angle from the first to the second of `angle` (radians)
    // as the steering goes from none to full, closing on it at `k` a second but turning at most `swing` faster than the
    // travel, with the throttle at `throttle`; never more than `most` sideways. Let go, and the slide runs on for
    // `linger` seconds at `idle` of the least angle, to the next bend; steer the other way past `flick` and the tail
    // swings over into a drift that way (a link). All the while a steadying hand of up to `glide` of the grip puts the
    // line where the steering asks: steered into, as tight as `tight` of the grip would turn it (tighter than gripping);
    // let go, straight on. A slide has `push` times the engine's pull, so drifting is the quick way round
    drift: { speed: 0.09, firm: 0.5, hard: 0.05, pull: 0.3, loose: 0.2, calm: 0.08, least: 0.05, stay: 0.25, out: 0.12, angle: [0.38, 0.7], catch: 0.15, tight: 1.5, k: 3.5, swing: 2.4, throttle: 0.85, most: 1.15,
      linger: 1.2, idle: 0.8, flick: 0.5, glide: 0.8, push: 1.35 },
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
  3.2224,.5167,.5349,-.0786,-1.647,-.3938,.2573,.1648,.3356,.4244,-.1439,-.305,-.3482,.2821,-.0382,.1822,-.0693,.4417,
  .1471,.1058,.2176,.1053,-.474,-.0887,-.267,.4382,.3558,-4.2204,.2733,.3476,.212,.3951,.6402,-.1684,.1151,-.9084,
  .0662,.5126,-1.3145,.2195,-1.9438,.305,.0448,-.4227,.0823,-.0659,.2701,-.2359,.4218,-.2833,1.9473,.5862,-1.1158,
  .0536,1.7731,-.6369,-.2653,-.1956,-.44,-.0036,.1089,-.1653,.034,-.8304,-.4492,-1.1245,-.0935,-.2147,-.1565,.0068,
  -.0433,.2711,-2.2524,4.5798,-1.8151,.0398,-.2409,-2.9622,.1164,1.7406,-.2094,-.2017,-.002,.0087,.113,.1697,-.1549,
  1.1179,-1.4019,.2184,-.9041,-.1131,-.0573,-.5538,.0011,.3321,-.0449,-.0341,.046,-.2681,.415,-.2912,-2.8088,-.3434,
  3.4283,-.7278,.2998,.1906,-1.9518,-.0498,-.008,.0751,.0921,-1.4889,.8083,-1.9024,-.0405,-.341,-.4181,.2443,.0151,
  -.3188,.1833,-.6354,.6992,-.4327,.101,-1.8783,.3408,-8.3411,.364,-.3296,-.1564,-5.8494,-.4785,-.2359,-.2479,.0455,
  .3378,-.0249,-.2533,.3803,.349,.3443,-.1039,.0318,.5116,-.3403,.29,-.4128,-1.8514,.3773,-.779,.041,-.4652,-.2007,
  -.2493,.0864,.2886,-.1526,.5536,.1933,-.7419,-.4868,-.5488,-.9085,.4678,-.303,-.1364,-.0094,.1914,-.0605,-.1057,
  .0689,.0311,-.4338,.3153,-.1631,.2487,-.6985,1.3832,1.9291,-.282,.1618,-.4071,1.2614,1.6101,-2.8528,.2014,-.4384,
  -.511,.6845,-.1098,.6708,-.1477,.1504,.0661,.0836,-.2042,-.0141,1.1267,-.0048,.353,.1257,-.0607,-.4619,-.5193,.1552,
  .0266,.0594,.0146,-.5122,-1.526,.7419,1.4198,-1.017,.8953,-.2028,-.0648,-.2969,.2492,-.3815,-.0421,-.429,.1221,
  -.6352,.3483,-2.368,.2154,2.6383,.014,.1308,.5209,-.3881,.0514,.5406,.2686,-.5375,-1.0602,.3125,-1.6267,-.1565,.2247,
  -.2926,-.0776,-.0876,.3947,.9794,5.3526,.4401,-.6503,-.3897,1.5804,-.211,-.2224,.2952,.0916,.2461,.7223,.0186,.7711,
  .5619,-.0522,.5387,.5802,.2003,-.3481,.2298,.5081,.0288,-.0471,.2851,.3778,.8393,.0213,.1266,-.734,-.6564,-.3639,
  .0881,-.8709,-.6844,-1.0354,.7016,.5338,-.7277,.0184,.0503,.2614,-.4952,-.2993,.007,.0091,-.7083,.0992,-.5205,-.0274,
  -1.3439,-1.5687,-.6045,1.6387,.22,-2.6454,.3645,3.0497,.3558,-.2716,.3066,.4668,-.014,.452,-.2657,.0104,-1.015,.6864,
  -1.0015,.0398,.1177,.2591,-.1492,.2325,.0303,-1.0955,.7235,-.8128,.6816,.1589,.3032,.1603,1.6685,-.3858,-.4264,-.146,
  .0368,-.7118,.1198,.3398,.7149,.0987,-.1836,.0944,-.3456,-.1424,.6414,.0322,.0665,.2191,.439,.273,-.1212,-1.7724,
  .4845,-.0207,.3245,-.1429,-.2448,-.2065,.0463,.2408,-.0729,-.449,-.1765,.2596,-.3994,.5623,.1056,-.0584,.1544,.843,
  -.1483,.2344,.1239,-.1542,-.2196,.1081,.2945,-.1354,-4.4422,-.2198,4.034,-.15,-.5231,.4437,-.0292,.0157,-.1489,
  -.6904,-1.0255,-1.829,.3092,-1.776,.0873,-.2482,-.9232,.3015,-.0651,-.6963,-.3499,-.5029,.282,3.4896,.6067,.3455,
  .2422,.1585,-.1151,-.8425,.4298,-.4945,.1304,-.1336,-.394,-.0398,-.7722,.2053,-.304,.0468,.0861,.1355,-.0167,.072,
  -.107,.2029,.2651,-.5288,.7507,-.1438,-1.6866,-.6606,2.1972,-.6303,-.054,-.7129,.6295,.316,-.5407,.0161,-.4976,
  -.6994,.1345,-1.1159,-.1876,-.0197,-.3966,-.0318,-.2272,.2016,.6602,1.2892,.798,1.3978,.2159,2.5996,-.0679,-2.3778,
  .186,-.3837,-.3677,-1.115,.2335,.0573,.9923,-.2071,.6682,-.5403,.6214,-.1702,.0018,-.3448,.0453,-.0459,.133,.0017,
  -.179,-.0962,.3877,.4968,3.1979,.3153,-1.441,-.5346,.0028,-2.6531,.9724,.159,.8803,-.0009,.0149,.9277,-.5246,1.3045,
  .0871,-.1915,1.0782,.1595,.1981,.5411,.8532,-2.3238,-.6884,-1.9261,-.7383,-.3302,-.9976,.2066,.1326,2.9776,.1309,
  -2.2876,-.115,.2033,-.7485,-.2032,-1.1274,2.7934,.2894,-2.5675,-1.1386,-.7912,-.8186,-.9169,-.1594,-.0851,-.7384,
  .3605,-.0403,2.0014,-1.4674,-1.573,-.2987,-1.0066,.3303,-.3568,-1.1734,1.1337,.2169,-1.2099,.0969,.1048,-.1186,
  -.3214,.4567,.2913,.1985,-.2343,-.6976,1.4464,.8294,-.6204,.4943,-.2148,-.4979,-.1126,-.3113,2.1474,-.4009,-1.1168,
  .367,-.0339,-.4216,-.7242,-.0477,.2746,-.739,-.2255,.3842,1.3275,.7118,-1.2652,.0952,-.1299,-.6715,.6583,.1681,2.424,
  .0622,-1.8138,-.7599,-.5625,.2032,.2057,.066,1.3548,-.8011,-.4525,-1.5284,-1.576,.235,.0715,.1779,1.7043,.7706,
  -.2449,-.9158,-.0878,-.8374,-.032,.0872,.6519,-.0875,.3753,-1.3537,.1702,-.2224,-1.6473,.2428,.0382,-.4435,-.4156,
  -1.6996,-.1193,-.039,-.2454,-.0236,1.5056,-.8743,-1.3746,-.2291,.464,-.4583,.5633,-.0561,-1.798,-.6407,-1.6549,.7356,
  -1.4501,.3594,.4355,.6589,-.359,.2019,-1.5908,-.0906,-.4836,-3.1971,-.1576,.8507,1.0684,-1.1417,-2.3174,1.9599,1.766,
  1.3237,2.43,.9511,1.6373,-.0912,.2649,2.2079,.6079,-.5709,2.5935,.1834,-.7278,2.0091,1.443,1.3002,-2.6561,.0839,
  .3741,-.2469,-1.2574,-.776,.9385,-.2125,.7142,-.3607,-.5368,.0231,.2609,.7376,-.4376,1.3248,-.0413,.2535,-.2821,
  -.6216,.5741,.6072,.3723,-.1022,.4725,-1.4255,-1.1534,-2.1021,-.8835,-.0172,-.0585,1.887,-.5304,-.1812,.4698,-.4794,
  .6372,-1.3233,-1.0879,-1.1547,.9021,-1.0273,.3456,1.1673,-.1983,.6676,-.1161,.6018,.3772,.2511,.1524,.1891,.1981,
  .1006,-.4319,-.7648,-.0232,-.7991,-.1891,.3707,1.0566,.8747,3.2791,-2.1361,-1.742,-1.296,-2.7698,-1.0423,-1.4327,
  -.2371,.2056,-3.2257,-.384,-.1951,-3.0059,.004,.5754,-1.6809,-1.6034,-.7304,2.2657,.337,.4187,.3481,-.2302,-.3424,
  .6969,-.3344,-.3109,-.212,-.3893,.924,-1.0456,-.5106,.3214,-.8061,-.0148,-.3321,-.1024,-.1608,-.9654,-.4916,.4998,
  -.7966,-.1864,.055,.4795,-.401,-.1974,-.3263,.8492,.3115,-.0987,.1244,-.3185,-.331,.4082,.2593,.2501,.0938,.5465,
  .297,.1445,-.8274,.7841,-.2813,-4.1894,-2.1856,-4.5943,.3177,.0587,-.0295,-.4148,-.4397,.3935,-.0127,-.5574,1.2188,
  -1.1399,-.9249,-1.1186,.8535,-.5067,.3112,.2788,-1.8165,-.9917,-.4761,-.5144,-1.6356,.2654,2.087,-3.4714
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
  smoke: { house: { every: 3.2, size: 0.026 }, factory: { every: 0.45, size: 0.034 }, camp: { every: 0.7, size: 0.014 }, volcano: { every: 1.1, size: 0.05 } },
  // now and then a wave rolls out over the sea from a point far out: how often (the first after `first` s, then every
  // `every` s give or take `jitter` of it), how fast and wide and high, how soon it is up, and over what distance it dies away
  surge: { every: 14, first: 6, jitter: 0.3, speed: 0.055, width: 0.015, height: 0.006, rise: 0.03, fade: [0.3, 0.7] }
};
const SEA = -0.016;    // the sea's surface, measured from the planet's radius (scene units)
const FOAM = 0.018;    // how deep the seabed is where the shore foam ends
const DEFAULT_SEED = 2607;
const PLACES = ['1st', '2nd', '3rd', '4th'];
const DEV = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));   // switches for tests, after # in the address: bot (an autopilot drives for you; bot=drift, one that drifts), speed=4 (the race runs faster), area=N (the country turns over every N s), debug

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

