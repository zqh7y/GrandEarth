# Training the AI drivers

Every AI car in the game is a small neural network (25 inputs, layers of 20 and 12, 3 outputs: steer, brake,
handbrake) at the wheel of a car exactly like yours. These scripts train it in Node, on the page's own car and AI code
(cut out of `../src`) and the page's own planets (cut out of `../index.html`). Run `../build.sh` first.

1. `node bc.js`: imitation. The network copies a drifting autopilot, then drives itself while the autopilot
   corrects it (DAgger). Writes `bc.json`.
2. `node es.js bc.json 100 es`: evolution strategies for 100 minutes on 26 planets (forest and Japanese country), on
   all CPU cores. Many small changes of the weights are tried on the same episodes; the weights move toward the ones
   that drove further, with fewer put-backs, wall knocks and bumps into other cars, smoother steering, and more
   drifting. Every 20 generations the weights are tested on 8 planets it never trains on; the best tested are kept in
   `es_best.json` and the latest in `es_cur.json`. Settings: `POP`, `EPS`, `SECS`, `SIGMA`, `LR`, `WORKERS` in the
   environment.
3. Checks: `node final.js teacher bc.json es_best.json` compares the drivers on 48 one-minute runs on the test planets
   (a third of them with other cars on the road), and `node grid.js es_best.json` races four cars from a standing start, as the page does.
4. `node embed.js es_cur.json`: writes the weights into `AI_NET` in `../src/30-base.js`; then `../build.sh`.

The page drives with `es_cur.json`, the weights at the end of a 100-minute run (2,481 generations, 96 tries each),
which did best in both checks. `bc.json` is the imitation it started from. On the test planets, against the autopilot
it learned from:

| | Autopilot | Trained AI |
|---|---|---|
| Road covered per minute | 13.97 | 15.46 (11% faster) |
| Put back on the road, per minute | 0.063 | 0 |
| Knocks on walls, per minute | 2.50 | 2.04 |
| Bumps into other cars, per minute | 13.69 | 5.13 |
| Steering changes per second | 12.79 | 2.58 |
| Time spent drifting | 86% | 91% |

In the four-car race from a standing start (`grid.js`): 5.68 bumps a minute against the autopilot's 7.27, 2.05 wall
knocks per car-minute against 2.55, and no put-backs (the autopilot: 0.15 per car-minute).
