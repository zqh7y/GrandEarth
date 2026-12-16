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
- **Money:** every lap your car drives on the first screen pays, by the length of the road (most of a kilometre, so
  about $75 a lap at the start). Your money and what a lap pays are on the planet's card, under its name; the thin
  line over them, in your car's colour, is your car's lap, filling as it goes round. Money is earned only while the
  cars are driving on the first screen (with motion reduced they stand still, and laps are counted by the clock at the
  pace they would be driven). It is kept for next time, and shared by every open tab of the game. While the game is
  being tested every player is given $100,000 once (`SHOP.start` in `src/30-base.js`; set it to 0 for the real game).
- **The shop:** tap Shop on the planet's card (a dot on it means there is something you can pay for), or swipe to
  the window beside the planet. It sells upgrades for the dice only, every level dearer than the last: **Faster
  rolls** (8 levels, each makes rolls come 12% sooner: from every 3 seconds down to about 1.1), **More rolls** (4
  levels, one more roll at once each: up to 5 at once, the rarest of them counts) and **Luck** (8 levels, +0.5 luck on
  every roll each: up to 5 times the luck). A price you cannot pay yet is plain grey; tapped, the upgrade's line says
  how much is missing. The pictures of the upgrades (a stopwatch with a die, a stack of dice, a four-leaf clover) were
  made with Gemini.
