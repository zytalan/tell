# Planet: how it works

`makePlanet(seed, { freq })` takes 2 s in a fresh process and 1.3 s once warm at the standard 64 (41 000 cells, 55 km apart), 0.4 s at 20.

## Pipeline

1. `sky.ts` `planSky`: numbers of the sky (year, month, node, comets, ...). The tilt feeds the climate.
2. `tectonics.ts` `drawBlueprints`: plates and continents as a mosaic of 180 blocks, independent of the grid, so a seed looks the same
   at every `freq`. `scout.ts` builds four blueprints at freq 18 and keeps the most eventful (continents, dry-country rivers, enclosed
   seas, no biome too wide). A seed gets the best of its own planets; nothing is adjusted afterwards.
3. `body.ts` `shape`: relief, a rough climate, 32 rounds of `erode` (stream power, sediment, rebound), ice-age lakes, sea level by
   quantile, the real climate, `drain`, soils and biomes (`country.ts`).
4. `rivers.ts`, `features.ts` (landmarks), `minerals.ts`.

Wide averages run on a half-resolution grid (`coarse.ts`). `survey.ts` measures a finished planet; the command and the tests share it.

## What later stages can rely on (tested)

- `elevation < 0` exactly where `land` is 0. Lakes are land. Salt water that the ocean does not reach and that covers less than 75 000 km2
  is a lake, larger bodies are seas.
- `downstream` never climbs, has no loops, and ends in the sea, a lake or a dry pan (the lowest cell around). It is -1 for the cells of
  a lake; the river that leaves a lake starts beside it.
- `rivers[k].id === k`, `rivers[k].cells` follow `downstream`, a river comes after the one it joins, and `downstream` of its last cell is
  the junction. Draw it to there, or tributaries hang in the air (`MapView.rivers` in the command shows how).
- `landmarks[k].id === k`; every landmark has at least one trait. Traits come from the list in the spec, so all of those words
  must exist as concepts (on last look `blue broad deep slow` did not yet).
- Tin: two to five districts of one to three mines, 700 km or more from the richest copper district. Lapis: one or two sites. A pigment
  within 750 km of every cell with fertility above 0.2; ochre fills the gaps.
- `sky.eclipses(a, b)` gives the same events however the years are cut up. Finding them costs about 0.07 ms per year, `seenFrom` 0.6 us.
  An obscuration of 1 is a total eclipse. `day` is counted from the start of a year of `yearDays` days, which is not whole.
- `dehydratePlanet` and `hydratePlanet` survive `structuredClone` and can be chained.

## Usual values (twelve seeds at freq 64)

Land 38.0 to 38.3 %, one to five continents. Widest biome 17 to 25 % of the land. Deserts 12 to 26 %, of them 68 to 93 % between 15 and 35 degrees,
90 % or more there or beside high ground. Two to six long reaches of great rivers through dry country. A town sees a total eclipse of the sun every
200 to 400 years (planet means 250 to 310), two fifths of the sun covered every 4 to 7 years, a third of the moon every 1.3 to 2.2 years.

`npm run cli -- planet --seeds a,b,c` prints one line per seed and is the quickest check after a change.

## How rare a total eclipse is

Whether an eclipse is total hangs on one or two hundredths of the moon's width. `planSky` therefore draws the rarity (230 to 345 years for one
place) and solves for the moon's size. The constant in `totalsPerYear` was fitted to the full geometry, good to about 5 %.

## Weak points

- Rivers still show the three directions of the grid when seen close up. The grain of the rock (`GRAIN`, `PULL` in `water.ts`) breaks up long
  straight runs; a renderer that shifts each point a little inside its cell would hide the rest.
- One-cell lakes are hexagons when seen close up.
- Climate is two seasons of steady wind. There are no storms, and monsoons are only a tendency.
- Dry-summer coasts are small (1 to 2 % of the land), as on Earth.
- Every eclipse is dated by one clock for the whole planet. Local time of day is not exposed.
