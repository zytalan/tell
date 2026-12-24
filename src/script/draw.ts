/**
 * Geometry of drawings: curves, boxes, the outline of an inked or cut stroke, coarse rasters.
 *
 * Everything works in the units of a glyph: the box is 1 high, y points down.
 */
import { clamp, dcos, dsin, HALF_PI, lerp, PI, TAU } from '../kernel/index.ts';
import type { Glyph, Stroke } from './types.ts';

/** Clear space left and right of the ink inside a glyph's width. */
export const MARGIN = 0.05;

// ---------------------------------------------------------------------------------------------------------------
// Curves
// ---------------------------------------------------------------------------------------------------------------

/**
 * The cubic pieces of a stroke's centripetal Catmull-Rom curve, eight numbers each. At an open end the curve goes on
 * bending the way it did, so that three points make a fair arc. Two points closer than a hair make a corner.
 */
export function beziers(stroke: Stroke): number[] {
  const p = stroke.pts;
  const n = p.length >> 1;
  const closed = stroke.closed === true && n > 2;
  const pieces = closed ? n : n - 1;
  const out: number[] = [];
  if (pieces < 1) return out;
  // Root of each chord: the parameter step of the centripetal curve.
  const d = new Array<number>(pieces);
  for (let i = 0; i < pieces; i++) {
    const j = ((i + 1) % n) * 2;
    const dx = p[j]! - p[i * 2]!;
    const dy = p[j + 1]! - p[i * 2 + 1]!;
    d[i] = Math.sqrt(Math.sqrt(dx * dx + dy * dy)) + 1e-9;
  }
  const mx = new Array<number>(n).fill(0);
  const my = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) continue;
    const a = ((i + n - 1) % n) * 2;
    const b = i * 2;
    const c = ((i + 1) % n) * 2;
    const da = d[(i + pieces - 1) % pieces]!;
    const db = d[i]!;
    mx[i] = (p[b]! - p[a]!) / da - (p[c]! - p[a]!) / (da + db) + (p[c]! - p[b]!) / db;
    my[i] = (p[b + 1]! - p[a + 1]!) / da - (p[c + 1]! - p[a + 1]!) / (da + db) + (p[c + 1]! - p[b + 1]!) / db;
  }
  if (!closed) {
    const e = n - 1;
    const only = n === 2 ? 1 : 2;
    mx[0] = (only * (p[2]! - p[0]!)) / d[0]! - (n === 2 ? 0 : mx[1]!);
    my[0] = (only * (p[3]! - p[1]!)) / d[0]! - (n === 2 ? 0 : my[1]!);
    mx[e] = (only * (p[e * 2]! - p[e * 2 - 2]!)) / d[e - 1]! - (n === 2 ? 0 : mx[e - 1]!);
    my[e] = (only * (p[e * 2 + 1]! - p[e * 2 - 1]!)) / d[e - 1]! - (n === 2 ? 0 : my[e - 1]!);
  }
  for (let i = 0; i < pieces; i++) {
    const j = (i + 1) % n;
    const k = d[i]! / 3;
    const x0 = p[i * 2]!;
    const y0 = p[i * 2 + 1]!;
    const x3 = p[j * 2]!;
    const y3 = p[j * 2 + 1]!;
    out.push(x0, y0, x0 + mx[i]! * k, y0 + my[i]! * k, x3 - mx[j]! * k, y3 - my[j]! * k, x3, y3);
  }
  return out;
}

function circle(cx: number, cy: number, r: number, tolerance: number): number[] {
  // Sagitta of one side of the polygon is r (1 - cos(pi / n)), about r * 5 / n^2.
  const n = clamp(Math.ceil(Math.sqrt((5 * r) / tolerance)), 8, 48);
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (TAU * (i % n)) / n;
    out.push(cx + r * dcos(a), cy + r * dsin(a));
  }
  return out;
}

