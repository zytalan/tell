/**
 * Two drawings side by side, stroke by stroke.
 *
 * `script/compare.ts` keeps what the eye keeps at a glance: where there is ink. That is right for finding a sign in a list,
 * and too coarse for telling two hands from two signs. Whoever sorts signs for a living counts strokes, and knows that a
 * hand which leans leans everywhere: the same scribe is broad, or slanted, or climbs, in all his signs. So here a sign is a
 * set of strokes; two are compared by laying stroke on stroke; and the `Manner` of a hand is measured on the signs that are
 * sure and taken off all the others.
 */
import { flatten } from '../script/draw.ts';
import type { Glyph } from '../script/types.ts';

/** Points along a stroke. */
const Q = 5;

export interface Shape {
  /** Strokes. */
  n: number;
  /** x, y of `Q` points per stroke, about the middle of the sign and of the line. */
  at: Float32Array;
  /** The whole in eight numbers, to see at once that two signs have nothing to do with each other. */
  sum: Float32Array;
  /** Strokes that run so that either end might be called the first. */
  either: Uint8Array;
  /** Where it sits, if it is a mark on another sign (`seatsIn`). Such marks are compared only with those that sit there too. */
  seat?: Seat;
}

export type Seat = 'over' | 'under' | 'beside';

/** The same drawing in another shape sits where it sat. */
const seatedAs = (made: Shape, s: Shape): Shape => (s.seat ? { ...made, seat: s.seat } : made);

/** A hand, as what it does to a sign: `x' = a x + b y + c w`, `y' = d x + e y + f w` with `w = 1 - 4 y y`, which moves the middle and leaves the ends. */
export type Manner = readonly number[];
export const PLAIN: Manner = [1, 0, 0, 0, 1, 0];

/** Strokes with evenly spaced points, in the order from left to right and from top to bottom, whichever way they were drawn. */
export function shapeOf(g: Glyph): Shape {
  const strokes = g.strokes.filter((s) => s.pts.length >= 2).slice(0, 24);
  const at = new Float32Array(strokes.length * Q * 2);
  let x0 = Infinity, x1 = -Infinity;
  strokes.forEach((s, i) => {
    const p = s.dot !== undefined || s.pts.length < 4 ? [s.pts[0]!, s.pts[1]!] : flatten(s, 0.02);
    const m = p.length >> 1;
    const run = new Float64Array(m);
    for (let k = 1; k < m; k++) {
      const dx = p[k * 2]! - p[k * 2 - 2]!, dy = p[k * 2 + 1]! - p[k * 2 - 1]!;
      run[k] = run[k - 1]! + Math.sqrt(dx * dx + dy * dy);
    }
    const all = run[m - 1]!;
    const ex = p[m * 2 - 2]! - p[0]!, ey = p[m * 2 - 1]! - p[1]!;
    const back = ex + ey < 0;
    for (let q = 0, k = 1; q < Q; q++) {
      const want = (all * q) / (Q - 1);
      while (k < m - 1 && run[k]! < want) k++;
      const t = m > 1 && run[k]! > run[k - 1]! ? Math.min(1, Math.max(0, (want - run[k - 1]!) / (run[k]! - run[k - 1]!))) : 0;
      const x = m > 1 ? p[k * 2 - 2]! + t * (p[k * 2]! - p[k * 2 - 2]!) : p[0]!;
      const y = m > 1 ? p[k * 2 - 1]! + t * (p[k * 2 + 1]! - p[k * 2 - 1]!) : p[1]!;
      const o = (i * Q + (back ? Q - 1 - q : q)) * 2;
      at[o] = x;
      at[o + 1] = y - 0.5;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
    }
  });
  const c = strokes.length > 0 ? (x0 + x1) / 2 : 0;
  for (let k = 0; k < at.length; k += 2) at[k] = at[k]! - c;
  return whole(strokes.length, at);
}

/** With what can be worked out from the points: ink by direction, and how it lies. These change little when a stroke strays a little. */
function whole(n: number, at: Float32Array): Shape {
  const out = new Float32Array(8);
  const either = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * Q * 2, z = p + 2 * Q - 2;
    const dx = at[z]! - at[p]!, dy = at[z + 1]! - at[p + 1]!;
    const l = Math.sqrt(dx * dx + dy * dy);
    if (l > 1e-6) {
      out[0]! += (dx * dx) / l;
      out[1]! += (dy * dy) / l;
      out[2]! += (dx * dy) / l;
    }
    if (Math.abs(dx + dy) < 0.5 * l + 0.06) either[i] = 1;
    for (let q = p; q <= z; q += 2) {
      const x = at[q]!, y = at[q + 1]!;
      out[3]! += y / Q;
      out[4]! += Math.abs(x) / Q;
      out[5]! += Math.abs(y) / Q;
      out[6]! += (4 * x * y) / Q;
      out[7]! += (4 * x * x) / Q;
    }
  }
  return { n, at, sum: out, either };
}

