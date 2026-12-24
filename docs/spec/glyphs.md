# Spec: glyphs

Folder `src/script`, files `pictograms.ts`, `draw.ts`, `tools.ts`, `wear.ts`, `compare.ts`. Contract: the drawing part of `src/script/types.ts` (`Stroke`, `Glyph`, `Tool`). Tests `test/glyphs.test.ts`, command
`tools/commands/glyphs.ts`. This task is only about drawings; what signs mean and how scripts are born belongs to a later one.

A sign begins as a small picture and ends, a thousand years and thirty generations of scribes later, as three strokes nobody recognises. Both ends must look right, and so must everything in between, because the player will
one day see an early and a late form side by side and suddenly understand what the sign was.

## 1. Pictograms (`pictograms.ts`)

Hand-drawn stroke data for at least 260 pictograms, in the unit box, y down, writing order plausible. Keyed by name: `PICTOGRAMS: Record<string, Pictogram>` with `{ glyph, note, variants? }`. Think of proto-cuneiform, Egyptian, Shang bronze and Linear B sign lists for economy and wit, but draw your own. Each
should be recognisable to a patient eye at 48 px, use 2 to 12 strokes, and differ clearly from the others.

Cover: body parts (head, eye, ear, mouth, nose, tooth, tongue, hand, open hand, fist, arm, foot, leg, heart, breast, belly, back, hair, beard, bone, blood drop, footprint), people (man, woman, child, old person with stick, king, priest, warrior, captive, prisoner, pregnant woman, dancer, corpse, crowd), animals (ox, cow, calf, sheep, goat, pig, dog, horse, ass, camel, lion, wolf, bear, deer, hare,
bird, eagle, duck, owl, fish, snake, scorpion, turtle, bee, fly, ant, frog, elephant, monkey, crab), plants (tree, palm, cedar, reed, grain ear, grape, flower, leaf, root, branch, fruit, vine, grass, seed), landscape (mountain, hill, river, sea waves, spring, field, canal, road, crossroads, island, desert dune, marsh), sky (sun, rising sun, moon crescent, full moon,
star, cloud, rain, lightning, wind, night), fire and smoke, stone, house, tent, door, gate, wall, tower, town in a ring, temple, altar, tomb, well, granary, hearth, vessels (jar, bowl, cup, cauldron, jug, basket, sack), food (bread, meat, egg, cheese, beer jar with straw, wine jar), tools (axe, hammer, knife, plough, sickle, net, hook, needle, spindle, loom, saw, adze, brush, chisel, reed pen), war (bow, arrow, spear,
sword, shield, chariot, helmet, standard, siege ladder), transport (boat, sail, oar, wheel, cart, yoke), trade (scales, seal, ingot, bead, ring, tally, token), cloth (loincloth, robe, crown, sandal, comb, mirror, bundle of wool), music (drum, harp, flute), knot, rope, staff, sceptre, eye with tears, crossed sticks, abstract gestures (enter, exit, up, down, inside, between, split, join, turn, balance), numerals as tallies (stroke, dot, ring, cone impression).

Export `PICT_NAMES`. The concept table's `pict` fields refer to these names; the concepts author works in parallel, so keep names plain (`sun`, `ox`, `house`, `eye`).

## 2. Drawing (`draw.ts`)

`flatten(stroke, tolerance): number[]` (Catmull-Rom to polyline), `toPath(glyph, size): string` (SVG path data for stroking), `bounds`, `transform(glyph, {rotate, scale, translate, skew, mirror})`, `normalise(glyph)` (fit the box, keep proportions sensible), `outline(glyph, nib): number[][]` closed
polygons of the inked shape, for tools with modulated thickness, `rasterise(glyph, n): Float32Array` for comparison.

## 3. Tools (`tools.ts`)

`asMadeWith(glyph, tool, rng): Glyph` turns a shape into what that tool can do, and `renderHints(tool)` describe how a stroke looks (wedge head, V-groove, ink with nib angle ...).

- `reed-clay`: every curve becomes one to four straight impressions; directions snap to horizontal, vertical and two obliques; strokes get heads; tiny details vanish; parallel strokes even out.
- `point-clay`, `chisel`, `knife-wood` (no horizontals: they tilt; no curves: they break into angles), `pen` (joins, slant, one-movement forms), `brush`, `leaf-stylus` (straight tops become loops).

## 4. Wear (`wear.ts`)

`evolve(glyph, { years, tool, rng, frequency, neighbours }): Glyph` where years pass in steps of a generation or so. Mechanisms: strokes shorten or drop when redundant; near-parallel strokes merge; angles regularise; a round thing becomes a square, a square a pair of strokes; cursive joining for pen and brush; one-time rotation of a whole
script by a quarter turn; serif and flag strokes grow in monumental use; frequent signs simplify faster; **distinctness is defended**: when a sign gets too close to a neighbour in use, one of them changes the other way or gains a
diacritic. Also `modify(glyph, how, rng)` for derived signs (added stroke, dot, turned, doubled, cut) and `compose(a, b)` for compounds side by side, stacked or enclosed.

`hand(glyph, scribe: {hand, care}, rng): Glyph`: personal deformation: slant, proportion, wobble, missing lift; stable for one hand.

## 5. Similarity (`compare.ts`)

`distance(a, b): 0..1` that agrees with the eye: blurred raster at 24x24 with small shifts tolerated, plus stroke count and direction histogram. The player's sign clustering and look-alike slips use this. Fast enough for all pairs of 150 signs in 100 ms with cached features.

## Look at it

`cli glyphs --sheet` writes `out/glyphs-pictograms.png`: all pictograms with names. `cli glyphs --evolve ox,sun,hand,house --seed x` writes a strip per tool: the form every 200 years for 1600 years. `cli glyphs --hands` shows one sign by twelve
hands. Read the images critically and redraw what does not work. A pictogram that you cannot recognise without the label is not finished. Late forms should look like *a script*: even colour, shared habits, not like broken pictures.

## Tests

All pictograms inside the box, 2..14 strokes, pairwise distance above a floor; determinism; tools obey their constraints (no horizontal in `knife-wood`, only allowed directions in `reed-clay`); evolution keeps 120 signs pairwise distinct over 1600 years; stroke counts fall.
