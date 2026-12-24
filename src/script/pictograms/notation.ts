/**
 * The shorthand in which the pictograms are written down.
 *
 * A drawing is a string of strokes separated by `|`, in writing order, on a grid of 100 to the height of the sign with y
 * pointing down. A stroke is a letter and its points:
 *
 *   l 10,20 30,40     straight pieces           L  the same, closed
 *   c 10,20 30,40     smooth curve              C  the same, closed
 *   o 50,50 20        circle; `20,12` ellipse
 *   a 50,50 20 180,360   arc of a circle or ellipse from one angle to another, 0 = right, 90 = down
 *   d 50,50 4         dot of that radius (3.5 when left out)
 *
 * `m` before the letter draws the stroke and its mirror image about the middle, `s` completes a stroke given only up to the
 * middle by its mirror image. A point with `!` is a corner in a curve.
 */
import { clamp, dcos, DEG, dsin } from '../../kernel/index.ts';
import { bounds, mapPoints } from '../draw.ts';
import type { Glyph, Stroke } from '../types.ts';

/** Half the size of the cut that stands for a corner, in grid units. */
const NICK = 0.4;

function points(words: string[]): number[] {
  const raw = words.map((w) => {
    const corner = w.endsWith('!');
    const [x, y] = (corner ? w.slice(0, -1) : w).split(',').map(Number);
    if (x === undefined || y === undefined || Number.isNaN(x) || Number.isNaN(y)) throw new Error(`Bad point ${w}`);
    return { x, y, corner };
  });
  const out: number[] = [];
  raw.forEach((p, i) => {
    if (!p.corner) return void out.push(p.x, p.y);
    for (const q of [raw[(i + raw.length - 1) % raw.length]!, raw[(i + 1) % raw.length]!]) {
      const dx = q.x - p.x, dy = q.y - p.y;
      const k = NICK / Math.max(1e-6, Math.sqrt(dx * dx + dy * dy));
      out.push(p.x + dx * k, p.y + dy * k);
    }
  });
  return out;
}

function oval(cx: number, cy: number, rx: number, ry: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 8; i++) out.push(cx + rx * dcos((i * 45 - 90) * DEG), cy + ry * dsin((i * 45 - 90) * DEG));
  return out;
}

function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): number[] {
  const n = clamp(Math.round(Math.abs(to - from) / 45), 2, 16);
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (from + ((to - from) * i) / n) * DEG;
    out.push(cx + rx * dcos(a), cy + ry * dsin(a));
  }
  return out;
}

const flip = (pts: number[]): number[] => pts.map((v, i) => (i % 2 === 0 ? 100 - v : v));

function backwards(pts: number[]): number[] {
  const out: number[] = [];
  for (let i = pts.length - 2; i >= 0; i -= 2) out.push(pts[i]!, pts[i + 1]!);
  return out;
}

function strokes(text: string): Stroke[] {
  const words = text.trim().split(/\s+/);
  let head = words[0]!;
  let way = '';
  if (head.length === 2) {
    way = head[0]!;
    head = head[1]!;
  }
  const args = words.slice(1);
  const pair = (w: string): [number, number] => {
    const [a, b] = w.split(',').map(Number);
    return [a!, b ?? a!];
  };
  let one: Stroke;
  if (head === 'd') {
    one = { pts: points(args.slice(0, 1)), curve: false, dot: Number(args[1] ?? 3.5) };
  } else if (head === 'o') {
    one = { pts: oval(...pair(args[0]!), ...pair(args[1]!)), curve: true, closed: true };
  } else if (head === 'a') {
    one = { pts: arc(...pair(args[0]!), ...pair(args[1]!), ...pair(args[2]!)), curve: true };
  } else if (/^[lcLC]$/.test(head)) {
    one = { pts: points(args), curve: head === 'c' || head === 'C' };
    if (head === 'L' || head === 'C') one.closed = true;
  } else throw new Error(`Unknown stroke '${text}'`);
  if (way === '') return [one];
  if (way === 'm') return [one, { ...one, pts: flip(one.pts) }];
  if (way !== 's') throw new Error(`Unknown stroke '${text}'`);
  // The middle point is shared; a closed shape shares its first point too.
  const other = backwards(flip(one.pts));
  const near = (i: number): boolean => Math.abs(one.pts[i]! - 50) < 1;
  let rest = near(one.pts.length - 2) ? other.slice(2) : other;
  if (one.closed && near(0)) rest = rest.slice(0, -2);
  return [{ ...one, pts: one.pts.concat(rest) }];
}

/** Read a drawing. The box is trimmed to the ink from left to right; the height is kept as drawn. */
export function sketch(text: string): Glyph {
  const all = text.split('|').flatMap(strokes);
  for (const s of all) {
    s.pts = s.pts.map((v) => v / 100);
    if (s.dot !== undefined) s.dot /= 100;
  }
  const raw: Glyph = { width: 1, strokes: all };
  const b = bounds(raw);
  const ink = b.x1 - b.x0;
  const margin = Math.min(0.05, Math.max(0, (1 - ink) / 2));
  return mapPoints(raw, (x, y) => [x - b.x0 + margin, y], ink + 2 * margin);
}

/** `{ sun: ['a disc with rays', 'o 50,50 20 | ...', ...variants] }` to drawings. */
export function drawings(table: Record<string, readonly [note: string, drawing: string, ...variants: string[]]>) {
  const out: Record<string, { glyph: Glyph; note: string; variants?: Glyph[] }> = {};
  for (const [name, [note, drawing, ...variants]] of Object.entries(table)) {
    try {
      out[name] = { glyph: sketch(drawing), note };
      if (variants.length > 0) out[name].variants = variants.map(sketch);
    } catch (e) {
      throw new Error(`Pictogram '${name}': ${(e as Error).message}`);
    }
  }
  return out;
}
