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

The car's physics were rewritten (real tyres, weight transfer, a rear-wheel-drive engine, a locking handbrake), so the
drivers were trained again from the start: `bc.js` now copies the autopilot's handbrake as well as its steering and
brake, and `es.js` evolves from there. The page drives with an early checkpoint of that run, which already beats the
autopilot it copied: about 12% more road a minute, fewer wall knocks, and no put-backs. The final weights and a full
comparison follow when the run ends.

Tools for the physics work: `diag.js` counts why the autopilot gets put back on the road (settings to try go in `AUTO`
and `CARX` as JSON), and `trace.js` prints what the autopilot does in the seconds before it leaves the road.