- **The dice:** the roller, under the top bar, over the planet with nothing behind it, rolls by itself every 3 seconds
  while the cars drive. Each roll gives your car something, each with its picture and its odds, shown as "1 in 2,000":
  one of 20 **cars**, from sports cars to supercars, hypercars and single-seaters (roadster, sports coupe, drift car,
  grand tourer, track car, spider, supercar, V12 supercar, GT racer, track supercar, electric supercar, endurance
  racer, hypercar, hybrid hypercar, speed hypercar, junior formula, classic F1, retro F1, concept racer and, the
  rarest of all at 1 in 1,000,000, the F1 car; a lap pays 1.1 to 25 times as much), one of 6 **engines** or 5
  **tyres** (laps 1% to 22% quicker) or one of 5 **nitros** (every 15 to 40 seconds a burst of 25% to 80% more pace,
  with flames out of the back). The rarer, the better: Common, Uncommon, Rare, Epic, Legendary, Mythic. As it rolls,
  the pictures of everything there is run through, slower and slower, for 1.3 seconds (less once rolls come faster;
  with reduced motion: the die stands there), each with its odds where the name will be ("1 in 1,500"), with grey rays
  spinning behind them; then it lands on the picture of what
  it rolled, with its name, tier and odds, and a ring of light bursts out of it. From Rare up, rays in its tier's colour
  turn slowly behind it and stars twinkle round it; from Epic up, glitter too, and its picture has an aura; Mythic in
  every colour (the lights were drawn with Gemini; with reduced motion they stand still). With More rolls, the others of
  the same roll show small beside it. When the roll goes on your car, its picture and "… on your car" show over the car
  for a moment. Each car is its own 3D model on the planet: your car becomes the car you rolled, in its colour and its
  tier's finish (glossier and more metallic the rarer, a glow from Legendary up); a paint picked in Settings after that
  wins until the dice give a better car. From 1 in 1,000 it is shown big over everything, with no box: the screen
  flashes in its tier's colour, its picture slams down into its turning rays and floats there, a shockwave goes out (two
  for Mythic), and its tier, name and odds rise in under it; the cars' name tags step aside meanwhile. Your car
  keeps the rarest it has rolled for each slot, on its own. Every 10th roll is lucky (twice the luck). Lucky rolls are
  bought with money in the Dice window: 10 rolls at 3 times the luck ($600), 10 at 10 times ($5,000), 5 at 50 times
  ($40,000); the luckiest go first. A roll looks at the odds from the rarest down and takes the first that comes up
  (with luck L, a "1 in N" comes up L times in N; the shop's Luck and a lucky roll multiply). With the best of the dice
  the cars run at most 3.2 times the stock pace (4.5 in a nitro). Tap the roller for the Dice window: the last roll big, your luck and your
  rarest, Auto roll (off: tap the die in the window to roll), what is on your car, the lucky rolls, and every roll
  there is with its picture (found, or still a shadow and ?????). All of it is kept. The pictures of the dice and of
  every car and part were made with Gemini.
- **The shop, the dice and the settings beside the planet:** swipe left on the sky around the planet or on its name
  (or two fingers sideways on a trackpad). The view pans to the right as if the screen went on: the earth stays in view
  on the left and goes on behind the windows, frosted glass panes on the same sky (dark glass by night), so the planet
  shows through, blurred, and the words stay easy to read. The car name tags fade out as you pan. The shop, the dice
  and the settings are each a window of their own, and all can be open at once; at first the dice and the settings are
  small buttons under the shop: tap one to open it. The settings: sound (the same switch as the one in the corner),
  graphics (Auto, which makes the picture lighter when the phone slows down, or held at High, Medium, Low or Lowest)
  and your car's paint;
  each is kept for next time. Tap the planet, swipe back, or press Escape to return. A drag on the planet itself
  still spins it.
- **Move or hide a window:** hold the bar under it (or its title) and drag it; let go and it eases to the nearest of
  six places (left or right; top, middle or bottom); dropped where another window stands, the two change places.
  Windows on one side share it, one over the other in the order they stand; the open ones share the height the small
  buttons leave, and scroll. With a keyboard, the arrow keys on that bar move it a place at a time (up or down on a
  shared side: past the next one). The minus button beside that bar hides it into a small button, named Shop, Dice
  or Settings, where it stood, so you see more of the earth; tap that to have the window back (you can
  drag it too). The window you touched last is in front. Where each stands and whether it is hidden are kept for next
  time. On a short screen a window scrolls, and its bar stays.
- **The planet's name** sits on a glass card at the foot of the screen, with your money under it, the planet going on
  under the card, blurred; the "Drag to spin the planet" line is a small glass pill just above it.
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
set spending cap) and cut, keyed and tiled for the game by `tools/hztex/pack2.py`. The shop's first pictures (an
engine, a tyre, a sponsor's badge, from before the shop sold upgrades for the dice) were asked of Gemini by
`tools/shopart/gen.py` (through the same guarded tool, one ledger and one cap) and cut out of their green backdrop by
`tools/shopart/key.py`; the dice's engines and tyres grew out of them. The shop's three upgrade pictures, in the same
file (`SHOP_ART`), were made with the cars, below. The dice's three pictures (`DICE_ART`) were
made the same way, as one picture of three dice, by `tools/dice/gen.py`, and cut apart by `tools/dice/key.py`. The pictures of
everything a roll gives (`DICE_PIC`, one for each thing in `DICE.items`) were made the same way: the twenty cars as three
sheets by `tools/dice/cars.py` (with the shop's three upgrade pictures on the same sheets), cut apart by
`tools/dice/cars_key.py` (it keys out the paper by its hue, so green and white cars keep their colour); nine parts by
`tools/dice/items.py`, and the rest made from those and the earlier pictures (a plainer engine and tyre, hot slicks,
smaller and doubled nitro bottles) and all cut out by `tools/dice/items_key.py`. The rolls' lights (`ROLL_FX`: rays, a
star, a ring, glitter) were drawn by Gemini as white light on black by `tools/dice/fx.py` and made into masks the page
tints in each tier's colour by `tools/dice/fx_key.py`. The 3D models of the twenty cars are `src/58-cars.js`: each is a
few side profiles pushed out to the car's width (wheels where its axles are, its own wings, fins, canopies and lights).

The dice's odds, what each thing does (and each car's colour), the lucky rolls, the tiers' finishes and the pace cap are
`DICE` in `src/30-base.js`; the roller and its pictures, the rolls and the Dice window are `src/52-dice.js`. Like the shop's levels, the dice make the same drive happen in less time
(the cars do not steer any differently), so the AI drives as well; the cap of 3.2 times the stock pace (4.5 in a nitro)
keeps the page's script at about 1.2 ms a frame there (measured; about 1.3 ms at the stock pace).

The shop's upgrades (`SHOP` in `src/30-base.js`) change only the rolls: how often (`rollEvery`), how many at once
(`rollsAtOnce`) and their luck (`luckNow`, in `src/50-state.js`). A save from before keeps its money; its old engine,
tyre and sponsor levels are dropped.
