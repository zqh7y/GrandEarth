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
  keep them in its middle, a little below its centre, steadily: it follows a point between the two cars on a spring
  (their run along the road, not each wiggle of a drift), and only ever rolls under that point the shortest way, never
  round the middle of the screen, so it does not keep spinning. Spin it yourself and it waits a few seconds, then
  glides back to them, no faster than about a turn every six seconds.
  Watch for a while and the country slowly changes: the sea floods in and draws back, then forest turns to Japan and
  back again. A soft, ragged line sweeps across the planet over about half a minute, and as it passes, each house, tree and field shrinks away in a puff of
  leaves or petals while its Japanese (or forest) counterpart grows up in its place, and the land takes the new colours.
  The ocean comes as a tsunami: a wave with a white crest and spray rolls across the planet, and the land, houses, trees and
  streets sink under the water behind it, all but the road's own strip of land. For about a minute the road runs through open
  sea on that strip, a few metres of grass and sand each side with bushes and trees, past boats and dolphins; then the sea draws back the other way and the land, woods and villages rise up out of it.
- **Day and night:** the clock belongs to the place in view, wherever the cars have driven and however the planet is
  turned: a day of daylight lasts about 3 minutes and 20 seconds and a night about 2 minutes and 10 seconds, whole (no
  more flicking from night to day every half lap). The sun comes up on the right and goes down on the left.
- **Night:** at night the whole screen goes with it: the white paper behind the planet
  warms at dusk, then turns night blue with stars, and the text turns light. At night the roads have lamps along both
  edges, windows glow, fireflies swarm along the edges of the woods, and in Japanese country paper lanterns float up into
  the sky and drift on the water.
- **Race:** tapping the planet no longer starts a race (a new way in is coming; with `#debug` in the address a tap or Enter
  still starts one, for tests). In a race the camera keeps your car in the middle of the picture, clear of your thumbs, and looks mostly along the
  way you are going and the way the road runs (little along the way the nose points), so it does not swing with each
  flick of a drift. Hold the left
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
- **New planet:** choose: draw the track yourself on a new planet's bare land, let the AI make the whole planet,
  with its own road, or **Go to the Moon** (on the Moon the button says **Another Moon**). The game remembers which
  world you are on; your best runs on a Moon are kept apart from an Earth's.
- **The Moon:** a grey world of dust and rock with no sea, no air and no life. Where an Earth would have sea it has
  flat dark plains; craters are pressed into the land, a bowl with a pale rim, and boulders lie about, more of them on
  the rims and up high. The sky is black with the stars out by day too, and the Earth hangs in it (blue sea, green
  land, white cloud) where the moon would be. The page round the planet is near-black space. On level ground away
  from the road stands a moon base, laid out square: three white domes joined by tubes, with lit windows and
  airlocks, a row of solar panels behind, a radio dish, a landing pad with a lander on it and lamps round it, a rover
  by the door and a flag, and a pale track from it to the road. At one corner of the base a new dome is being 3D
  printed out of moon dust under a yellow gantry, with a robot arm; at the other is the rovers' garage, solar panels on
  its roof and two rovers parked at its chargers. A monorail on pylons runs from a station behind the base out to a
  mine (a digger with a bucket wheel, a conveyor up to a hopper, piles of ore, a station at that end too), and a
  little train runs to and fro between the two, stopping at each. Each in its own square of level ground, with its
  own pale track to the road: a spaceport (a rocket on its launch pad beside a red service tower, round tanks of fuel
  and oxygen joined by pipes, and a cargo depot of containers under a crane), a solar farm (rows of panels and the box
  they feed), a science station (a hut on legs, a sensor mast, a seismometer under gold foil, a laser mirror) and,
  up in the highlands, the way down into a lava tube (a ramp into the dark hole, lit by lamps, under a frame).
  Rovers drive up and down the tracks, astronauts in white suits bound about the base and the other sites, and
  satellites go round the Moon where an Earth has planes. Two old landers stand out on their own, each with
  its flag. No weather and no country changes there, and the Moon has disasters of its own (see Disasters below).
  The idea box says so if you ask for rain or the sea. You can draw your own road on a Moon with the pencil, as on an Earth.
- **Money:** every lap your car drives on the first screen pays, by the length of the road (most of a kilometre, so
  about $75 a lap at the start). Your money and what a lap pays are on the planet's card, under its name; the thin
  line over them, in your car's colour, is your car's lap, filling as it goes round. Money is earned only while the
  cars are driving on the first screen (with motion reduced they stand still, and laps are counted by the clock at the
  pace they would be driven). It is kept for next time, and shared by every open tab of the game. While the game is
  being tested every player is given $100,000 once (`SHOP.start` in `src/30-base.js`; set it to 0 for the real game).