/** False when two signs with as many strokes cannot possibly be within `limit` nats a stroke of each other. */
export function likely(a: Shape, b: Shape, limit: number): boolean {
  const n = Math.max(a.n, b.n);
  const gap = Math.abs(a.n - b.n);
  if (gap * MISSING > limit * n) return false;
  let d = 0;
  for (let k = 0; k < 8; k++) d += Math.abs(a.sum[k]! - b.sum[k]!);
  return d <= (0.5 + 0.1 * limit) * n + 1.5 * gap;
}

/** The sign without the manner of its hand. */
export function undo(s: Shape, m: Manner): Shape {
  if (m === PLAIN) return s;
  const at = new Float32Array(s.at.length);
  for (let k = 0; k < at.length; k += 2) {
    const x = s.at[k]!, y = s.at[k + 1]!;
    const w = 1 - 4 * y * y;
    at[k] = m[0]! * x + m[1]! * y + m[2]! * w;
    at[k + 1] = m[3]! * x + m[4]! * y + m[5]! * w;
  }
  return seatedAs(whole(s.n, at), s);
}

/** How far a point of a stroke strays between two hands, in heights of a line. */
const STRAY = 0.055;
/** A stroke that is not there, or is somewhere else altogether, in nats. */
const MISSING = 5;
const TWO = 2 * STRAY * STRAY;

const partner = new Int8Array(32);
const rowCost = new Float32Array(32 * 32);

export interface Laid {
  /** Nats by which the two drawings differ, summed over their strokes. */
  cost: number;
  /** For each stroke of the first the stroke of the second it lies on, or -1. Valid until the next call. */
  on: Int8Array;
  dx: number;
  dy: number;
}
const laid: Laid = { cost: 0, on: partner, dx: 0, dy: 0 };

/** One pass: strokes of `a`, moved by (dx, dy), on strokes of `b`. Gives up as soon as it must cost more than `most`. */
function pass(a: Shape, b: Shape, dx: number, dy: number, most: number): number {
  const { n, at } = a, m = b.n, bt = b.at;
  let least = 0;
  for (let i = 0; i < n; i++) {
    let mine = MISSING * 1.6;
    for (let j = 0; j < m; j++) {
      let sum = 0;
      const p = i * Q * 2, q = j * Q * 2;
      for (let k = 0; k < Q * 2; k += 2) {
        const x = at[p + k]! + dx - bt[q + k]!, y = at[p + k + 1]! + dy - bt[q + k + 1]!;
        sum += x * x + y * y;
      }
      if (a.either[i] || b.either[j]) {
        let turned = 0;
        for (let k = 0; k < Q * 2; k += 2) {
          const u = at[p + k]! + dx - bt[q + 2 * Q - 2 - k]!, v = at[p + k + 1]! + dy - bt[q + 2 * Q - 1 - k]!;
          turned += u * u + v * v;
        }
        sum = Math.min(sum, turned);
      }
      rowCost[i * 32 + j] = sum *= 1 / (Q * TWO);
      if (sum < mine) mine = sum;
    }
    least += mine;
    if (least > most) return least;
  }
  // The best pairs first. Strokes are few, and those that lie well lie much better than all others.
  partner.fill(-1, 0, n);
  let taken = 0;
  let cost = 0;
  let left = m;
  for (let r = 0; r < n; r++) {
    let best = MISSING * 1.6;
    let bi = -1, bj = -1;
    for (let i = 0; i < n; i++) {
      if (partner[i]! >= 0) continue;
      for (let j = 0; j < m; j++) {
        if (taken & (1 << j)) continue;
        if (rowCost[i * 32 + j]! < best) [best, bi, bj] = [rowCost[i * 32 + j]!, i, j];
      }
    }
    if (bi < 0) break;
    partner[bi] = bj;
    taken |= 1 << bj;
    left--;
    cost += best;
  }
  let lost = left;
  for (let i = 0; i < n; i++) if (partner[i]! < 0) lost++;
  return cost + lost * MISSING;
}

/** Lays one drawing on another as well as it goes. */
export function lay(a: Shape, b: Shape, limit = Infinity): Laid {
  const gap = Math.abs(a.n - b.n) * MISSING;
  laid.dx = laid.dy = 0;
  if (gap > limit || a.n === 0 || b.n === 0) {
    laid.cost = Math.max(gap, MISSING);
    partner.fill(-1, 0, a.n);
    return laid;
  }
  // Moving it a little will not help what is so far off.
  const most = 2.6 * limit + 4;
  let cost = pass(a, b, 0, 0, most);
  if (cost > most) {
    laid.cost = cost;
    return laid;
  }
  // Moved so that the strokes that lie on each other do so on average.
  for (let round = 0; round < 2; round++) {
    let sx = 0, sy = 0, k = 0;
    for (let i = 0; i < a.n; i++) {
      const j = partner[i]!;
      if (j < 0) continue;
      for (let q = 0; q < Q; q++) {
        sx += b.at[(j * Q + q) * 2]! - a.at[(i * Q + q) * 2]!;
        sy += b.at[(j * Q + q) * 2 + 1]! - a.at[(i * Q + q) * 2 + 1]!;
      }
      k += Q;
    }
    if (k === 0) break;
    // Where in the line a sign stands is worth something, so that it may not be moved up and down for nothing.
    const dx = Math.max(-0.25, Math.min(0.25, sx / k)), dy = Math.max(-0.12, Math.min(0.12, (0.7 * sy) / k));
    cost = pass(a, b, dx, dy, Infinity);
    laid.dx = dx;
    laid.dy = dy;
  }
  laid.cost = cost;
  return laid;
}

