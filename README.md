# Grand Earth

A minimalist racing game on a tiny planet that an AI builds as you drive. White 9:16 screen, the planet in the middle,
drifting you steer yourself. Web preview of a game planned for Google Play.

## Play

Open `index.html` in a browser. It is one self-contained page with everything inside it (three.js r128 and the two
fonts too, see `src/vendor/LICENSES.md`), so it works with no connection.

- **First screen:** just the planet, its name, the pencil and the sound button. Drag to spin the planet, scroll or
  pinch to zoom. Zoom all the way in to ride behind your car.
  Your car and an AI rival drift round the road together while you watch, both driven by the trained AI driver, in
  tandem like a drift event: neither keeps to a lane of its own; yours leads and the AI's chases close behind on the
  same line, drifting through the same bends without touching (the lead eases off if the chase falls back). The planet turns to
  keep them in its middle (spin it yourself and it waits a few seconds before it follows them again).
  Watch for a while and the country slowly changes: the sea floods in and draws back, then forest turns to Japan and
  back again. A soft, ragged line sweeps across the planet over about half a minute, and as it passes, each house, tree and field shrinks away in a puff of
  leaves or petals while its Japanese (or forest) counterpart grows up in its place, and the land takes the new colours.
  The ocean comes as a tsunami: a wave with a white crest and spray rolls across the planet, and the land, houses, trees and
  streets sink under the water behind it, all but the road's own strip of land. For about a minute the road runs through open
  sea on that strip, a few metres of grass and sand each side with bushes and trees, past boats and dolphins; then the sea draws back the other way and the land, woods and villages rise up out of it.
- **Night:** turn the planet to its night side and the whole screen goes with it: the white paper behind the planet
  warms at dusk, then turns night blue with stars, and the text turns light. At night the roads have lamps along both
  edges, windows glow, fireflies swarm along the edges of the woods, and in Japanese country paper lanterns float up into
  the sky and drift on the water.
- **Race:** tapping the planet no longer starts a race (a new way in is coming; with `#debug` in the address a tap or Enter
  still starts one, for tests). In a race the camera keeps your car in the middle of the picture, clear of your thumbs. Hold the left
  or right half of the screen to steer (or the arrow keys, A and D). Turn at speed
  and the tail steps out into a drift: keep steering into the bend to hold the slide and tighten the line. Let go and
  the car gathers itself up out of the slide; flick to the other side and it swings over into a drift that way.
  Each drift you end or swing out of gives a boost. Hold both halves (or the down arrow, S) to brake; Space is the
  handbrake. Reach each checkpoint before the clock runs out. P or Escape pauses (and the phone's Back button, in the
  installed app; leaving the app pauses too, and the sound sleeps until you are back).
- **The first time:** the planet has land and no road yet. Draw your race track on it: a faded example loop shows
  how, and a race waits (it says so) until there is a track.
- **Draw your road:** tap the pencil, just left of the sound button, and draw a closed loop with your finger across
  the top half of the screen. In about a second you see the AI tidy your line into a race track: the wobbles
  straightened, each corner rounded for a drift, and an O you drew in it widened until a car can drift round it (with
  a bridge where the road crosses itself); the AI keeps the O loops you draw rather than smoothing them away. The AI reads a drawing a few ways and shows them as small shapes right
  under your drawing: **Drift track** (straights and rounded corners), **Just as drawn** (close to your line, small
  curls kept) and **Fast and flowing** (big smooth sweeps); ones that come out alike are shown once. Point at a shape
  (or move to it with Tab) to see it big; tap the one you meant and the AI builds it, or just draw again (a tap
  elsewhere changes nothing). However
  small you draw it, the track is laid round the whole planet, and the AI builds the road and a world
  that fits it all the way round: land along the road and in the loop it closes, sea further out with islands, and the
  villages and woods on that land. Draw anything you like: spirals, flowers, stars, knots, letters, zigzags, a loop
  through a loop, even a plain line. Every drawing makes a road, and the AI keeps as much of your idea as a car can
  drive: loops get bridges, roads that run close are eased apart, a tail drawn past where the loop closed is dropped, a
  line left open becomes a road round your stroke (up one side and back down the other), and a drawing that crosses
  itself a lot (a star, petals through one middle) is read by its silhouette, its thin parts made just wide enough to
  turn round. Of its readings, only the ones that look like your drawing are shown.
  Your road (and the way you picked) is kept until you make a new planet; tap the pencil again (or Escape) to stop
  drawing.
