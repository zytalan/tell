# Spec: the object under the light

Folder `src/view/tablet`. Input: outlines and `Glyph`s (`src/script/types.ts`), object kinds (`Support` in `src/text/types.ts`), wear and scars as in `Find` (`src/ruin/types.ts`). Demo page `demo/tablet.html` with `demo/tablet.ts` (served by vite). Tests `test/tablet.test.ts` for the pure parts.

The most beautiful thing in the game: a real-looking inscribed object on black, lit by a lamp the player moves by hand. Worn signs are invisible in frontal light and appear when the light rakes across the surface from the side. This is how epigraphists actually work, and it must actually work
here: legibility has to come out of the physics of the height field, not out of an opacity value.

## Height field (`relief.ts`, pure, deterministic, runs in a worker)

`makeRelief(spec: ObjectSpec): Relief` where

```ts
interface ObjectSpec {
  support: Support; seed: string;
  /** Size in millimetres. */
  width: number; height: number;
  /** Outline of the piece in object coordinates 0..1 (broken edges included). */
  outline: number[];
  /** Signs with position (mm), size (mm), rotation, tool and depth. */
  marks: { glyph: Glyph; x: number; y: number; size: number; angle: number; tool: Tool; depth: number }[];
  wear: number; scars: Find['scars'];
  /** Drawn guide lines, seal impressions, column rulings. */
  rules?: { x0: number; y0: number; x1: number; y1: number; depth: number }[];
}
interface Relief { w: number; h: number; mmPerPixel: number; height: Float32Array; mask: Uint8Array; albedo: Uint8Array /* rgb */; roughness: Uint8Array; ink: Uint8Array }
```

- Body shape by support: pillow-shaped tablets with thumb-rounded edges and curvature, cylinders and potsherds with convex curvature and throwing marks, stelae with tooled flat faces, rock, bronze with patina and pitting, lead sheets with folds, bone cracks, wood grain, papyrus fibre in two directions with ink instead of relief, seals.
- Tools cut differently: `reed-clay` wedges are tetrahedral impressions with a deep head and a thin tail, with a slight raised lip where clay was displaced; `point-clay` has rounded furrows with burrs; `chisel` is a V-groove with slightly irregular walls and serifs; `knife-wood` is a narrow V; `pen` and `brush` leave ink in `ink`/`albedo`, no relief; `leaf-stylus` is a hairline
  rubbed with soot.
- Wear is a process on the height field, not a fade: diffusion plus rounding of edges, pitting, salt flakes, cracks along stress lines, spalled edges at breaks, root marks, chisel erasure (a rough sunken patch in which deep strokes may survive as ghosts), burning (reddened or blackened colour, vitrified spots), encrustation. Broken edges show the coarse core of the clay.
- Resolution about 4 to 8 px per mm for tablets, up to 1600 x 1600; build time under 400 ms for a typical tablet of 80 signs at 1024 px.

## Renderer (`renderer.ts`, WebGL2)

Normals from the height field; one directional or near point light with adjustable azimuth and *low elevation*, soft self-shadowing by marching the height field (this is what makes raking light read), weak cool fill, subtle specular by material, ambient occlusion from the field (precomputed), black velvet background, optional scale bar with centimetre ticks and
a small colour card as on museum photographs. Interactions: pointer moves the lamp (its position shown as a small, unobtrusive glow or arc at the rim), wheel and pinch zoom, drag with a modifier or two fingers pans, optional slow turn of the light by itself when idle. Presets: *frontal*, *raking left*, *raking top*, *specular enhancement* and *height map* as in reflectance transformation
imaging. API:

```ts
class ObjectView { constructor(canvas: HTMLCanvasElement); show(relief: Relief): void; light(azimuth: number, elevation: number): void; zoomTo(rect); markOverlay(svg?: ...); project(xmm, ymm): [number, number]; unproject(px, py): [number, number]; snapshot(): ImageBitmap | ...; dispose(): void }
```

Must run at 60 fps at 1200 x 900 on an integrated GPU: keep the shader to about 24 height samples per pixel, and render only when something changes. If WebGL2 is missing, fall back to a CPU renderer of the same look at lower resolution (`software.ts`), which is also what tools and tests use to make images in Node.

## Hand copy (`copy.ts`)

The line drawing an epigrapher publishes: outline, signs as clean ink shapes (wedges as small triangles with tails), hatching for destroyed areas, dotted lines for doubtful traces. Produces SVG as a string from the same `ObjectSpec`.

## Look at it

`npm run cli -- tablet --seed x --support tablet --light 200,12` renders with the software renderer to PNG. Invent sample content from a few hand-made glyphs (or from `src/script/pictograms.ts` once it exists; another author is writing it now). Produce a contact sheet: eight supports by four light settings, and one tablet at wear 0, 0.3, 0.6, 0.9 under frontal and raking light: at wear 0.6 frontal
must be nearly unreadable and raking readable. Then open the demo page in headless Chrome (`/usr/bin/google-chrome`, playwright is available globally; use `--use-gl=angle --use-angle=swiftshader`) and check that WebGL output matches in character. Read every image and keep going until you would believe the photograph.
