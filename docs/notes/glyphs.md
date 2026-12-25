# Signs as drawings: how the module works

Working notes of the authors of the drawing side of `src/script`. The order is in `docs/spec/glyphs.md`, the contract (`Stroke`,
`Glyph`, `Tool`, `Scribe`) in `src/script/types.ts`.

## Where things are

| File | What it does |
| --- | --- |
| `pictograms.ts`, `pictograms/` | 354 pictures with names, written in the shorthand of `notation.ts` |
| `draw.ts` | geometry of a `Glyph`: curves, SVG paths, boxes, the inked outline for a nib, rasters |
| `skeleton.ts` | the working form of a sign: `Limb`, a chain of nodes joined by lines or arcs (`b` is the bulge of each piece) |
| `style.ts` | the habits of a tradition: `styleFor(tool, rng)`, `inherit(parent, tool, rng)`, `plainStyle(tool)` |
| `settle.ts` | puts limbs in order: closes gaps, stands uprights up, evens out distances, matches mirror halves |
| `economy.ts` | what a sign costs the hand (`effort`) and all shortcuts open to it (`edits`), each with what it saves and what it loses |
| `tools.ts` | `asMadeWith`, `renderHints`; inside: `regular` (what the tool teaches the hand, copied on) and `dress` (slant, tails, loops, order of strokes; put on each time) |
| `wear.ts` | `SignList`, `evolve`; re-exports `modify`, `compose` (`derive.ts`) and `hand` (`hand.ts`) |
| `compare.ts` | `describe`, `distance`, `nearest` |

## For whoever builds scripts on this

`SignList` holds the signs of one script and is the thing to use; `evolve` is for a single sign.

```ts
const list = new SignList({ tool: 'reed-clay', style: styleFor('reed-clay', rng.fork('style')), year: born }, rng.fork('signs'));
list.add(id, pictogram('ox')!.glyph, year, frequency);          // a picture
list.add(id2, modify(list.shape(id, year), 'stroke', rng.fork('sign', id2), others), year, frequency);
list.add(id3, compose(list.shape(id, year), list.shape(id2, year)), year, frequency);
list.setTool('pen', year);  list.mirror(year);  list.retire(id, year);
const heir = list.heir('chisel', year, rng.fork('heir'));       // borrowers: their own list, style derived from this one
heir.add(newId, list.shape(id, year), year, frequency);
const data = list.close(lastYear);                              // plain data for the worker boundary
SignList.load(data).glyph(id, year, tool);                      // reading only; `hand(glyph, scribe, rng?)` on top
```

- **Tell the past in order.** `glyph(id, y)`, `shape(id, y)` and `advance(y)` work the whole list up to year `y`; after that `add`, `retire`,
  `setTool` and `mirror` for an earlier generation throw. The answers for a year do not depend on when or how often it was asked.
- `alike(id, year)` gives the signs of that year most easily taken for this one, for slips of the pen; `nearest(drawing, glyphs)` in
  `compare.ts` serves the player's search. Below 0.25 two drawings may be the same sign by two hands, below 0.35 readers confuse them.
- `shape` is the bare upright form: feed that, not `glyph`, to `modify`, `compose` and `add`. `glyph` has the slant, tails, wedge heads'
  order and so on; it is what a reader sees.
- `glyph(id, year, tool)` with another tool than the script's own gives the form for that material (a pen script on stone).
- `frequency` 0..1 decides how fast a sign wears and who gives way when two become alike. Below 0 a sign never changes and is only
  kept apart from.
- `modify` tries all places for the mark and takes one that keeps clear of `others`; pass the signs in use.
- The style's quarter turn (`turn`, `turnAfter`) happens by itself; `heir` lists never turn again.

Conventions: under the reed every stroke of two points is one wedge with its head at the first point, a `dot` below 0.13 is a corner
wedge. `outline(glyph, renderHints(tool).nib)` draws all tools alike. Knife, chisel and brush strokes come in the order they are made.

## Pictures that go on showing their thing

A clerk who draws a cow beside a figure knows what a cow looks like, so his cow does not wear down as a letter does. For such signs
`add(id, glyph, year, frequency, thing)` takes a last argument: the thing as it was drawn at first.

- They take a quarter of the shortcuts, stop at 1.8 times the strokes, and a form further than 0.2 from the thing is refused (`PICTURED` in `wear.ts`).
  The comparison is made with the thing drawn afresh with the same tool, not with the old form, because the tool changes much by itself.
- When a tool is taken up with which the old form no longer shows the thing, the thing is drawn anew (`faithful`).
- They are made slowly: a tool has 1.8 times its usual room (`SLOWLY` in `tools.ts`). `pictureWith(thing, tool, style, strict)` gives such a drawing.
- `picturesWith(tool)` in `shapes.ts` tells what they are made with. Beside the reed on clay it is the point: wedges cannot make a cow.
- `thing(id)` gives back what a sign has to show, so that borrowers start from it as well; `mirror` turns it with the rest.

## How a sign wears

1. The picture is read as limbs (a line that is the same from both ends is cut the same from both ends, so that its halves wear
   alike), made with the tool, and simplified until the tool has room for it.
2. Every 25 years each sign may take one shortcut. All shortcuts are rated by harm (share of a blurred picture that is lost, outline
   counted more than filling) per effort saved; the cheapest is tried first. It is refused when the new shape would be confused with
   another sign of the list.
3. What is left is put in order again (`regular`), the more strictly the older the tradition is.
4. Two signs that have come too close all the same: the rarer one gains a stroke or a dot.
5. Now and then nothing is saved but fashion moves a stroke. Once in its life a script may turn by a quarter.

Costs of 1000 years on the bundled code: 30 signs 0.15 to 0.3 s, 100 signs 0.35 to 0.7 s, 200 signs 0.9 to 1.5 s, 300 signs 1.4 to
2.1 s (chisel, reed, brush and knife are quick, point, pen and leaf slow). `describe` 0.03 ms, a pair of looks 1 µs, `hand`
0.04 ms, `asMadeWith` 0.5 ms. About 40 % of the wear goes into listing shortcuts (`edits`), 25 % into `regular`, 15 % into looks.

The size of a list decides how simple its signs become, as in life: after 1000 years a chiselled sign has 1.9 strokes in a list of 30,
2.7 in one of 100 and 3.2 in one of 300. A sign has six to eight shapes in that time. The closest pairs stay above 0.2.

Numbers to turn: `HALF_LIFE`, `LEAST`, `APART` in `wear.ts`, `ROOM`, `SPOT` in `tools.ts`, the harm of losing a part in `economy.ts`.

## Look at it

`npm run cli -- glyphs` with `--sheet`; `--evolve ox,sun [--tool pen] [--step 150]`; `--script chisel,pen [--ages 0,500,1000] [--size 80]`;
`--hands ox [--tool pen] [--year 700]`; all with `--seed x --cell 44 --out file`. Tool names may be cut short.

## Weak points

- `distance` counts directions. The knife tilts every level line, so the knife form of a chiselled sign is not always near its model,
  although the eye sees at once that they are the same. Compare forms made with the same tool.
- Signs keep the balance of the picture they came from; there is no rule that divides a brush sign into left and right halves, and
  no ligatures between neighbouring signs in a line.
- `compose` puts a sign inside another only when that one has room of its own; it never widens the frame.