- **New planet:** choose: draw the track yourself on a new planet's bare land, or let the AI make the whole planet,
  with its own road.
- **Settings beside the planet:** swipe left on the sky around the planet or on its name (or two fingers sideways on
  a trackpad). The view pans to the right as if the screen went on: the earth stays in view on the left and goes on
  behind the settings, which sit on a frosted glass window on the same sky (dark glass by night), so the planet shows
  through, blurred, and the words stay easy to read. The car name tags fade out as you pan. The settings: sound
  (the same switch as the one in the corner), graphics (Auto, which makes the picture lighter when the phone slows
  down, or held at High, Medium, Low or Lowest) and your car's paint; each is kept for next time. Tap the planet,
  swipe back, or press Escape to return. A drag on the planet itself still spins it.
- **Move or hide the settings window:** hold the bar under it (or its title) and drag it; let go and it eases to the
  nearest of six places (left or right; top, middle or bottom). With a keyboard, the arrow keys on that bar move it a
  place at a time. The minus button beside that bar hides it into a small Settings button where it stood, so you see the whole
  earth; tap that to have the settings back (you can drag it too). Where it stands and whether it is hidden are kept
  for next time.
- **The planet's name** sits on a glass card at the foot of the screen, the planet going on under it, blurred; the
  "Drag to spin the planet" line is a small glass pill just above it.