- **The shop:** tap the Shop button on the planet's card (a red dot on it means there is something you can pay for), or swipe to
  the window beside the planet. It sells upgrades for the dice only, every level dearer than the last: **Faster
  rolls** (8 levels, each makes rolls come 12% sooner: from every 3 seconds down to about 1.1), **More rolls** (4
  levels, one more roll at once each: up to 5 at once, the rarest of them counts) and **Luck** (8 levels, +0.5 luck on
  every roll each: up to 5 times the luck). Each upgrade says in plain words what it does, its level ("Level 2 of 8"),
  what it gives **Now** and at the **Next** level (e.g. "a roll every 2.6 s" then "every 2.3 s"), and has one button
  across its row: **Buy for $X** (filled) when you can pay, **Need $X more** (plain) while you save, and **Every level
  bought** at the top. The Dice window's lucky rolls are sold with the same buttons. The pictures of the upgrades (a
  stopwatch with a die, a stack of dice, a four-leaf clover) were made with Gemini.
- **The dice:** the roller, under the top bar, over the planet with nothing behind it, rolls by itself every 3 seconds
  while the cars drive. Each roll gives your car something, each with its picture and its chance, shown in per cent ("0.05%", that is 1 in
  2,000):
  one of 20 **cars**, from sports cars to supercars, hypercars and single-seaters, each with a model name of its own
  (made up: no real makers): Mireva Sola (roadster), Calder Ondra (sports coupe), Tarsis Kaido (drift car), Opical GTL
  (grand tourer), Arkada Apex (track car), Mireva Ventra (spider), Zephra S (supercar), Varenne Dodici (V12
  supercar), Opical GTL-R (GT racer), Zephra Vortice (track supercar), Nordhaus Kelvin (electric supercar), Halvar 24
  (endurance racer), Solano Nox (hypercar), Solano Flux (hybrid hypercar), Varenne Lunga (speed hypercar), Arkada
  Formula J (junior formula), Calder 67 (classic F1), Tarsis 84 (retro F1), Zephra Lumen (concept racer) and, the
  rarest of all at 0.0001% (1 in 1,000,000), the Halvar Zero F1 car; a lap pays 1.1 to 25 times as much. The car you
  start in is the Opical Rota rotary coupe. or a **tuning part**, each with
  its real name and its own 3D model: 7 **engines** (Straight-six, V6, Flat-six, V8, V10, V12 and, at 1 in 150,000, the
  W16), 5 **turbos** (Single turbo, Twin-scroll turbo, Supercharger, Twin turbo, Quad turbo), 5 **tyres** (Sport tyres,
  Semi-slicks, Hard, Medium and Soft slicks) and 4 **nitros** (Nitro shot, Nitro bottle, Twin nitro bottles, Direct-port
  nitro). Engines, turbos and tyres make laps 1% to 15% quicker each, on top of each other; a nitro gives a burst of 25%
  to 75% more pace every 16 to 40 seconds, with flames out of the back. The rarer, the better: Common, Uncommon, Rare, Epic, Legendary, Mythic. As it rolls,
  the pictures of everything there is run through, slower and slower, for 1.3 seconds (less once rolls come faster;
  with reduced motion: the die stands there), each with its chance where the name will be ("0.067%"), with grey rays
  spinning behind them; then it lands on the picture of what it rolled, small, with its name, what it is (Car, Engine,
  Turbo, Tyres, Nitro, after its tier's dot) and its chance in per cent in small type under it (how many of it you
  have is the bag's to say: a reel shows only NEW, on its picture's corner, the first time), so the planet stays the thing to
  watch, and a ring of light bursts out of it. Something new to you from Rare up lands in its tier's light: rays turn
  slowly behind it and stars twinkle round it; from Epic up, glitter too, and its picture has an aura; Mythic in
  every colour (the lights were drawn with Gemini; with reduced motion they stand still). Something you already had
  lands plainly, with the ring alone. With More rolls, all of them roll side by side in one row, each as big as the
  others, and each lands on its own picture, name, type and odds. Everything rolled goes into your **bag**. Each car is its own 3D model on the planet, in its colour and its tier's
  finish (glossier and more metallic the rarer, a glow from Legendary up); you drive the one you pick in the garage or
  the bag (a paint picked in Settings after that wins until you pick another). The first time you get something from 1 in 100 up, it is shown big over everything, in 3D, with no box (one you already had never is: it stays in its reel): the screen
  flashes in its tier's colour, its picture slams down into its turning rays and floats there, a shockwave goes out (two
  for Mythic), and its tier, name and chance (with its "1 in N") rise in under it; the cars' name tags step aside meanwhile. Drag it to turn it round
  any way you like: it stays while your finger is on it, and goes a moment after you let go. Every 10th roll is lucky (twice the luck). Lucky rolls are
  bought with money in the Dice window: 10 rolls at 3 times the luck ($600), 10 at 10 times ($5,000), 5 at 50 times
  ($40,000); the luckiest go first. A roll looks at the odds from the rarest down and takes the first that comes up
  (with luck L, a "1 in N" comes up L times in N; the shop's Luck and a lucky roll multiply). With the best of the dice
  the cars run at most 3.2 times the stock pace (4.5 in a nitro). Tap the roller for the Dice window, in four parts, each under its name with
  a line on what it is for: **Last roll** (what it was, big, with its chance, and the die: its ring fills to the next
  roll, tap it to roll now), **Your rolls** (your luck and when the next lucky roll comes, how many rolls so far and how
  often, the rarest you have; Auto roll on or off), **Buy lucky rolls**, and the **Collection**: how much of it you have
  (a count and a bar), then every car and part there is by its tier, Common to Mythic, each tier with its chances and
  how many of it you have, each thing with its picture, name and chance (not found yet: its shadow). What is on
  your car is the garage's to show. All of it is kept. The pictures of the dice and of every car were made
  with Gemini; the tuning parts' pictures are rendered from their own 3D models.
- **The bag:** tap the Bag button on the planet's card (a red dot on it means a roll has brought something you have not
  had before and not looked at yet; it jumps as a roll lands in it). Two sections:
  **Cars** and **Tuning parts** (engines, turbos, tyres, nitros), each thing its picture alone, small, with no box
  round it, its tier's dot at its foot and "×3" on its corner when you have more than one. Tap one and the row at the
  window's foot names it and says what it is and does: **Drive it** for a car, **Fit it** for a part (on the car you
  drive; **Take it off** once it is on). Every car and part is pictured facing right.
