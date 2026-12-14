# Training the AI drivers

Every AI car in the game is a small neural network (25 inputs, layers of 20 and 12, 3 outputs: steer, brake,
handbrake) at the wheel of a car exactly like yours. These scripts train it in Node, on the page's own car and AI code
(cut out of `../src`) and the page's own planets (cut out of `../index.html`). Run `../build.sh` first.

1. `node bc.js`: imitation. The network copies a drifting autopilot, then drives itself while the autopilot
   corrects it (DAgger). Writes `bc.json`.
2. `node es.js bc.json 90 es`: evolution strategies for 90 minutes on 26 planets (forest and Japanese country), on
   all CPU cores. Many small changes of the weights are tried on the same episodes; the weights move toward the ones
   that drove further, with fewer put-backs, wall knocks and bumps into other cars, smoother steering, and more
   drifting. Every 20 generations the weights are tested on 8 planets it never trains on; the best tested are kept in
   `es_best.json` and the latest in `es_cur.json`. Settings: `POP`, `EPS`, `SECS`, `SIGMA`, `LR`, `WORKERS` in the
   environment.
3. Checks: `node final.js teacher bc.json es_cur.json es_best.json` compares the drivers on 48 one-minute runs on the test planets
   (a third of them with other cars on the road), and `node grid.js es_cur.json` races four cars from a standing start, as the page does.
4. `node embed.js es_cur.json`: writes the weights into `AI_NET` in `../src/30-base.js`; then `../build.sh`.

The car's physics were rewritten (real tyres, weight transfer, a rear-wheel-drive engine, a locking handbrake), so the
drivers were trained again from the start: `bc.js` now copies the autopilot's handbrake as well as its steering and
brake, and `es.js` evolved from there for 90 minutes (4,643 generations, 64 tries each). The page drives with
`es_cur.json`, the weights at the end of the run; `es_best.json` (the best tested) did as well but knocked the walls
more. On the test planets, against the autopilot it learned from (`final.js`, 48 one-minute runs):

| | Autopilot | Trained AI |
|---|---|---|
| Road covered per minute | 11.65 | 13.18 (13% faster) |
| Put back on the road, per minute | 0.042 | 0 |
| Knocks on walls, per minute | 1.23 | 1.63 |
| Bumps into other cars, per minute | 8.35 | 0.69 |
| Steering changes per second | 7.87 | 1.50 |
| Time spent drifting | 52% | 57% |

In the four-car race from a standing start (`grid.js`): 13.92 road a car-minute against the autopilot's 11.57, 1.17
bumps a minute against 2.76, no put-backs (the autopilot: 0.042 per car-minute), but 1.88 wall knocks per car-minute
against 0.92: it drives faster and closer to the walls, and brushes them more often.

Tools for the physics work: `diag.js` counts why the autopilot gets put back on the road (settings to try go in `AUTO`
and `CARX` as JSON), and `trace.js` prints what the autopilot does in the seconds before it leaves the road.
