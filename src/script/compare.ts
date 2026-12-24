/**
 * How alike two signs look.
 *
 * The eye does not compare lines but where, roughly, there is ink and which way it runs. A `Look` keeps just that: four
 * coarse, blurred pictures of a sign, one for each direction (level, falling, upright, rising). Blurring makes it forgive a
 * shaky hand; the directions keep a cross apart from a lozenge although both blacken the middle of the box.
 *
 * Describing a sign takes a few dozen microseconds, comparing two looks less than one.
 */
import { clamp01 } from '../kernel/index.ts';
import { bounds, flatten } from './draw.ts';
import type { Glyph } from './types.ts';

const SIDE = 11;
const CELLS = SIDE * SIDE;

export interface Look {
  /** Square roots of the shares of ink by direction and place. The product of two looks is 1 for equal ones. */
  readonly field: Float32Array;
  /** Length of all lines when the sign is drawn as large as its box allows. */
  readonly ink: number;
  /** The same summed up in nine larger fields: tells quickly that two looks cannot be close. */
  readonly rough: Float32Array;
}

/** Which of the nine larger fields a cell lies in: the box cut into thirds both ways. */
const PLOT = Uint8Array.from({ length: CELLS }, (_, i) => {
  const third = (v: number): number => (v < 4 ? 0 : v < 7 ? 1 : 2);
  return third(Math.floor(i / SIDE)) * 3 + third(i % SIDE);
});

/** A drop of ink of a given direction, spread over the four nearest cells. */
function drop(field: Float32Array, x: number, y: number, w0: number, w1: number, w2: number, w3: number): void {
  const gx = x * SIDE - 0.5, gy = y * SIDE - 0.5;
  const i = Math.floor(gx), j = Math.floor(gy);
  const fx = gx - i, fy = gy - j;
  for (let b = 0; b < 2; b++) {
    const v = j + b;
    if (v < 0 || v >= SIDE) continue;
    const py = b === 0 ? 1 - fy : fy;
    for (let a = 0; a < 2; a++) {
      const u = i + a;
      if (u < 0 || u >= SIDE) continue;
      const p = py * (a === 0 ? 1 - fx : fx);
      const k = v * SIDE + u;
      field[k] = field[k]! + p * w0;
      field[k + CELLS] = field[k + CELLS]! + p * w1;
      field[k + 2 * CELLS] = field[k + 2 * CELLS]! + p * w2;
      field[k + 3 * CELLS] = field[k + 3 * CELLS]! + p * w3;
    }
  }
}

/** One pass of the weights 1 2 1 along lines of cells `step` apart. */
function blur(field: Float32Array, at: number, step: number, next: number): void {
  for (let line = 0; line < SIDE; line++) {
    let k = at + line * next;
    let before = 0;
    let here = field[k]!;
    for (let i = 0; i < SIDE; i++, k += step) {
      const after = i + 1 < SIDE ? field[k + step]! : 0;
      field[k] = (before + 2 * here + after) / 4;
      before = here;
      here = after;
    }
  }
}

/** What the eye keeps of a sign. Place and size do not matter, proportions do. */
export function describe(glyph: Glyph): Look {
  const field = new Float32Array(4 * CELLS);
  const b = bounds(glyph);
  const size = Math.max(b.x1 - b.x0, b.y1 - b.y0, 0.3);
  const s = 0.8 / size;
  const ox = 0.5 - ((b.x0 + b.x1) / 2) * s, oy = 0.5 - ((b.y0 + b.y1) / 2) * s;
  let ink = 0;
  for (const stroke of glyph.strokes) {
    if (stroke.dot !== undefined) {
      const w = 3 * stroke.dot * s;
      ink += w;
      drop(field, stroke.pts[0]! * s + ox, stroke.pts[1]! * s + oy, w / 4, w / 4, w / 4, w / 4);
      continue;
    }
    const p = flatten(stroke, 0.03);
    for (let i = 2; i < p.length; i += 2) {
      const x0 = p[i - 2]! * s + ox, y0 = p[i - 1]! * s + oy;
      const dx = p[i]! * s + ox - x0, dy = p[i + 1]! * s + oy - y0;
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-10) continue;
      const l = Math.sqrt(l2);
      ink += l;
      // Sine and cosine of twice the angle: opposite ways along a line are the same direction.
      const c = (dx * dx - dy * dy) / l2, d = (2 * dx * dy) / l2;
      const n = Math.ceil(l / 0.05);
      const w = l / n;
      const level = c > 0 ? c * c * w : 0, upright = c < 0 ? c * c * w : 0;
      const falling = d > 0 ? d * d * w : 0, rising = d < 0 ? d * d * w : 0;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        drop(field, x0 + dx * t, y0 + dy * t, level, falling, upright, rising);
      }
    }
  }
  let total = 0;
  for (let c = 0; c < 4; c++) {
    for (let pass = 0; pass < 2; pass++) {
      blur(field, c * CELLS, 1, SIDE);
      blur(field, c * CELLS, SIDE, 1);
    }
  }
  for (let i = 0; i < field.length; i++) total += field[i]!;
  const rough = new Float32Array(36);
  if (total > 0)
    for (let i = 0; i < field.length; i++) {
      const share = field[i]! / total;
      const k = Math.floor(i / CELLS) * 9 + PLOT[i % CELLS]!;
      field[i] = Math.sqrt(share);
      rough[k] = rough[k]! + share;
    }
  return { field, ink, rough: rough.map(Math.sqrt) };
}

const isLook = (g: Glyph | Look): g is Look => 'field' in g;

/**
 * 0 for the same drawing, 1 for drawings with nothing in common. The same sign by two hands is at 0.1 to 0.25, signs that
 * readers take for one another are below 0.35, unrelated signs mostly above 0.5. Whoever only cares for distances below
 * `limit` gets a quick answer, somewhere above it, for everything else.
 */
export function distance(a: Glyph | Look, b: Glyph | Look, limit = 1): number {
  const p = isLook(a) ? a : describe(a);
  const q = isLook(b) ? b : describe(b);
  // Much ink against little is a difference in itself: a cross is not a cross in a hatched box.
  const lack = 1 - Math.min(p.ink, q.ink) / Math.max(p.ink, q.ink, 1e-6);
  const extra = 0.12 * lack * lack;
  const f = p.field, g = q.field;
  if (limit < 1) {
    // Within a field two looks can agree no better than if their ink lay in the same cells.
    let most = 0;
    for (let i = 0; i < 36; i++) most += p.rough[i]! * q.rough[i]!;
    const least = 1 - most + extra;
    if (least > limit * limit) return clamp01(Math.sqrt(least));
  }
  let same = 0;
  for (let i = 0; i < f.length; i++) same += f[i]! * g[i]!;
  return clamp01(Math.sqrt(Math.max(0, 1 - same) + extra));
}

/** The nearest drawings to `query`, best first: indices into `list` with their distances. */
export function nearest(query: Glyph | Look, list: readonly (Glyph | Look)[], most = 10): { index: number; distance: number }[] {
  const q = isLook(query) ? query : describe(query);
  return list
    .map((g, index) => ({ index, distance: distance(q, g) }))
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
    .slice(0, most);
}