/** A stroke as a chain of straight pieces that strays from it by no more than `tolerance`. Closed shapes return to their first point. */
export function flatten(stroke: Stroke, tolerance = 0.004): number[] {
  const p = stroke.pts;
  if (stroke.dot !== undefined) return circle(p[0]!, p[1]!, stroke.dot, tolerance);
  if (!stroke.curve || p.length < 6) {
    const out = p.slice();
    if (stroke.closed && p.length >= 6) out.push(p[0]!, p[1]!);
    return out;
  }
  const b = beziers(stroke);
  const out = [b[0]!, b[1]!];
  for (let i = 0; i < b.length; i += 8) {
    const x0 = b[i]!, y0 = b[i + 1]!, x1 = b[i + 2]!, y1 = b[i + 3]!;
    const x2 = b[i + 4]!, y2 = b[i + 5]!, x3 = b[i + 6]!, y3 = b[i + 7]!;
    const ax = x0 - 2 * x1 + x2, ay = y0 - 2 * y1 + y2;
    const bx = x1 - 2 * x2 + x3, by = y1 - 2 * y2 + y3;
    const bend = Math.sqrt(Math.max(ax * ax + ay * ay, bx * bx + by * by));
    const n = clamp(Math.ceil(Math.sqrt((0.75 * bend) / tolerance)), 1, 40);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const s = 1 - t;
      const c0 = s * s * s, c1 = 3 * s * s * t, c2 = 3 * s * t * t, c3 = t * t * t;
      out.push(c0 * x0 + c1 * x1 + c2 * x2 + c3 * x3, c0 * y0 + c1 * y1 + c2 * y2 + c3 * y3);
    }
  }
  return out;
}

