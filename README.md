# Grand Earth

A minimalist racing game on a tiny planet that an AI builds as you drive. White 9:16 screen, the planet in the middle,
drifting you steer yourself. Web preview of a game planned for Google Play.

## Play

Open `index.html` in a browser. It is one self-contained page with everything inside it (three.js r128 and the two
fonts too, see `src/vendor/LICENSES.md`), so it works with no connection.

- **First screen:** just the planet, its name, the pencil and the sound button. Drag to spin the planet, scroll or
  pinch to zoom. Zoom all the way in to ride behind your car.
  Your car and an AI rival drift round the road together while you watch, both driven by the trained AI driver, in
  tandem like a drift event: neither keeps to a lane of its own; one leads and the other chases close behind on the
  same line, drifting at the same angle without touching, and every so often they swap places. The planet turns to
  keep them in its middle (spin it yourself and it waits a few seconds before it follows them again).
- **Race:** tap the planet (or press Enter). The camera keeps your car in the middle of the picture, clear of your thumbs. Hold the left
  or right half of the screen to steer (or the arrow keys, A and D). Turn at speed
  and the tail steps out into a drift: keep steering into the bend to hold the slide and tighten the line. Let go and
  the slide runs on, straight, to the next bend; hold the other side and the car swings over into a drift that way.
  Each drift you end or swing out of gives a boost. Hold both halves (or the down arrow, S) to brake; Space is the
  handbrake. Reach each checkpoint before the clock runs out. P or Escape pauses (and the phone's Back button, in the
  installed app; leaving the app pauses too, and the sound sleeps until you are back).
- **The first time:** the planet has land and no road yet. Draw your race track on it: a faded example loop shows
  how, and a race waits (it says so) until there is a track.
- **Draw your road:** tap the pencil, just left of the sound button, and draw a closed loop with your finger across
  the top half of the screen. In about a second you see the AI tidy your line into a race track: the wobbles
  straightened, each corner rounded for a drift, and an O you drew in it widened until a car can drift round it (with
  a bridge where the road crosses itself). The AI reads a drawing a few ways and shows them as small shapes right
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
- **The window beside the planet:** swipe left on the sky around the planet or on its name (or two fingers sideways on
  a trackpad). The planet's screen steps aside, its right edge still showing on the left, and a window swings in beside
  it, floating like an app in a VR headset; drag the bar under it to move it anywhere. It is empty for now. Tap the
  planet's edge, swipe back, or press Escape to return. A drag on the planet itself still spins it.
- **After a race:** run again, back to the planet, a new planet, or your records.

## What is in it

- An endless road: while you race, the AI remakes the far side of the planet out of sight, so the road never repeats.
- Big corners: long C-shaped hairpins that turn the road right back, and O-shaped loops that go all the way round,
  made for long drifts. Where the road crosses itself, it goes over on a bridge.
- Two kinds of country that take turns about once a minute of driving: forest, and Japanese cherry-blossom country with
  mountain-pass roads, rocky canyons to drift through, machiya villages, shrines and torii gates, pagodas, rice paddies, bamboo, koi ponds, a castle,
  a volcano and falling petals.
- A big little planet: the world is twice the size of the cars, roads and houses on it, so a lap is twice as long, with
  twice the bends, and the land holds four times as much.
- Driving on a slick road, like oil: your car is a body on four soft tyres with real momentum. It slides even in an
  ordinary bend, the tail steps out easily and the grip comes back slowly, the brakes bite less, and the body floats
  on its springs. A countersteer assist holds the drift angle you ask for, and a steadying hand keeps a drift's line
  where you steer it, so the slides stay catchable. Drifting is the quick way round: the cars are sideways about nine
  tenths of the time.
- Car-shaped collisions: a corner that clips a wall or another car turns your car, and knocks theirs aside.
- Trained AI drivers: every AI car is a small neural network at the wheel of a car exactly like yours (same tyres,
  same walls, same bumps). It sees its speed and slide, where it is on the road, the bends and the road ahead, the
  walls, and the nearest car. It learned first by copying a drifting autopilot, then by evolution on 26 planets for
  100 minutes. Against that autopilot it is 11% faster, bumps other cars less than half as often, never needs putting
  back on the road, steers five times more smoothly, and drifts 91% of the time. See `train/`.
- AI rivals, bridges and tunnels, villages with people, animals, boats, a sun and moon with day and night
  that change as you drive round the planet.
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
changes every N seconds),
`debug` (exposes `window.pebble` for scripted checks).

Training the AI drivers: the scripts and their results are in `train/` (`train/README.md`).