- **Tuning (the garage):** tap the Tuning button (a spanner) on the planet's card, or swipe right on the planet's screen: a plain white screen comes
  in from the left (the planet's screen goes off to the right) with the car you drive in it, in 3D, on a soft shadow.
  Drag it to turn it round and over, like a stone in your hand; pinch or scroll to come closer. The car fills the
  screen's width, framed close whichever way it is turned. Over it its model name, big, with its kind and what a lap
  pays under it, and its tier and chance over it with which of your cars it is ("3 / 12"); to its left and right
  round **<** and **>** buttons (or the arrow keys) bring in your last or next car, and that is the car you drive.
  Under it how it drives, as three thin bars out of 100: **Speed**, **Grip** and **Acceleration** (the car's own,
  by how rare it is and its kind, plus what its parts add). Then what is on your car: its four slots (Engine, Turbo,
  Tyres, Nitro), with no boxes: each a small picture of the part, the slot's name and the part's on a thin line, the
  open one with a black line over it. Tap a slot, or that part of the
  car, and the car opens up there: for the engine and the turbo its bonnet (or, with the engine behind the seats, its
  engine cover) swings up on its hinge over a dark bay and the engine rises a little in it; for the nitro its boot lid
  (the hypercar's engine and a single-seater's nitro have no lid: there the body lifts off and turns to glass). Shut,
  what is inside stays hidden, as in a real car. For the tyres the car goes up on a lift and the wheels come off. The row under it then shows the parts you have for
  that slot: tap one and it is swapped in in front of you, the old part out, the new one in, with a flash in its
  tier's colour; pointing at a part first shows on the bars what it would add or take away. **Fit the best** fills
  every slot at once. A part is on one car at a time. A red dot on the Tuning button means the bag
  has something better than what is fitted. Back: the arrow, Escape, or swipe left. While the garage covers the
  screen the cars keep driving (and paying), but the planet is not drawn. A save from before the parts had their
  names keeps everything: each old part becomes its new one, and you drive your rarest car with your rarest parts
  fitted.
- **The windows beside the planet (shop, dice, bag, settings):** tap Shop or Bag on the planet's card, swipe left on
  the sky around the planet or on its name (or two fingers sideways on a trackpad). The view pans to the right as if
  the screen went on: the earth stays in view on the left and goes on behind the window, a frosted glass pane on the
  same sky (dark glass by night), so the planet shows through, blurred, and the words stay easy to read. The car name
  tags fade out as you pan. Only one window is shown at a time, so there is never too much on the screen: a bar under
  it has a back arrow (to the planet) and a tab for each window, its sign over its name (**Shop**, **Dice**, **Bag**,
  **Settings**); the one shown is filled in, and a red dot on Shop or Bag means something is waiting there. The ×
  in a window's corner, a tap on the planet, a swipe back or Escape return to the planet. The window you looked at
  last is the one shown next time. A long window scrolls, with no scroll bar showing. The settings: sound (the same
  switch as the one in the corner), graphics (Auto, which makes the picture lighter when the phone slows down, or held
  at High, Medium, Low or Lowest) and your car's paint; each is kept for next time. A drag on the planet itself still
  spins it.
- **The planet's card** sits at the foot of the screen on one glass card, clear of the phone's rounded corners and its
  bottom bar: the planet's name and number, your money and what a lap pays (the thin line over them is your car's
  lap), New planet (a sparkle), and under them three labelled buttons that lead off this screen: **Tuning**, **Bag**
  and **Shop**, each with a small red dot when there is something new or something you can buy there. A name too
  long to fit whole beside the money (on a small phone) gets a line of its own over the rest. The "Drag to spin the
  planet" line is a small glass pill just above it.