/** Sums from which the manner of a hand is worked out: pairs of points of its signs and of the same signs as they should be. */
export class Bearing {
  private readonly xx = new Float64Array(9);
  private readonly xy = new Float64Array(6);
  n = 0;
  /** `a` as the hand made it lies on `b`. */
  add(a: Shape, b: Shape, w: number): void {
    lay(a, b);
    let k = 0;
    const m = new Float64Array(5);
    for (let i = 0; i < a.n; i++) {
      const j = partner[i]!;
      if (j < 0) continue;
      for (let q = 0; q < Q; q++) {
        const x = a.at[(i * Q + q) * 2]!, y = a.at[(i * Q + q) * 2 + 1]!;
        m[0]! += x;
        m[1]! += y;
        m[2]! += 1 - 4 * y * y;
        m[3]! += b.at[(j * Q + q) * 2]!;
        m[4]! += b.at[(j * Q + q) * 2 + 1]!;
        k++;
      }
    }
    if (k === 0) return;
    for (let i = 0; i < 5; i++) m[i]! /= k;
    const u = (w * Q) / k;
    for (let i = 0; i < a.n; i++) {
      const j = partner[i]!;
      if (j < 0) continue;
      for (let q = 0; q < Q; q++) {
        const x = a.at[(i * Q + q) * 2]!, y = a.at[(i * Q + q) * 2 + 1]!;
        const r = [x - m[0]!, y - m[1]!, 1 - 4 * y * y - m[2]!];
        const s = [b.at[(j * Q + q) * 2]! - m[3]!, b.at[(j * Q + q) * 2 + 1]! - m[4]!];
        for (let g = 0; g < 3; g++) {
          for (let h = 0; h < 3; h++) this.xx[g * 3 + h]! += u * r[g]! * r[h]!;
          for (let h = 0; h < 2; h++) this.xy[h * 3 + g]! += u * r[g]! * s[h]!;
        }
      }
    }
    this.n += w;
  }
  /** Least squares, held to a hand without any manner as long as there is little to go by. */
  manner(hold = 1.5): Manner {
    const a = Float64Array.from(this.xx);
    const spread = [0.08, 0.08, 0.1];
    for (let g = 0; g < 3; g++) a[g * 4]! += hold * Q * spread[g]!;
    const out: number[] = [];
    for (let h = 0; h < 2; h++) {
      const b = [this.xy[h * 3]!, this.xy[h * 3 + 1]!, this.xy[h * 3 + 2]!];
      b[h]! += hold * Q * spread[h]!;
      out.push(...solve3(a, b));
    }
    return out;
  }
}

/** Three equations by Cramer's rule. */
function solve3(a: Float64Array, b: number[]): number[] {
  const det = (m: ArrayLike<number>): number => m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) - m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) + m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!);
  const d = det(a);
  return [0, 1, 2].map((c) => {
    const m = Array.from(a);
    for (let r = 0; r < 3; r++) m[r * 3 + c] = b[r]!;
    return det(m) / d;
  });
}

/** What `n` drawings that look like `a` and one more look like on average. Drawings with other strokes teach nothing here. */
export function blend(a: Shape, more: Shape, n: number): Shape {
  if (a.n !== more.n) return a;
  const { dx, dy } = lay(more, a);
  for (let i = 0; i < a.n; i++) if (partner[i]! < 0) return a;
  const at = Float32Array.from(a.at);
  const w = 1 / (n + 1);
  for (let i = 0; i < more.n; i++) {
    const j = partner[i]!;
    // A line that was read from its other end is not mixed in: it would be bent.
    let same = 0, turned = 0;
    for (let q = 0; q < Q; q += Q - 1) {
      const x = more.at[(i * Q + q) * 2]! + dx, y = more.at[(i * Q + q) * 2 + 1]! + dy;
      const r = Q - 1 - q;
      same += Math.abs(x - a.at[(j * Q + q) * 2]!) + Math.abs(y - a.at[(j * Q + q) * 2 + 1]!);
      turned += Math.abs(x - a.at[(j * Q + r) * 2]!) + Math.abs(y - a.at[(j * Q + r) * 2 + 1]!);
    }
    for (let q = 0; q < Q; q++) {
      const from = (i * Q + (turned < same ? Q - 1 - q : q)) * 2, to = (j * Q + q) * 2;
      at[to] = at[to]! + w * (more.at[from]! + dx - at[to]!);
      at[to + 1] = at[to + 1]! + w * (more.at[from + 1]! + dy - at[to + 1]!);
    }
  }
  return seatedAs(whole(a.n, at), a);
}