- **Ideas (the sparkle button):** type anything into the box at the foot of the screen and press Enter; it is read as
  the nearest thing the planet can do and starts it, and the box says what it understood, e.g. "big wind" gives
  "Huge tornado (from “big wind”)". Or tap one of the chips. Words like huge or small change how strong it is, typos
  and Russian words are understood, "stop" (or "calm") ends them all, and an idea it has nothing for (for now, things
  like "large road" or "change lane") gets "Not on the planet yet" and the list of what there is. Works on the first
  screen and in a race; the box closes by itself a moment after an idea is taken, and in a race the keys go straight
  back to the car (the space bar is the handbrake again). The five so far, all in 3D, their pictures (meteorite rock,
  crater, the funnel's dust, flame, char, rubber and tread) made with Gemini:
  - **Meteor shower:** big rocks of all shapes come in burning from space over all the face you can see, trailing fire
    and smoke; each lands in a fireball with rock thrown out, breaks what stood there, knocks nearby cars away, and
    leaves a hole in the ground: a scorched crater whose cracks glow, then cool.
  - **Tornado:** a tall funnel of spinning dust under a storm cloud, snaking over the land (on the first screen it
    roams near the planet's edge, where you see it from the side); it tears up trees, rocks and buildings and whirls
    the bits up the funnel, scars the ground, and pulls in and spins a car it catches.
  - **Volcano:** a mountain pushes up beside the road with a glowing crater and lava running down its sides, smokes,
    throws lava bombs that land in glowing splashes and knock cars, then sinks away again.
  - **Burning earth:** fire catches in a few small places near you, spreads ever faster and jumps to new places round
    the planet, till about half a minute in the whole of it burns: flames, smoke and sparks, the ground black and
    glowing behind the front, trees and buildings charred. Then it dies down and the land comes back.
  - **Giant tire:** a huge tire (just a tire) drops out of the sky, bounces, and rolls twice round the whole planet,
    breaking everything it rolls over and throwing dirt and dust behind it, leaving its tread pressed into the land;
    then it bounces off into space. In a race it comes down beside the road ahead of you and rolls across in front.
  In a race, the tornado thins out when it comes between the view and your car. The holes, char and tread marks stay
  until they fade or you make a new planet.
- **After a race:** run again, back to the planet, a new planet, or your records.

## Install it as an app

`app/` is the same game as an installable web app: `app/index.html` (made by `build.sh`), a manifest (full screen,
portrait, white), icons, and an offline worker that keeps the last copy so the game opens with no connection. Put the
`app/` folder on any https web host and open it on an Android phone: Chrome offers **Install app**, and it opens
full screen from its own icon. The same folder is what a Google Play wrapper (a Trusted Web Activity, made with
Google's Bubblewrap tool) would point at. The icons are drawn by `tools/icons.js` (`node tools/icons.js app/icons`, needs Playwright).

## What is in it

- An endless road: while you race, the AI remakes the far side of the planet out of sight, so the road never repeats.
- Big corners: long C-shaped hairpins that turn the road right back, and O-shaped loops that go all the way round,
  made for long drifts. Where the road crosses itself, it goes over on a bridge.
- Three kinds of country that take turns about once a minute of driving: forest; Japanese cherry-blossom country with
  mountain-pass roads, rocky canyons to drift through, machiya villages, shrines and torii gates, pagodas, rice paddies, bamboo, koi ponds, a castle,
  a volcano and falling petals; and open ocean, where the road runs through the sea on a narrow strip of land of its own,
  grass, sand and trees each side, with nothing built out there.
- A big little planet: the world is twice the size of the cars, roads and houses on it, so a lap is twice as long, with
  twice the bends, and the land holds four times as much.
- Real car physics, nothing scripted: your car is a body with real momentum on four tyres. The engine drives the rear
  wheels and pulls less as it nears top speed; the weight shifts forward as you brake and back as you speed up; each
  tyre grips up to a limit and then slides, sharing its grip between turning and braking. Turn hard at speed and the
  lighter, looser rear lets go into a drift; the driver's hands catch it with countersteer, as a real driver's do, and
  the throttle foot eases off when the slide gets big. The handbrake locks the rear wheels. How far the car slides, the
  speed it keeps and how soon it straightens all come out of the tyres. A gentle touch makes a gentle turn, held full
  steering a long drift of about 40 degrees.
- Two cars after 1990s drift favourites, with no makers' names or badges: yours a low rotary coupe (a low nose, front
  wings over the wheels, a bubble of glass, a hoop wing, four round tail lamps in a dark panel, and headlamps that pop
  up out of the bonnet after dark and fold away by day), and the AI's a long German saloon (four round headlamps, a
  long glasshouse, a chrome line along each side, slim tail lamps). Only the look differs: both drive with the same
  physics.
- Car-shaped collisions: a corner that clips a wall or another car turns your car, and knocks theirs aside.
- Trained AI drivers: every AI car is a small neural network at the wheel of a car exactly like yours (same tyres,
  same walls, same bumps). It sees its speed and slide, where it is on the road, the bends and the road ahead, the
  walls, and the nearest car. It learned to drive the new physics first by copying an autopilot (handbrake included),
  then by evolution on 26 planets for 90 minutes. Against that autopilot it is 13% faster, never needs putting back
  on the road, bumps other cars a tenth as often, steers five times more smoothly and drifts a little over half the
  time; it brushes the walls somewhat more often. See `train/`.
- AI rivals, bridges and tunnels, villages with people, animals, boats, a sun and moon with day and night
  that change as you drive round the planet.
- Auto quality: on a phone that cannot keep up, the picture gets lighter step by step (a little less sharp, then
  smaller shadows, then none) until it runs smoothly; a step that does not help is taken back. The phone remembers
  the step for next time.
- A tidy world: the hill over a tunnel is a grassy hill coloured like the land round it, a canyon's rims are rock with
  no snow on them, rocks and trees sit down into a slope instead of hanging over it, and chimney smoke stays small.
- Wildlife and traffic in the air: crocodiles basking on sandy beaches (they run if a car comes close), pods of
  dolphins out at sea that swim with their fins showing and take turns leaping clear with a splash, and three planes:
  two little propeller planes and an airliner with a vapour trail above the clouds. They are drawn last, so a planet
  you already know keeps everything else exactly as it was.

## Source

The page is built from the parts in `src/`, joined in order by `build.sh` (needs Node to check the script). three.js
and the fonts come from `src/vendor/` and go inside the page:

```sh
./build.sh
```

Test switches go after `#` in the address, for example `index.html#debug&bot&speed=4`:
`bot` (an autopilot drives; `bot=drift` drifts), `speed=N` (the race runs N times faster), `area=N` (the country
changes every N seconds), `morph=N` (the first screen's country changes after N seconds; 0 never), `quality=N` (a
fixed picture quality, 0 the best, 3 the lightest; no auto quality),
`debug` (exposes `window.pebble` for scripted checks).

Training the AI drivers: the scripts and their results are in `train/` (`train/README.md`).

The disasters' pictures are in `src/56-hztex.js` (small WebP images inside the page). They were made with Gemini's image
model by `tools/hztex/gen.py` (its key is read from a header file kept out of the repo, and it stops itself before a
set spending cap) and cut, keyed and tiled for the game by `tools/hztex/pack2.py`.
