# Spec: planet

Folder `src/planet`, contract `src/planet/types.ts`, tests `test/planet*.test.ts`, command `tools/commands/planet.ts`.

```ts
makePlanet(seed: string, options?: Partial<PlanetOptions>, report?: Report): Planet   // src/planet/index.ts
dehydratePlanet(p: Planet): unknown      // structured-cloneable
hydratePlanet(x: unknown): Planet        // methods (sky) restored
```

Defaults: `freq 64`, `radiusKm 2900`, `landFraction 0.38`. Budget 3 s for the default size.

## Grid (`grid.ts`)

Geodesic icosahedral grid: vertices of the subdivided icosahedron are the cells. Neighbours counter-clockwise. Cell order must be
spatially coherent (walk faces row by row). Areas from the spherical dual polygons. Also export the helpers everybody will need:

- `neighbours(grid, i): number[]` and an allocation-free `forNeighbours` or direct CSR use;
- `distanceKm(grid, a, b)` great circle; `bearing(grid, a, b)`;
- `cellAt(grid, x, y, z)` and `cellAtLatLon(grid, lat, lon)`: nearest cell by greedy walk from a decent start;
- `corners(grid, i): Float64Array` dual polygon as unit vectors, for drawing;
- `triangles(grid): Uint32Array` for meshes;
- `sample(grid, field, x, y, z)`: barycentric interpolation of a per-cell field at any point, for smooth maps;
- `within(grid, centre, km): number[]` cells in range, nearest first;
- `spread(grid, sources, cost): {cost: Float64Array, from: Int32Array}` multi-source Dijkstra with an edge cost callback. The history
  stage leans on it.

## Making the land

Tectonics that leave recognisable marks, not noise with a threshold: ten to sixteen plates of uneven size grown by seeded random
flood fill, each with an Euler pole and speed, some continental, some oceanic, some mixed. Relative motion along boundaries gives
convergent, divergent and transform stretches; mountains, island arcs, trenches, rifts and old worn ranges (extinct boundaries) follow
from distance to them. Fractal detail on top. Set sea level by quantile so that the land share matches the option. Then erosion: fill
depressions, accumulate flow, cut valleys by stream power, let sediment build plains and deltas, repeat enough times that valleys form
networks. Finish with a consistent drainage: every land cell drains to the sea, a lake or a genuine closed basin in dry country.

What I want from the result: two to five continents of different characters, at least one inland sea or deep gulf, peninsulas, archipelagos,
two or three great rivers through dry country (they make civilisations), mountain chains that separate peoples and passes that join them.

## Climate

Temperature from latitude, tilt, height and distance to the sea. Winds from a three-cell circulation, bent by mountains; moisture picked up over water, dropped
on rising ground, spent inland. Compute two seasons with the rain belt following the sun; that yields `rainSeason`, summer-rain and winter-rain
coasts, rain shadows and trade-wind deserts. Biomes from temperature, rain and seasonality; wetlands from flat ground and high discharge.
The planet should have a plausible Whittaker mix: no biome above 30 % of the land, deserts mostly between 15 and 35 degrees or behind mountains.

`fertility` favours river plains, loess-like steppe margins and volcanic soils. `clay` favours floodplains. `roughness` is travel cost: mountains 4 to 8, forest 1.5
to 2.5, steppe and road-like plains 1, desert 2, large rivers a small crossing penalty, sea about 0.35 along coasts and 0.6 offshore (boats are fast), ice 10.

## Features, minerals

Landmarks with traits that a first visitor would remark on: water colour from sediment and source rock (white, black, red, green), size, cold, swiftness, fish, reeds,
smoke for active volcanoes, shape for peaks (tooth, horn, saddle). Use concept ids in plain lower-case English nouns and adjectives: `white black red green blue big
small long broad deep cold warm swift slow salt sweet reed fish smoke fire snow stone sand mud eagle wolf bear tree forest bright dark high low old two three horn
tooth back head mouth hand`.
Rivers get their main stem, tributaries join, names are per river. Seas and gulfs by connected water bodies and narrows.

Minerals must make geography matter. Copper in several belts; tin in at most four or five small districts on the whole planet, never beside the largest copper belt; lapis in one or
two places; iron common; gold and silver in mountains and placers; obsidian at volcanoes; salt in dry basins and on hot coasts; amber on cold
coasts; cinnabar, orpiment and malachite near volcanic or copper country (they colour the interface of a world, so every inhabited region of about 1500 km should
have at least one of malachite, lapis, cinnabar, orpiment, turquoise or ochre).

## Sky (`sky.ts`)

A real, if simplified, mechanics: planet on a circular orbit, one main moon with inclination and precessing nodes. Eclipses come from the geometry: find syzygies, test the distance to
the node, compute the shadow track on the rotating globe, and obscuration as seen from a cell including the horizon. Year length 330 to 420 days (not an integer), month 24 to 34 days. Tune so
that a given town sees a total solar eclipse about once in 200 to 400 years, a notable partial one every few years, and a lunar one about every other year. The same
eclipse must be seen in the right order and extent by two towns in different places: players will date by this. One to three comets (periods 40 to 180 years), up to three new stars in 8000 years, two to
five wanderers.

## Look at it

`npm run cli -- planet --seed x [--freq 64]` prints statistics (hypsometry, biome shares, rain by latitude, rivers, deposits, eclipse rates at five sites) and writes `out/planet-<seed>.png`: an
equirectangular map at 2000 px wide with hillshade, biome tints, rivers and lakes, and a second image with rainfall and temperature. Use `tools/raster.ts`. Read the images. Iterate over at least six seeds
until they look like places a cartographer would believe.

## Tests

Determinism (hash of all arrays for a small world, twice), adjacency symmetry and counts, area sums to the sphere, rivers never flow uphill and always end, land share, biome limits, tin scarcity over
twenty seeds at low `freq`, eclipse frequency within the stated ranges, hydrate/dehydrate round trip.
