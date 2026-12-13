# GrandEarth

A minimalist racing game on a tiny planet that an AI builds as you drive. White 9:16 screen, the planet in the middle,
one-finger drifting. Web preview of a game planned for Google Play (working title in the page: Pebble GP).

## Play

Open `index.html` in a browser. It is one self-contained page; it loads three.js (r128) and two fonts from public CDNs,
so it needs a connection.

- **First screen:** drag to spin the planet, scroll or pinch to zoom. Zoom all the way in to ride behind your car.
  Your car and the AI's drift round the road together while you watch.
- **Race:** press Race. Hold anywhere (or Space / an arrow key) to drift through the bends; let go to straighten up.
  Reach each checkpoint before the clock runs out. P or Escape pauses.
- **New planet:** the AI makes a new world, with a new road, every time.

## What is in it

- An endless road: while you race, the AI remakes the far side of the planet out of sight, so the road never repeats.
- Two kinds of country that take turns about once a minute of driving: forest, and Japanese cherry-blossom country with
  mountain-pass roads, machiya villages, shrines and torii gates, pagodas, rice paddies, bamboo, koi ponds, a castle,
  a volcano and falling petals.
- Driving that mixes arcade and simulation: a body on tyres with weight transfer, and a drift assist that holds the angle.
- AI rivals, bridges and tunnels, boost pads, villages with people, animals, boats, a sun and moon with day and night
  that change as you drive round the planet.

## Source

The page is built from the parts in `src/`, joined in order by `build.sh` (needs Node to check the script):

```sh
./build.sh
```

Test switches go after `#` in the address, for example `index.html#debug&bot&speed=4`:
`bot` (an autopilot drives), `speed=N` (the race runs N times faster), `area=N` (the country changes every N seconds),
`debug` (exposes `window.pebble` for scripted checks).
