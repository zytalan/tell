# The object under the lamp: how the module works

Working notes of the authors of `src/view/tablet`. The order is in `docs/spec/tablet.md`, the contract (`ObjectSpec`, `Relief`) in
`src/view/tablet/types.ts`. Look at things with `npm run cli -- tablet` (below) or with `npx vite` and `/demo/tablet.html`.

## Where things are

| File | What it does |
| --- | --- |
| `body.ts` | shape of the unbroken object by support; `USUAL` sizes, tools and depths; `skinOf`: its surface before anyone wrote on it |
| `cut.ts` | what each tool does to the surface; the geometry of a press of the reed (`pressOf`, `presses`) |
| `weather.ts`, `ground.ts` | wear, scars, cracks; `wearAt` and `lossAt` say how much skin is gone where |
| `substance.ts`, `matter.ts`, `fabric.ts` | grain, patina, crusts and colour of each material |
| `breaks.ts` | the piece that is left: rough outline, slanting fracture face, crumbled rim |
| `sky.ts` | share of the open sky seen from each point (ambient occlusion) |
| `relief.ts` | `makeRelief`, puts all of the above in order |
| `shade.ts` | the light: every constant and formula that the two renderers share |
| `software.ts` | `plateOf`, `render`: the photograph on the CPU |
| `shader.ts`, `painter.ts`, `solid.ts` | the photograph on the graphics card; the mesh and the side wall for turning the object |
| `camera.ts`, `overlay.ts`, `renderer.ts` | view arithmetic; marks, scale and colour card; `ObjectView`, what hands do with it |
| `workshop.ts`, `worker.ts` | reliefs off the main thread |
| `copy.ts`, `contour.ts` | the hand copy, legibility, outlines |
| `sample.ts` | invented objects for demos and tests; never reaches a player |

## For whoever shows objects

```ts
const shop = new Workshop();                              // one for the whole game; computes on the spot where there are no workers
const plate = await shop.make(spec, 1024);                // Plate = relief + pyramids + mesh, handed over, not copied
const view = new ObjectView(canvas);                      // the canvas has its size from CSS and stands in a positioned element
view.show(plate);                                         // show(plate, true) keeps the view: same piece, another state
view.light(300, 14, true);                                // degrees clockwise from the top, degrees above the face, gently
view.preset('left'); view.mode = 'infrared'; view.scaleBar = true;
view.zoomTo({ x, y, w, h }); view.zoomTo();               // object millimetres; the whole piece
view.markOverlay('<rect .../>');                          // SVG in object millimetres, stays in register while the view moves
view.onpick = (x, y, twice) => {};  view.onchange = () => {};
handCopy(spec, { relief: plate.relief, scale: true });    // SVG string, ink is currentColor, each sign is <g data-mark="k">
legibility(spec, plate.relief);                           // per sign: shares of clear, doubtful and lost strokes
view.dispose(); shop.dispose();
```

- **Hands.** Pointer over the picture carries the lamp (`follow: 'drag'` if it should need a button). Drag turns the object up to 40°, with
  shift or the middle button it moves, the wheel comes closer to what is under the pointer. One finger is the lamp, two move and zoom.
  Arrows move the lamp, with shift they turn; `+ - 0` zoom, `L` holds the lamp. `idle = true` lets the lamp wander after five seconds.
- **At rest nothing is drawn.** While something moves a slow card draws fewer pixels, and the sharp picture follows when it stops.
- **Modes.** `photo`; `gloss` (shape alone under a glossy coat, the RTI view); `height`; `infrared` (soot and stains fade, carbon ink stays).
- Without WebGL2, or with `software: true`, the same picture comes from the CPU: coarse while moving, then refined row by row. It cannot tilt.
- After a lost context the picture comes back by itself. `prefers-reduced-motion` takes away easing and the wandering lamp.

## What keeps it honest

- Legibility is geometry. A sign is as readable as its strokes are deep against the ground beside them, in this light. Nothing is faded.
- The hand copy is **measured from the relief**, not drawn from the text: along each stroke that was made, how much depth (or ink) is left. A
  stroke counts as clear if it keeps 30% of its depth and stands out against the pits and scratches of its neighbourhood, which are measured in
  the same way on free ground. Where the ground has sunk below the floor of the stroke, nothing is seen.
- Pieces with the same `seed`, `width`, `height` and `marks` are one object. Their breaks fit: two halves put together give the whole back
  to within 1% of the area near the break. Their fracture faces slant, so one reaches under the other.
- Same spec, same bytes. Randomness by place and identity; the scratch memory in `field.ts` is cleared for every line.

## Costs

Node 22 on the shared four-core machine; Chrome is about the same.

| | |
| --- | --- |
| relief of a tablet, 70 signs, 1024 px | 0.55 to 0.65 s (spec: 0.4); 1400 px 1.2 s; a seal 0.15 s |
| pyramids and mesh | 0.1 s, in the worker |
| handing to the graphics card | 50 to 110 ms on the main thread |
| hand copy | 50 to 230 ms, 5 to 120 kB |
| CPU photograph 520 x 660 | 0.15 s |
| WebGL frame | not measured on real hardware: there is no card here. Up to 24 height samples and about 15 others per pixel. In SwiftShader 0.1 s for 420 x 540 |
| worker file | 69 kB |

The two renderers differ by 1.4 of 255 on average at the same lamp position.

## Command

`npm run cli -- tablet --support stela --wear 0.4 --light 300,14:0,90 --age 800 --copy` writes `out/tablet-stela.png` and `.svg`. `--age` takes real
signs, written with that tool for so many years, instead of the hand-made ones. `--mode`, `--scale` (mm per pixel) with `--at x,y`, `--broken`, `--tool`,
`--fabric`, `--max`, `--w`, `--h`, `--out`. `--sheet` puts eight supports under four lights, `--series` one piece at four ages.

## What is left

- The relief takes longer than ordered. `behave`, `weather` and `paint` run over the whole raster; tiling them over several workers would be the way.
- Closer than the raster allows (0.1 mm per pixel at 1024 px for a tablet) the surface goes soft. Ask for `max` 1400 or more for the piece on the desk.
- The side wall of a tilted piece is made up from its rim: right in colour and roughness, but the breaks have no detail below the face.
- A mark on a cylinder or vessel lies on the visible side only; turning by more than 40° is not possible, there is no back.
- The legibility measure knows where strokes were made. It says what can be seen, not what a reader would make of it.