- **Ideas (the sparkle button):** type anything into the box at the foot of the screen and press Enter; it is read as
  the nearest thing the planet can do and starts it, and the box says what it understood: the weather (sunny, cloudy,
  rain, thunderstorm, snow, fog), the hour (sunrise, morning, midday, afternoon, sunset, evening, night, midnight) or
  the place (forest, Japan, ocean). Or tap one of the chips. Words like huge or small change how strong it is, typos
  and Russian words are understood, and an idea it has nothing for gets "Not on the planet yet" and the list of what
  there is. Works on the first screen and in a race; the box closes by itself a moment after an idea is taken, and in
  a race the keys go straight back to the car (the space bar is the handbrake again).
- **Disasters:** they come on their own, not from the idea box: the first about 40 seconds after a quiet planet shows,
  then another 70 to 130 seconds after the last one ends, each kind in turn (shuffled); never while the planet is
  changing or you draw. They are set where you look, and in a race on the road ahead of you, timed for when you get
  there. All in 3D. An Earth has its own three, and the Moon its own seven; neither gets the other's.
  - **Volcano** (Earth): a mountain pushes up near the road (on the highest open, dry ground, nothing built round its
    foot, ahead of you in a race) with a glowing crater and lava running down its sides, smokes, throws lava bombs
    that land in glowing splashes and knock cars, then sinks away again.
  - **Burning earth** (Earth): fire catches in a few small places near you, spreads ever faster and jumps to new
    places round the planet, till about half a minute in the whole of it burns: flames, smoke and sparks, the ground
    black and glowing behind the front (the hills over tunnels, canyon walls and fields with it), trees and buildings
    charred. Its smoke, and the volcano's ash, are see-through (30%), so the land shows through. Then it dies down and
    the land comes back.
  - **Tornado** (Earth): a tall funnel of spinning dust under a storm cloud, snaking over the land (on the first screen
    it roams near the planet's edge, where you see it from the side); it tears up trees, rocks and buildings and
    whirls the bits up the funnel, scars the ground, and pulls in and spins a car it catches. In a race it thins out
    when it comes between the view and your car.
  - **Meteor shower** (Moon): big rocks of all shapes come in burning from space over all the face you can see,
    trailing fire and smoke; each lands in a fireball with rock thrown out, breaks what stood there, knocks nearby cars
    away, and leaves a hole in the ground: a scorched crater whose cracks glow, then cool.
  The Moon has no air, so nothing on it burns or blows: the grey dust its disasters throw up flies in clean arcs and
  falls straight back down. Its other six:
  - **Moonquake:** the ground shakes hard for about 20 seconds; jagged black cracks run out beside the road ahead of
    you one after another and open, the ground sinking along them and what stands there breaking; dust and stones jump
    all over, and the cars bounce and slew. The cracks fade after a while; the hollows stay.
  - **Asteroid strike:** one big grey rock comes in over the top of the picture, slowly at first, its shadow growing
    darker by the road where you will be; then a white flash, two shock rings running out, a curtain of dust thrown out
    all round, rocks flung far, cars thrown, and a new crater with pale rays round it.
  - **Solar storm:** the sun swells and burns hard and blue-white, streaks of its particles stream past the planet,
    sparks jump on everything built, the lights flicker, and the cars' electrics glitch (a jolt of the wheel, sparks)
    and they grip a little less while it lasts.
  - **Lava-tube collapse:** a lava tube running beside the road caves in, piece after piece, just before you get to
    each: the ground trembles and trickles dust, then drops into a dark hole with a burst of dust and the rock round
    its edge tumbling in; a car on the edge is pulled toward it.
  - **Gas vents:** the ground splits open by the road ahead in four to six places, one after another, and each blows a
    jet of glowing gas and grey dust high up in bursts, falling back in a clean fountain and leaving a pale ring round
    its dark mouth; a car beside one blowing is thrown about.
  - **Cargo ship crash:** a white cargo ship comes in low and lame over you, wobbling, an engine coughing fire; it
    hits beside the road ahead and skids on with it, gouging a trench, throwing dust, sparks and pieces of itself (a
    wing tears off), and blows up where it stops. The burnt wreck smokes a while, then is taken away; the trench
    fades after.
  The holes, char and marks stay until they fade or you make a new planet. (A giant tire that rolls round the planet
  is in the code too, for tests only.)
- **After a race:** run again, back to the planet, a new planet, or your records.

## On an Android phone

On the phone, download the app from
https://github.com/zqh7y/GrandEarth/releases/latest/download/GrandEarth.apk, open it and allow installing from the
browser when Android asks. It is the same page inside a small Android app (`android/`): full screen, portrait, no
network needed, the phone's Back button closes whatever is open, and the saved game stays in the app. The game draws
right to the phone's edges, under the clock and the notch: the app tells the page how big the status bar, the notch,
the bottom bar, the screen's rounded corners and the keyboard are (`window.grandEarthEdges`, as CSS variables
`--app-top`, `--app-bottom`, `--app-corner`, `--app-kb` and so on), and the page keeps its buttons clear of them. The
keyboard never shrinks the game: only the idea box moves up above it.

