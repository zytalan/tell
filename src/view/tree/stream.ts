/**
 * The languages as streams: from the year in which one leaves its mother to the year in which nobody spoke it any more, with
 * curves that run evenly through the points of the layout. Everything here is in years and in the units of the layout; how
 * many pixels that makes is the business of the eye.
 */
import type { TreeModel } from '../../worker/queries/tree.ts';
import type { Laid } from './layout.ts';

export interface Stream {
  id: number;
  /** Years of the points, ascending. */
  x: Float64Array;
  /** Middle, and breadth without the hair that every line has; and how both change from year to year. */
  y: Float64Array;
  w: Float64Array;
  dy: Float64Array;
  dw: Float64Array;
  /** Room to the next stream above and below, from edge to edge. */
  above: Float64Array;
  below: Float64Array;
}

/** Where a year lies in units, and how many units it is broad there. */
export interface Lie {
  y: number;
  w: number;
}

/** A daughter comes out of her mother within this many years, and a language runs dry within them. */
const MOUTH = 25;

/** Slopes with which a cubic runs through the points without swinging past any of them (Fritsch and Carlson). */
function slopes(x: Float64Array, v: Float64Array): Float64Array {
  const n = x.length;
  const out = new Float64Array(n);
  if (n < 2) return out;
  const s = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i++) s[i] = (v[i + 1]! - v[i]!) / (x[i + 1]! - x[i]!);
  for (let i = 1; i < n - 1; i++) {
    const [a, b] = [s[i - 1]!, s[i]!];
    if (a * b <= 0) continue;
    const [h, k] = [x[i]! - x[i - 1]!, x[i + 1]! - x[i]!];
    const p = (a * k + b * h) / (h + k);
    out[i] = Math.sign(p) * Math.min(Math.abs(p), 3 * Math.min(Math.abs(a), Math.abs(b)));
  }
  out[0] = s[0]!;
  out[n - 1] = s[n - 2]!;
  return out;
}

export function streamsOf(m: TreeModel, laid: Laid): Stream[] {
  const { beds, step, from, hair } = laid;
  const last = Math.max(...beds.map((b) => b.b));
  const yearAt = (j: number): number => Math.min(m.present, from + j * step);
  // Who lies beside whom at each point of the grid.
  const there: number[][] = Array.from({ length: last + 1 }, () => []);
  for (const id of laid.order) for (let j = beds[id]!.a; j <= beds[id]!.b; j++) there[j]!.push(id);
  const place = there.map((ids) => new Map(ids.map((id, i) => [id, i])));

  const out: Stream[] = [];
  for (const l of m.lects) {
    const bed = beds[l.id]!;
    const [x, y, w, above, below]: number[][] = [[], [], [], [], []];
    const put = (year: number, at: number, wide: number, up: number, down: number): void => {
      x!.push(year);
      y!.push(at);
      w!.push(wide);
      above!.push(up);
      below!.push(down);
    };
    for (let j = bed.a; j <= bed.b; j++) {
      const k = j - bed.a;
      const ids = there[j]!;
      const i = place[j]!.get(l.id)!;
      const room = (id: number | undefined): number => {
        if (id === undefined) return laid.breadth;
        const o = beds[id]!;
        return Math.max(0, Math.abs(o.y[j - o.a]! - bed.y[k]!) - (o.w[j - o.a]! + bed.w[k]!) / 2);
      };
      put(yearAt(j), bed.y[k]!, Math.max(0, bed.w[k]! - hair), room(ids[i - 1]), room(ids[i + 1]));
    }
    // It comes out of the edge of its mother as a point and is broad as soon as people are counted again.
    const mother = l.parent < 0 ? undefined : out[l.parent]!;
    if (mother) {
      const start = Math.min(l.born, x![0]! - MOUTH);
      const at = lie(mother, start);
      put(start, at.y + Math.sign(y![0]! - lie(mother, x![0]!).y) * (at.w / 2), 0, 0, 0);
      for (const list of [x!, y!, w!, above!, below!]) list.unshift(list.pop()!);
    }
    // Where it ended it ends as a point.
    if (l.id !== m.last) {
      const n = x!.length - 1;
      if (l.died - x![n]! < MOUTH) w![n] = 0;
      else put(l.died, y![n]! + (n > 0 ? ((y![n]! - y![n - 1]!) / (x![n]! - x![n - 1]!)) * (l.died - x![n]!) * 0.5 : 0), 0, above![n]!, below![n]!);
    }
    const [X, Y, W] = [Float64Array.from(x!), Float64Array.from(y!), Float64Array.from(w!)];
    out.push({ id: l.id, x: X, y: Y, w: W, dy: slopes(X, Y), dw: slopes(X, W), above: Float64Array.from(above!), below: Float64Array.from(below!) });
  }
  return out;
}

/** Index of the piece in which a year lies. */
export function piece(s: Stream, year: number): number {
  let [lo, hi] = [0, s.x.length - 1];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s.x[mid]! <= year) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Middle and breadth in a year, on the very curve that is drawn. */
export function lie(s: Stream, year: number): Lie {
  const n = s.x.length;
  if (n === 1 || year <= s.x[0]!) return { y: s.y[0]!, w: s.w[0]! };
  if (year >= s.x[n - 1]!) return { y: s.y[n - 1]!, w: s.w[n - 1]! };
  const i = piece(s, year);
  const h = s.x[i + 1]! - s.x[i]!;
  const t = (year - s.x[i]!) / h;
  const [a, b] = [(1 + 2 * t) * (1 - t) * (1 - t), t * (1 - t) * (1 - t)];
  const [c, d] = [t * t * (3 - 2 * t), t * t * (t - 1)];
  const run = (v: Float64Array, dv: Float64Array): number => a * v[i]! + b * h * dv[i]! + c * v[i + 1]! + d * h * dv[i + 1]!;
  return { y: run(s.y, s.dy), w: Math.max(0, run(s.w, s.dw)) };
}

/** Free room above and below a stream in a year, in units. */
export function room(s: Stream, year: number): { above: number; below: number } {
  if (s.x.length === 1) return { above: s.above[0]!, below: s.below[0]! };
  const i = piece(s, year);
  // Between two points the lesser: a neighbour may come out of the bank there.
  return { above: Math.min(s.above[i]!, s.above[i + 1]!), below: Math.min(s.below[i]!, s.below[i + 1]!) };
}
