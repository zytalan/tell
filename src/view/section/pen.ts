/**
 * The hand that draws. Lines waver a little, the same way every time: the same drawing of the same trench is the same drawing.
 *
 * The wavering is a bend of the whole sheet and not a shake of every line for itself, so two lines that lie close together
 * bend together and never cross.
 */

/** Whatever takes the strokes: a `Path2D`, or a list in a test. */
export interface Sink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
}

/** A number in 0..1 that belongs to a place and a purpose. */
export function chance(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x9e37, 0x165667b1) ^ Math.imul((c | 0) + 0x7f4a, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Slow waves over the sheet, -1..1, one every so many pixels. */
function wave(x: number, y: number, salt: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [s, t] = [smooth(x - i), smooth(y - j)];
  const at = (a: number, b: number): number => 2 * chance(i + a, j + b, salt) - 1;
  return (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t;
}

/** Where the hand puts a point that a ruler would put at x, y. */
export function bend(x: number, y: number, much = 1): [number, number] {
  return [x + much * (0.9 * wave(x / 71, y / 53, 1) + 0.35 * wave(x / 17, y / 23, 2)), y + much * (1.25 * wave(x / 61, y / 83, 3) + 0.45 * wave(x / 13, y / 29, 4))];
}

/** A line through points, in steps short enough to waver. */
export function draw(to: Sink, points: readonly (readonly [number, number])[], much = 1, close = false): void {
  const all = close ? [...points, points[0]!] : points;
  all.forEach(([x, y], i) => {
    if (i === 0) {
      to.moveTo(...bend(x, y, much));
      return;
    }
    const [px, py] = all[i - 1]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 9));
    for (let k = 1; k <= steps; k++) to.lineTo(...bend(px + ((x - px) * k) / steps, py + ((y - py) * k) / steps, much));
  });
  if (close) to.closePath();
}

/** A short stroke without wavering: hatching, joints of bricks. */
export function tick(to: Sink, x0: number, y0: number, x1: number, y1: number): void {
  to.moveTo(x0, y0);
  to.lineTo(x1, y1);
}

/** With round ends a stroke of no length is a point of the pen. */
export function dot(to: Sink, x: number, y: number): void {
  to.moveTo(x, y);
  to.lineTo(x + 0.01, y);
}