GitHub builds a new APK every time `index.html` or `android/` changes on master (`.github/workflows/android.yml`) and
keeps the three newest in Releases; a newer one installs over an older one and keeps the save. They are signed with a
test key that is in the repository on purpose (`android/app/tester.keystore`), so every build signs the same way;
Google Play needs its own private key, kept out of the repository. To build it yourself: the Android SDK and Gradle
8.10 or newer, then `cd android && gradle assembleRelease` (it copies `index.html` in first).

## Install it as an app

`app/` is the same game as an installable web app: `app/index.html` (made by `build.sh`), a manifest (full screen,
portrait, white), icons, and an offline worker that keeps the last copy so the game opens with no connection. Put the
`app/` folder on any https web host and open it on an Android phone: Chrome offers **Install app**, and it opens
full screen from its own icon. The same folder is what a Google Play wrapper (a Trusted Web Activity, made with
Google's Bubblewrap tool) would point at. The icons are drawn by `tools/icons.js` (`node tools/icons.js app/icons`, needs Playwright).

## What is in it

- An endless road: while you race, the AI remakes the far side of the planet out of sight, so the road never repeats.
- Big corners: long C-shaped hairpins that turn the road right back, and O-shaped loops that go all the way round,
  made for long drifts. Where the road crosses itself, it goes over on a bridge: a slim deck on paired columns with walled ramps
  (gentle ones: a deck over another bridge gets longer ramps, the dip between two bridges close together is filled in
  level, and a tunnel just after a bridge waits for its ramp to come down; the road's path is never changed), a
  railing and lamps. Over water the road crosses on stone arches, and a long, straight enough crossing hangs from
  two towers on cables, as a suspension bridge; in Japan they are painted vermilion. Their lanterns glow at night.
- Three kinds of country that take turns about once a minute of driving: forest; Japanese cherry-blossom country with
  mountain-pass roads, rocky canyons to drift through, machiya villages, shrines and torii gates, pagodas, rice paddies, bamboo, koi ponds, a castle,
  a volcano and falling petals; and open ocean, where the road runs through the sea on a narrow strip of land of its own,
  grass, sand and trees each side, with nothing built out there.
- The road dresses for the class of car you drive (`TRACKS` and `TRACK_OF` in `src/30-base.js`): an everyday car gets
  a country road (a dashed middle line, white kerbs with red in the bends); the drift car a drift course (white edge
  lines, grey kerbs, red-and-white clipping zones painted outside the bends, a wall of bright banners behind them, and
  tyre stacks inside the tightest bends); a GT car a GT circuit (red-and-white kerbs, gravel traps, a steel rail, a
  start grid and a grandstand by the start); a single-seater a Grand Prix circuit (a green kerb and run-off painted in
  blue and red stripes, a wall of blue and white tyres, a start grid and two grandstands). Grandstands are tiers of
  blue and red seats full of people under a roof over the top rows, built from short pieces that follow the bend they
  stand in; trees and rocks under a stand are hidden. Changing car changes the road's look; its path never changes.
- An airport, one at most on an Earth (most planets get one; a planet with little open lowland has none), laid out
  square on wide, level, dry land: a runway with edge lights, green end lights, threshold bars, aiming marks and a
  dashed centre line; a taxiway with a yellow line and links to the runway; an apron with three stands (one now and
  then empty), little planes parked nose in on lead-in lines with stop bars; along the back a hangar under an arched
  roof, the terminal with a glass front, and the control tower with its glass cab and beacon; a windsock; and a lane
  from a forecourt into the road network. It glows at night.
- A world laid out as if planned: nothing stands on its own. Every building belongs to a group, and every group is
  joined to the race road by a street, a country lane or a footpath (lanes and paths are only to look at; you race on
  the road). Villages grow along their streets, the houses facing them, with the water tower on its own plot and the
  Ferris wheel at a street's end. A farm is a farmhouse, a barn and silos (in Japan a farmhouse, a storehouse and a
  greenhouse) round a yard, its fields lined up behind it and a lane to the road. A lighthouse has its dock and a
  few cottages; a radio mast, an observatory or a castle stands on the high ground with a winding lane up to it;
  wind turbines stand in a line along a ridge with a service track; a filling station opens onto the road; a factory
  has its sheds and forecourt; a campsite, standing stones and beach parasols each have a path; a Japanese temple
  has its pagoda, koi pond and lanterns. Barns, silos, greenhouses and the Japanese farmhouse are at the size of the
  houses round them (no more giant barns). The volcano rises on open, dry, high ground with nothing built round its
  foot, ahead of you in a race.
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

The Earth's disasters' pictures (and the meteors') are in `src/56-hztex.js` (small WebP images inside the page); the Moon's
other six use none (their marks are drawn by the code). Those pictures were made with Gemini's image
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
tints in each tier's colour by `tools/dice/fx_key.py`. The tuning parts' 3D models (engines with their cylinders, turbos, wheels and tyres, nitro bottles) are
`src/59-parts.js`; the garage's room (the car on its lift, opening up, swapping parts) and the 3D reveal are
`src/65-room.js`, and the garage's screen and the bag are `src/53-garage.js`. The parts' pictures (`PART_PIC`,
`src/57-partpic.js`) are rendered from those models by `tools/parts/snap.js` (one PNG each) and made into small WebPs by
`tools/parts/make.py`; nothing was asked of Gemini for them. The 3D models of the twenty cars are `src/58-cars.js`: each is a
few side profiles pushed out to the car's width (wheels where its axles are, its own wings, fins, canopies and lights).
Where a tyre stood up through a car's body, the body has an arch over it, and each car's bonnet, engine cover and boot
lid are cut out of its own shapes along the biggest box that fits there; both are worked out once for each car in
`src/65-room.js` (`openingsOf`), so the car on the planet is the car in the garage. `tools/dice/cars_key.py` turns the
two car pictures Gemini drew facing left round, so every car and part is pictured facing right.

The dice's odds, what each thing does (and each car's colour), the lucky rolls, the tiers' finishes and the pace cap are
`DICE` in `src/30-base.js`; the roller and its pictures, the rolls and the Dice window are `src/52-dice.js`. Like the shop's levels, the dice make the same drive happen in less time
(the cars do not steer any differently), so the AI drives as well; the cap of 3.2 times the stock pace (4.5 in a nitro)
keeps the page's script at about 1.2 ms a frame there (measured; about 1.3 ms at the stock pace).

The shop's upgrades (`SHOP` in `src/30-base.js`) change only the rolls: how often (`rollEvery`), how many at once
(`rollsAtOnce`) and their luck (`luckNow`, in `src/50-state.js`). A save from before keeps its money; its old engine,
tyre and sponsor levels are dropped.