export function lengthOf(line: ArrayLike<number>): number {
  let s = 0;
  for (let i = 2; i < line.length; i += 2) {
    const dx = line[i]! - line[i - 2]!;
    const dy = line[i + 1]! - line[i - 1]!;
    s += Math.sqrt(dx * dx + dy * dy);
  }
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// SVG
// ---------------------------------------------------------------------------------------------------------------

const show = (v: number): string => String(Math.round(v * 100) / 100 + 0);

/**
 * SVG path data of the centre lines, for `fill="none"` with round caps and joins. Dots become small circles that a pen of
 * about `pen` sign heights fills.
 */
export function toPath(glyph: Glyph, size: number, pen = 0.05): string {
  const out: string[] = [];
  const at = (x: number, y: number): string => `${show(x * size)} ${show(y * size)}`;
  for (const s of glyph.strokes) {
    const p = s.pts;
    if (s.dot !== undefined) {
      const r = Math.max(0.004, s.dot - pen / 2);
      const a = `${show(r * size)} ${show(r * size)} 0 1 0`;
      out.push(`M${at(p[0]! - r, p[1]!)}A${a} ${at(p[0]! + r, p[1]!)}A${a} ${at(p[0]! - r, p[1]!)}Z`);
      continue;
    }
    if (p.length < 4) continue;
    let d = `M${at(p[0]!, p[1]!)}`;
    if (s.curve && p.length >= 6) {
      const b = beziers(s);
      for (let i = 0; i < b.length; i += 8)
        d += `C${at(b[i + 2]!, b[i + 3]!)} ${at(b[i + 4]!, b[i + 5]!)} ${at(b[i + 6]!, b[i + 7]!)}`;
    } else for (let i = 2; i < p.length; i += 2) d += `L${at(p[i]!, p[i + 1]!)}`;
    out.push(s.closed ? d + 'Z' : d);
  }
  return out.join('');
}

/** SVG path data for polygons as returned by `outline`, to be filled with the nonzero rule. */
export function polygonsToPath(polygons: readonly number[][], size: number): string {
  let d = '';
  for (const p of polygons) {
    for (let i = 0; i < p.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${show(p[i]! * size)} ${show(p[i + 1]! * size)}`;
    d += 'Z';
  }
  return d;
}

// ---------------------------------------------------------------------------------------------------------------
// Boxes
// ---------------------------------------------------------------------------------------------------------------

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Extent of the centre lines (and of dots). An empty glyph gives a point in the middle of its box. */
export function bounds(glyph: Glyph): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of glyph.strokes) {
    const r = s.dot ?? 0;
    const p = s.dot === undefined && s.curve ? flatten(s, 0.01) : s.pts;
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]! - r);
      x1 = Math.max(x1, p[i]! + r);
      y0 = Math.min(y0, p[i + 1]! - r);
      y1 = Math.max(y1, p[i + 1]! + r);
    }
  }
  if (x0 > x1) return { x0: glyph.width / 2, y0: 0.5, x1: glyph.width / 2, y1: 0.5 };
  return { x0, y0, x1, y1 };
}

/** The same drawing with every point moved by `f`. `grow` scales the radii of dots. */
export function mapPoints(glyph: Glyph, f: (x: number, y: number) => [number, number], width: number, grow = 1): Glyph {
  return {
    width,
    strokes: glyph.strokes.map((s) => {
      const pts = new Array<number>(s.pts.length);
      for (let i = 0; i < pts.length; i += 2) {
        const q = f(s.pts[i]!, s.pts[i + 1]!);
        pts[i] = q[0];
        pts[i + 1] = q[1];
      }
      const t: Stroke = { ...s, pts };
      if (s.dot !== undefined) t.dot = s.dot * grow;
      return t;
    }),
  };
}

export interface Transform {
  /** Radians, clockwise as seen (y points down). */
  rotate?: number;
  scale?: number | [number, number];
  translate?: [number, number];
  /** Slant: how far the top moves to the right per unit of height. */
  skew?: number;
  /** Left and right swapped. */
  mirror?: boolean;
}

/** Applied about the middle of the box in the order mirror, scale, skew, rotate, translate. The box's width follows. */
export function transform(glyph: Glyph, t: Transform): Glyph {
  const [sx, sy] = typeof t.scale === 'number' ? [t.scale, t.scale] : (t.scale ?? [1, 1]);
  const a = t.rotate ?? 0;
  // Exact for quarter turns, which are the common case.
  const quarter = Math.round(a / HALF_PI);
  const exact = Math.abs(a - quarter * HALF_PI) < 1e-9;
  const c = exact ? [1, 0, -1, 0][((quarter % 4) + 4) % 4]! : dcos(a);
  const s = exact ? [0, 1, 0, -1][((quarter % 4) + 4) % 4]! : dsin(a);
  const cx = glyph.width / 2;
  const width = Math.abs(c) * glyph.width * Math.abs(sx) + Math.abs(s) * Math.abs(sy);
  const [tx, ty] = t.translate ?? [0, 0];
  const skew = t.skew ?? 0;
  const flip = t.mirror ? -1 : 1;
  return mapPoints(
    glyph,
    (px, py) => {
      let x = (px - cx) * flip * sx;
      const y = (py - 0.5) * sy;
      x -= y * skew;
      return [width / 2 + x * c - y * s + tx, 0.5 + x * s + y * c + ty];
    },
    width,
    Math.sqrt(Math.abs(sx * sy)),
  );
}

/** Set the width so that the ink sits between equal margins. */
export function trimWidth(glyph: Glyph): Glyph {
  const b = bounds(glyph);
  const dx = MARGIN - b.x0;
  const width = b.x1 - b.x0 + 2 * MARGIN;
  return mapPoints(glyph, (x, y) => [x + dx, y], width);
}

/**
 * Fill the height of the box. Very flat and very tall drawings are drawn towards the common proportions a little, and
 * something as small as a dot is not blown up to a disc.
 */
export function normalise(glyph: Glyph): Glyph {
  const b = bounds(glyph);
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const room = 1 - 2 * MARGIN;
  if (w < 1e-6 && h < 1e-6) return trimWidth(glyph);
  const s = Math.min(room / Math.max(h, 1e-6), 1.15 / Math.max(w, 1e-6), 2.2);
  let sy = s;
  const flat = w / Math.max(h, 1e-6);
  if (flat > 1.6 && h > 0.12) sy = Math.min(s * Math.sqrt(flat / 1.6), (s * room) / Math.max(h * s, 1e-6));
  const grow = Math.sqrt(s * sy);
  const midY = (b.y0 + b.y1) / 2;
  return mapPoints(glyph, (x, y) => [(x - b.x0) * s + MARGIN, 0.5 + (y - midY) * sy], w * s + 2 * MARGIN, grow);
}

// ---------------------------------------------------------------------------------------------------------------
// The inked shape
// ---------------------------------------------------------------------------------------------------------------

/** The working end of a tool. Sizes are in sign heights. */
export interface Nib {
  shape:
    | 'round' // a point: even line, round ends
    | 'broad' // a cut reed held at a fixed angle: thick and thin by direction
    | 'brush' // pressed and lifted: thick and thin along the stroke
    | 'wedge' // the corner of a stylus: a head and a tail
    | 'blade' // a knife: two cuts that meet in points
    | 'chisel'; // a groove of even width that flares at its ends
  /** Thickness where the stroke is thickest (for a wedge, of the tail where it leaves the head). */
  width: number;
  /** Thickness where it is thinnest. */
  thin: number;
  /** Direction of the broad edge in radians, 0 = level. */
  angle: number;
  /** Size of wedge heads and of the flare at the ends of a cut. */
  head: number;
}

interface Line {
  /** Points of an open run without sharp corners. */
  p: number[];
  /** Whether the run begins or ends in the open and not at a corner of the same stroke. */
  freeStart: boolean;
  freeEnd: boolean;
}

/** Cut a chain at its corners, and wherever it has turned so far that its outline could overlap itself. */
function runs(line: number[], closed: boolean, corner = 0.6, most = 2.4): Line[] {
  const p: number[] = [];
  for (let i = 0; i < line.length; i += 2) {
    const k = p.length;
    if (k >= 2 && Math.abs(line[i]! - p[k - 2]!) + Math.abs(line[i + 1]! - p[k - 1]!) < 1e-4) continue;
    p.push(line[i]!, line[i + 1]!);
  }
  const n = p.length >> 1;
  if (n < 2) return n === 1 ? [{ p: [p[0]!, p[1]!, p[0]! + 1e-3, p[1]!], freeStart: true, freeEnd: true }] : [];
  const out: Line[] = [];
  let from = 0;
  let turned = 0;
  for (let i = 1; i < n; i++) {
    let cut = i === n - 1;
    if (!cut) {
      const ax = p[i * 2]! - p[i * 2 - 2]!, ay = p[i * 2 + 1]! - p[i * 2 - 1]!;
      const bx = p[i * 2 + 2]! - p[i * 2]!, by = p[i * 2 + 3]! - p[i * 2 + 1]!;
      const la = Math.sqrt(ax * ax + ay * ay), lb = Math.sqrt(bx * bx + by * by);
      const cos = (ax * bx + ay * by) / (la * lb);
      const sin = (ax * by - ay * bx) / (la * lb);
      // Small-angle estimate is enough to add up; a true corner is recognised by its cosine.
      const turn = cos > 0.5 ? Math.abs(sin) : cos > 0 ? 1.2 : 2;
      turned += turn;
      if (turn > corner || turned > most) cut = true;
    }
    if (cut) {
      out.push({ p: p.slice(from * 2, i * 2 + 2), freeStart: !closed && from === 0, freeEnd: !closed && i === n - 1 });
      from = i;
      turned = 0;
    }
  }
  return out;
}

/** Polygon around a run, given half the thickness at each share of its length and in each direction. */
function sweep(p: number[], half: (t: number, nx: number, ny: number) => number, roundStart: boolean, roundEnd: boolean): number[] {
  const n = p.length >> 1;
  const total = Math.max(1e-9, lengthOf(p));
  const left: number[] = [];
  const right: number[] = [];
  let run = 0;
  let nx = 0, ny = 0;
  let first = [0, 0], h0 = 0, h1 = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 2;
    const b = Math.min(n - 1, i + 1) * 2;
    const dx = p[b]! - p[a]!, dy = p[b + 1]! - p[a + 1]!;
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    nx = -dy / l;
    ny = dx / l;
    if (i > 0) {
      const ex = p[i * 2]! - p[i * 2 - 2]!, ey = p[i * 2 + 1]! - p[i * 2 - 1]!;
      run += Math.sqrt(ex * ex + ey * ey);
    } else first = [nx, ny];
    const h = half(run / total, nx, ny);
    if (i === 0) h0 = h;
    h1 = h;
    left.push(p[i * 2]! + nx * h, p[i * 2 + 1]! + ny * h);
    right.push(p[i * 2]! - nx * h, p[i * 2 + 1]! - ny * h);
  }
  const out = left.slice();
  const cap = (x: number, y: number, ax: number, ay: number, h: number): void => {
    // Half turn from the left side round to the right side.
    for (let k = 1; k < 6; k++) {
      const c = dcos((PI * k) / 6), s = dsin((PI * k) / 6);
      out.push(x + (ax * c + ay * s) * h, y + (ay * c - ax * s) * h);
    }
  };
  if (roundEnd) cap(p[n * 2 - 2]!, p[n * 2 - 1]!, nx, ny, h1);
  for (let i = n - 1; i >= 0; i--) out.push(right[i * 2]!, right[i * 2 + 1]!);
  if (roundStart) cap(p[0]!, p[1]!, -first[0]!, -first[1]!, h0);
  return out;
}

/** Thickness along a brush stroke, by the direction it goes in: [share of the length, thickness] pairs. */
const BRUSH: Record<'across' | 'down' | 'left' | 'right' | 'up' | 'short', readonly (readonly [number, number])[]> = {
  across: [[0, 0.62], [0.08, 0.82], [0.3, 0.52], [0.7, 0.52], [0.92, 0.95], [1, 0.7]],
  down: [[0, 0.75], [0.08, 1], [0.35, 0.78], [0.8, 0.82], [0.95, 0.9], [1, 0.55]],
  left: [[0, 0.8], [0.12, 1], [0.5, 0.72], [1, 0.1]],
  right: [[0, 0.3], [0.35, 0.62], [0.78, 1.15], [1, 0.12]],
  up: [[0, 0.95], [0.3, 0.6], [1, 0.12]],
  short: [[0, 0.25], [0.6, 1.1], [1, 0.75]],
};

function along(profile: readonly (readonly [number, number])[], t: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [t1, w1] = profile[i]!;
    if (t <= t1) {
      const [t0, w0] = profile[i - 1]!;
      const u = clamp((t - t0) / (t1 - t0), 0, 1);
      return lerp(w0, w1, u * u * (3 - 2 * u));
    }
  }
  return profile[profile.length - 1]![1];
}

/** Put points on a run closely enough for the thickness to vary smoothly. */
function dense(p: number[], step: number): number[] {
  const out = [p[0]!, p[1]!];
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i]! - p[i - 2]!, dy = p[i + 1]! - p[i - 1]!;
    const n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / step));
    for (let k = 1; k <= n; k++) out.push(p[i - 2]! + (dx * k) / n, p[i - 1]! + (dy * k) / n);
  }
  return out;
}

/** One impression of a stylus corner: a triangular head with hollow flanks, drawn out into a tail. */
function wedge(x0: number, y0: number, x1: number, y1: number, nib: Nib, w: number): number[] {
  const dx = x1 - x0, dy = y1 - y0;
  const l = Math.sqrt(dx * dx + dy * dy);
  const ux = l > 1e-6 ? dx / l : 1, uy = l > 1e-6 ? dy / l : 0;
  const vx = -uy, vy = ux;
  const h = (nib.head * w) / 2;
  const at = (a: number, b: number): [number, number] => [x0 + ux * a + vx * b, y0 + uy * a + vy * b];
  const side = (list: [number, number][]): number[] => {
    const out: number[] = [];
    for (const [a, b] of list) out.push(...at(a, b));
    for (let i = list.length - 1; i >= 0; i--) out.push(...at(list[i]![0], -list[i]![1]));
    return out;
  };
  if (l < nib.head * 1.15) {
    // A corner wedge: the stylus barely tilted, all head and no tail, hollow at the back.
    const k = nib.head * w;
    return [...at(-0.12 * k, 0), ...at(0.62 * k, 0.72 * k), ...at(0.86 * k, 0.62 * k), ...at(0.5 * k, 0), ...at(0.86 * k, -0.62 * k), ...at(0.62 * k, -0.72 * k)];
  }
  const deep = h * 1.75;
  return side([
    [-0.12 * h, h],
    [deep * 0.28, h * 0.58],
    [deep * 0.62, h * 0.32],
    [deep, (nib.width * w) / 2],
    [l, (nib.thin * w) / 2],
  ]);
}

/**
 * Closed polygons (x, y pairs) of the shape a tool leaves. They may overlap each other; fill them one by one or with the
 * nonzero rule.
 */
export function outline(glyph: Glyph, nib: Nib): number[][] {
  const out: number[][] = [];
  for (const s of glyph.strokes) {
    const w = s.weight ?? 1;
    if (s.dot !== undefined && nib.shape === 'wedge' && s.dot < 0.13) {
      out.push(wedge(s.pts[0]! - s.dot * 0.7, s.pts[1]!, s.pts[0]! - s.dot * 0.7 + 1e-3, s.pts[1]!, nib, w * 1.15));
      continue;
    }
    if (s.dot !== undefined) {
      const c = circle(s.pts[0]!, s.pts[1]!, s.dot, 0.002);
      c.length -= 2;
      out.push(c);
      continue;
    }
    if (s.pts.length < 4) continue;
    if (nib.shape === 'wedge') {
      const p = flatten(s, 0.03);
      for (let i = 2; i < p.length; i += 2) out.push(wedge(p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!, nib, w));
      continue;
    }
    const parts = runs(flatten(s, 0.002), s.closed === true);
    if (nib.shape === 'broad') {
      const ax = dcos(nib.angle), ay = dsin(nib.angle);
      const half = (_t: number, nx: number, ny: number): number =>
        (w * (nib.width * Math.abs(nx * ax + ny * ay) + nib.thin * Math.abs(ny * ax - nx * ay))) / 2;
      const press = (x: number, y: number): void => {
        const a = (w * nib.width) / 2, b = (w * nib.thin) / 2;
        out.push([x + ax * a - ay * b, y + ay * a + ax * b, x - ax * a - ay * b, y - ay * a + ax * b, x - ax * a + ay * b, y - ay * a - ax * b, x + ax * a + ay * b, y + ay * a - ax * b]);
      };
      for (const r of parts) {
        press(r.p[0]!, r.p[1]!);
        out.push(sweep(r.p, half, false, false));
      }
      const last = parts[parts.length - 1]!.p;
      press(last[last.length - 2]!, last[last.length - 1]!);
    } else if (nib.shape === 'brush') {
      for (const r of parts) {
        const p = dense(r.p, 0.025);
        const dx = p[p.length - 2]! - p[0]!, dy = p[p.length - 1]! - p[1]!;
        const l = lengthOf(p);
        const kind =
          l < 0.17 ? 'short' : Math.abs(dy) < 0.4 * Math.abs(dx) ? 'across' : dy < 0 ? 'up' : Math.abs(dx) < 0.3 * dy ? 'down' : dx < 0 ? 'left' : 'right';
        const profile = r.freeEnd || kind === 'short' ? BRUSH[kind] : BRUSH[kind === 'across' ? 'across' : 'down'];
        out.push(sweep(p, (t) => Math.max(nib.thin, nib.width * along(profile, t)) * 0.5 * w, true, true));
      }
    } else if (nib.shape === 'blade') {
      for (const r of parts) {
        const p = dense(r.p, 0.04);
        const l = Math.max(1e-6, lengthOf(p));
        const tip = Math.min(0.45, nib.head / l);
        out.push(
          sweep(p, (t) => (w * lerp(nib.thin, nib.width, clamp(Math.min(t, 1 - t) / tip, 0, 1))) / 2, false, false),
        );
      }
    } else if (nib.shape === 'chisel') {
      for (const r of parts) {
        const p = dense(r.p, 0.02);
        const l = Math.max(1e-6, lengthOf(p));
        const reach = Math.min(0.4, (nib.head * 1.2) / l);
        const flare = (t: number): number => {
          const near = Math.min(r.freeStart ? t : 1, r.freeEnd ? 1 - t : 1) / reach;
          const k = clamp(1 - near, 0, 1);
          return (w * (nib.width + (nib.head - nib.width) * k * k * k)) / 2;
        };
        out.push(sweep(p, flare, !r.freeStart, !r.freeEnd));
      }
    } else {
      for (const r of parts) out.push(sweep(r.p, () => (nib.width * w) / 2, true, true));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Rasters
// ---------------------------------------------------------------------------------------------------------------

/**
 * Soft picture of the lines on an n x n grid, the box centred, darkest (1) on a line and fading to nothing at
 * `reach` sign heights from it.
 */
export function rasterise(glyph: Glyph, n: number, reach = 0.07): Float32Array {
  const out = new Float32Array(n * n);
  const shift = 0.5 - glyph.width / 2;
  for (const s of glyph.strokes) {
    if (s.dot !== undefined) {
      stamp(out, n, s.pts[0]! + shift, s.pts[1]!, s.pts[0]! + shift, s.pts[1]!, reach + s.dot * 0.6);
      continue;
    }
    const p = flatten(s, 0.02);
    for (let i = 2; i < p.length; i += 2) stamp(out, n, p[i - 2]! + shift, p[i - 1]!, p[i]! + shift, p[i + 1]!, reach);
  }
  return out;
}

/** Draw one soft line into a raster over the unit square, keeping the darker value. */
export function stamp(out: Float32Array, n: number, x0: number, y0: number, x1: number, y1: number, reach: number): void {
  const dx = x1 - x0, dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  const r2 = reach * reach;
  const xa = Math.max(0, Math.floor((Math.min(x0, x1) - reach) * n - 0.5));
  const xb = Math.min(n - 1, Math.ceil((Math.max(x0, x1) + reach) * n - 0.5));
  const ya = Math.max(0, Math.floor((Math.min(y0, y1) - reach) * n - 0.5));
  const yb = Math.min(n - 1, Math.ceil((Math.max(y0, y1) + reach) * n - 0.5));
  for (let j = ya; j <= yb; j++) {
    const py = (j + 0.5) / n - y0;
    for (let i = xa; i <= xb; i++) {
      const px = (i + 0.5) / n - x0;
      let t = l2 > 0 ? (px * dx + py * dy) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - t * dx, ey = py - t * dy;
      const d2 = ex * ex + ey * ey;
      if (d2 >= r2) continue;
      const v = 1 - d2 / r2;
      const k = j * n + i;
      if (v * v > out[k]!) out[k] = v * v;
    }
  }
}
