/**
 * Signs as scribes know them: not ink but limbs, chains of nodes joined by straight lines or arcs. Tools and wear work on
 * limbs; `limbsOf` and `drawn` translate from and to glyphs.
 */
import { clamp } from '../kernel/index.ts';
import { flatten } from './draw.ts';
import type { Glyph, Stroke } from './types.ts';

export interface Limb {
  /** x, y of the nodes in writing order. A closed limb does not repeat its first node. */
  n: number[];
  /**
   * Bulge of the piece that starts at each node: height of its arc over the chord, divided by the length of the chord. 0 is
   * straight, 0.5 half a circle; the sign gives the side. An open limb has one piece less than nodes.
   */
  b: number[];
  closed: boolean;
  /** Radius of a dot (one node, no pieces), else 0. */
  dot: number;
  weight: number;
}

export const cloneLimb = (l: Limb): Limb => ({ ...l, n: l.n.slice(), b: l.b.slice() });
export const cloneLimbs = (ls: readonly Limb[]): Limb[] => ls.map(cloneLimb);

export const line = (...n: number[]): Limb => ({ n, b: new Array<number>(n.length / 2 - 1).fill(0), closed: false, dot: 0, weight: 1 });

/** Number of pieces. */
export const pieces = (l: Limb): number => (l.dot > 0 ? 0 : l.closed ? l.n.length >> 1 : (l.n.length >> 1) - 1);

/** Ends of piece k as indices into `n`. */
export const from = (_l: Limb, k: number): number => k * 2;
export const to = (l: Limb, k: number): number => (k * 2 + 2) % l.n.length;

export function chord(l: Limb, k: number): number {
  const a = k * 2, b = to(l, k);
  const dx = l.n[b]! - l.n[a]!, dy = l.n[b + 1]! - l.n[a + 1]!;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Length of an arc relative to its chord, good to a percent up to half a circle. */
const stretch = (b: number): number => 1 + 2.45 * b * b - 0.7 * b * b * b * b;

export function limbLength(l: Limb): number {
  let s = 0;
  for (let k = 0; k < pieces(l); k++) s += chord(l, k) * stretch(l.b[k]!);
  return s;
}

/** Bulge of each half of an arc. */
export const halfBulge = (b: number): number => (Math.abs(b) < 1e-4 ? b / 2 : (Math.sqrt(1 + 4 * b * b) - 1) / (4 * b));

/** Point in the middle of a piece. */
export function middle(ax: number, ay: number, bx: number, by: number, b: number): [number, number] {
  return [(ax + bx) / 2 - (by - ay) * b, (ay + by) / 2 + (bx - ax) * b];
}

/** Directions (unit vectors) in which a piece leaves its first node and arrives at its second. */
export function tangents(ax: number, ay: number, bx: number, by: number, b: number): [number, number, number, number] {
  const dx = bx - ax, dy = by - ay;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  const t = 2 * b;
  const c = (1 - t * t) / (1 + t * t) / l;
  const s = (2 * t) / (1 + t * t) / l;
  return [dx * c - dy * s, dy * c + dx * s, dx * c + dy * s, dy * c - dx * s];
}

/** Bulge of the arc from a to b that passes the point p on its way. */
export function bulgeThrough(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-9) return 0;
  // Height of p over the chord, corrected for its not being in the middle.
  const h = ((py - ay) * dx - (px - ax) * dy) / l2;
  const u = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0.08, 0.92);
  return clamp(h / Math.max(0.35, 4 * u * (1 - u)), -0.6, 0.6);
}

/** Point at share t of piece k. Arcs are taken for parabolas, which is exact in the middle and good enough elsewhere. */
export function pointOn(l: Limb, k: number, t: number): [number, number] {
  const a = k * 2, b = to(l, k);
  const ax = l.n[a]!, ay = l.n[a + 1]!;
  const dx = l.n[b]! - ax, dy = l.n[b + 1]! - ay;
  const h = 4 * l.b[k]! * t * (1 - t);
  return [ax + dx * t - dy * h, ay + dy * t + dx * h];
}

/** The same limb with every point moved by `f`; an arc goes through the new place of its middle. */
export function mapLimb(l: Limb, f: (x: number, y: number) => readonly [number, number]): Limb {
  const n = new Array<number>(l.n.length);
  for (let i = 0; i < n.length; i += 2) {
    const q = f(l.n[i]!, l.n[i + 1]!);
    n[i] = q[0];
    n[i + 1] = q[1];
  }
  const b = l.b.map((v, k) => {
    if (Math.abs(v) < 1e-3) return 0;
    const m = f(...pointOn(l, k, 0.5));
    const e = to(l, k);
    return bulgeThrough(n[k * 2]!, n[k * 2 + 1]!, n[e]!, n[e + 1]!, m[0], m[1]);
  });
  return { ...l, n, b };
}

/** The same line drawn the other way. */
export function backwards(l: Limb): Limb {
  const n: number[] = [];
  for (let i = l.n.length - 2; i >= 0; i -= 2) n.push(l.n[i]!, l.n[i + 1]!);
  let b = l.b.map((v) => -v).reverse();
  // The piece that closes a shape stays the last one.
  if (l.closed) b = [...b.slice(1), b[0]!];
  return { ...l, n, b };
}

export interface Extent {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function extent(ls: readonly Limb[]): Extent {
  const e = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number, r: number): void => {
    e.x0 = Math.min(e.x0, x - r);
    e.x1 = Math.max(e.x1, x + r);
    e.y0 = Math.min(e.y0, y - r);
    e.y1 = Math.max(e.y1, y + r);
  };
  for (const l of ls) {
    for (let i = 0; i < l.n.length; i += 2) add(l.n[i]!, l.n[i + 1]!, l.dot);
    for (let k = 0; k < l.b.length; k++) if (Math.abs(l.b[k]!) > 0.05) for (const t of [0.25, 0.5, 0.75]) add(...pointOn(l, k, t), 0);
  }
  return e.x0 > e.x1 ? { x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.5 } : e;
}

// ---------------------------------------------------------------------------------------------------------------
// From glyphs
// ---------------------------------------------------------------------------------------------------------------

/**
 * Points about every `step` along a polyline, and at its corners. Between two corners the steps are of one length, so that a
 * line gives the same points whichever end one starts from.
 */
function resample(line: number[], step: number): { p: number[]; corner: boolean[] } {
  const p = line.slice(0, 2);
  for (let i = 2; i < line.length; i += 2) {
    const dx = line[i]! - p[p.length - 2]!, dy = line[i + 1]! - p[p.length - 1]!;
    if (dx * dx + dy * dy > 1e-18) p.push(line[i]!, line[i + 1]!);
  }
  const n = p.length >> 1;
  const long = (k: number): number => {
    const dx = p[k * 2]! - p[k * 2 - 2]!, dy = p[k * 2 + 1]! - p[k * 2 - 1]!;
    return Math.sqrt(dx * dx + dy * dy);
  };
  const sharp = (k: number): boolean => {
    const ax = p[k * 2]! - p[k * 2 - 2]!, ay = p[k * 2 + 1]! - p[k * 2 - 1]!, bx = p[k * 2 + 2]! - p[k * 2]!, by = p[k * 2 + 3]! - p[k * 2 + 1]!;
    return ax * bx + ay * by < 0.8 * long(k) * long(k + 1);
  };
  const out = p.slice(0, 2);
  const corner = [true];
  for (let start = 0, end = 0; end < n - 1; start = end) {
    let length = 0;
    do length += long(++end);
    while (end < n - 1 && !sharp(end));
    const s = length / Math.max(1, Math.round(length / step));
    let gone = 0;
    for (let k = start + 1; k <= end; k++) {
      const l = long(k);
      let at = s - gone;
      // The corner itself comes afterwards, so nothing may be set right in front of it.
      for (; at < l - (k === end ? s / 2 : 1e-9); at += s) {
        out.push(p[k * 2 - 2]! + ((p[k * 2]! - p[k * 2 - 2]!) * at) / l, p[k * 2 - 1]! + ((p[k * 2 + 1]! - p[k * 2 - 1]!) * at) / l);
        corner.push(false);
      }
      gone = l - (at - s);
    }
    out.push(p[end * 2]!, p[end * 2 + 1]!);
    corner.push(true);
  }
  return { p: out, corner };
}

/** Bulge of the arc that the last call of `arc` found. */
let bow = 0;

/** What it costs to draw the points from i to j as one line or arc: 1 and more the further they stray from it. */
function arc(p: readonly number[], i: number, j: number, tolerance: number, most: number): number {
  bow = 0;
  if (j - i < 2) return 1;
  const ax = p[i * 2]!, ay = p[i * 2 + 1]!;
  const dx = p[j * 2]! - ax, dy = p[j * 2 + 1]! - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-6) return Infinity;
  let top = 0;
  for (let k = i + 1; k < j; k++) {
    const h = ((p[k * 2 + 1]! - ay) * dx - (p[k * 2]! - ax) * dy) / l2;
    if (Math.abs(h) > Math.abs(top)) top = h;
  }
  if (Math.abs(top) >= 0.03) bow = top;
  if (Math.abs(bow) > most) return Infinity;
  const l = Math.sqrt(l2);
  let stray = 0;
  if (bow === 0) stray = Math.abs(top) * l;
  else {
    // Centre and radius of the circle through both ends with that height.
    const s = bow * l;
    const r = (l2 / 4 + s * s) / (2 * s);
    const cx = ax + dx / 2 + (-dy / l) * (s - r), cy = ay + dy / 2 + (dx / l) * (s - r);
    for (let k = i + 1; k < j; k++) {
      const ex = p[k * 2]! - cx, ey = p[k * 2 + 1]! - cy;
      stray = Math.max(stray, Math.abs(Math.sqrt(ex * ex + ey * ey) - Math.abs(r)));
    }
  }
  const e = stray / tolerance;
  return 1 + e * e + (bow === 0 ? 0 : 0.1);
}

/** Whether a row of points is its own mirror image when read from the other end. */
function twofold(p: readonly number[]): boolean {
  const e = p.length;
  const across = p[0]! + p[e - 2]!, down = p[1]! + p[e - 1]!;
  let x = true, y = true;
  for (let i = 0; i < e / 2 && (x || y); i += 2) {
    const u = p[e - 2 - i]!, v = p[e - 1 - i]!;
    if (Math.abs(p[i]! + u - across) > 0.02 || Math.abs(p[i + 1]! - v) > 0.02) x = false;
    if (Math.abs(p[i + 1]! + v - down) > 0.02 || Math.abs(p[i]! - u) > 0.02) y = false;
  }
  return x || y;
}

/**
 * The cheapest chain of lines and arcs through the points. A row that is the same from both ends is cut the same from both
 * ends, or its two halves would wear differently and nobody could see why.
 */
function fit(p: number[], corner: boolean[], tolerance: number, most: number): { n: number[]; b: number[] } {
  const n = p.length >> 1;
  const cost = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const bows = new Array<number>(n).fill(0);
  cost[0] = 0;
  const half = twofold(p);
  const last = half ? n >> 1 : n - 1;
  for (let j = 1; j <= last; j++)
    for (let i = j - 1; i >= 0; i--) {
      const c = cost[i]! + arc(p, i, j, tolerance, most);
      if (c < cost[j]!) {
        cost[j] = c;
        prev[j] = i;
        bows[j] = bow;
      }
      if (corner[i]) break;
    }
  let end = last, mid: number | undefined;
  if (half) {
    // Either a node in the very middle, or one piece across it.
    let best = n % 2 === 1 ? 2 * cost[last]! : Infinity;
    if (!(n % 2 === 1 && corner[last]))
      for (let i = (n - 1) >> 1; i >= 0; i--) {
        if (n - 1 - i === i) continue;
        const c = 2 * cost[i]! + arc(p, i, n - 1 - i, tolerance, most);
        if (c < best) {
          best = c;
          end = i;
          mid = bow;
        }
        if (corner[i]) break;
      }
  }
  const nodes: number[] = [], out: number[] = [];
  for (let j = end; j >= 0; j = prev[j]!) {
    nodes.unshift(p[j * 2]!, p[j * 2 + 1]!);
    if (j === 0) break;
    out.unshift(bows[j]!);
  }
  if (half) {
    const left = out.slice();
    if (mid !== undefined) out.push(mid);
    // Mirrored and run the other way, an arc bulges to the same side.
    out.push(...left.reverse());
    for (let j = mid === undefined ? prev[end]! : end; j >= 0; j = prev[j]!) nodes.push(p[(n - 1 - j) * 2]!, p[(n - 1 - j) * 2 + 1]!);
  }
  return { n: nodes, b: out };
}

/** Whether a closed line is a circle or an upright ellipse, within `slack` of its radius. */
function round(p: number[], slack = 0.11): { cx: number; cy: number; rx: number; ry: number } | undefined {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]!);
    x1 = Math.max(x1, p[i]!);
    y0 = Math.min(y0, p[i + 1]!);
    y1 = Math.max(y1, p[i + 1]!);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
  if (rx < 1e-3 || ry < 1e-3) return undefined;
  for (let i = 0; i < p.length; i += 2) {
    const u = (p[i]! - cx) / rx, v = (p[i + 1]! - cy) / ry;
    const r = Math.sqrt(u * u + v * v);
    if (r < 1 - slack || r > 1 + slack) return undefined;
  }
  return { cx, cy, rx, ry };
}

/** An ellipse as four arcs, with its nodes at the top, right, bottom and left, or at the corners of a box. */
export function ovalLimb(cx: number, cy: number, rx: number, ry: number, at: 'poles' | 'corners'): Limb {
  const k = Math.SQRT1_2;
  const pts =
    at === 'poles'
      ? [cx, cy - ry, cx + rx, cy, cx, cy + ry, cx - rx, cy]
      : [cx - rx * k, cy - ry * k, cx + rx * k, cy - ry * k, cx + rx * k, cy + ry * k, cx - rx * k, cy + ry * k];
  const mids =
    at === 'poles'
      ? [cx + rx * k, cy - ry * k, cx + rx * k, cy + ry * k, cx - rx * k, cy + ry * k, cx - rx * k, cy - ry * k]
      : [cx, cy - ry, cx + rx, cy, cx, cy + ry, cx - rx, cy];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = ((i + 1) % 4) * 2;
    b.push(bulgeThrough(pts[i * 2]!, pts[i * 2 + 1]!, pts[j]!, pts[j + 1]!, mids[i * 2]!, mids[i * 2 + 1]!));
  }
  return { n: pts, b, closed: true, dot: 0, weight: 1 };
}

export interface Reading {
  /** How far the limbs may stray from the drawing. */
  tolerance?: number;
  /** Where ellipses get their nodes: decides whether they can turn into boxes or into lozenges. */
  ovals?: 'poles' | 'corners';
}

export function limbOf(s: Stroke, how: Reading = {}): Limb | undefined {
  const tolerance = how.tolerance ?? 0.022;
  const weight = s.weight ?? 1;
  if (s.dot !== undefined) return { n: s.pts.slice(0, 2), b: [], closed: false, dot: s.dot, weight };
  if (s.pts.length < 4) return undefined;
  const closed = s.closed === true;
  if (!s.curve) {
    const n: number[] = [];
    for (let i = 0; i < s.pts.length; i += 2) {
      const k = n.length;
      if (k > 0 && Math.abs(s.pts[i]! - n[k - 2]!) + Math.abs(s.pts[i + 1]! - n[k - 1]!) < 0.004) continue;
      n.push(s.pts[i]!, s.pts[i + 1]!);
    }
    if (n.length < 4) return undefined;
    // A line that comes back to its start is a closed shape however it was written down.
    const e = n.length;
    const back = !closed && e >= 8 && Math.abs(n[0]! - n[e - 2]!) + Math.abs(n[1]! - n[e - 1]!) < 0.01;
    if (back) n.length -= 2;
    const shut = (closed || back) && n.length >= 6;
    return { n, b: new Array<number>(shut ? n.length >> 1 : (n.length >> 1) - 1).fill(0), closed: shut, dot: 0, weight };
  }
  const p = flatten(s, 0.003);
  if (closed) {
    const o = round(p);
    if (o) return { ...ovalLimb(o.cx, o.cy, o.rx, o.ry, how.ovals ?? 'poles'), weight };
    // Begin at a corner, or else at the highest point, so that the seam falls where a node belongs.
    let best = 0;
    let score = -Infinity;
    const m = (p.length >> 1) - 1;
    for (let i = 0; i < m; i++) {
      const a = ((i + m - 1) % m) * 2, b = i * 2, c = ((i + 1) % m) * 2;
      const ax = p[b]! - p[a]!, ay = p[b + 1]! - p[a + 1]!, cx = p[c]! - p[b]!, cy = p[c + 1]! - p[b + 1]!;
      const la = Math.sqrt(ax * ax + ay * ay) || 1, lc = Math.sqrt(cx * cx + cy * cy) || 1;
      const sharp = (ax * cx + ay * cy) / (la * lc) < 0.8 ? 2 : 0;
      const v = sharp - p[b + 1]! - 0.1 * p[b]!;
      if (v > score) {
        score = v;
        best = i;
      }
    }
    const turned: number[] = [];
    for (let i = 0; i <= m; i++) {
      const k = ((best + i) % m) * 2;
      turned.push(p[k]!, p[k + 1]!);
    }
    const r = resample(turned, 0.045);
    const f = fit(r.p, r.corner, tolerance, 0.32);
    f.n.length -= 2;
    if (f.n.length < 6) return { n: f.n, b: f.b.slice(0, 1), closed: false, dot: 0, weight };
    return { n: f.n, b: f.b, closed: true, dot: 0, weight };
  }
  const r = resample(p, 0.045);
  const f = fit(r.p, r.corner, tolerance, 0.42);
  return f.n.length < 4 ? undefined : { n: f.n, b: f.b, closed: false, dot: 0, weight };
}

/**
 * The same line drawn faster: corners are cut and small turns run together as long as nothing strays much further than
 * `tolerance`. A closed shape that has become about round is made round.
 */
export function refit(l: Limb, tolerance: number): Limb {
  if (l.dot > 0 || pieces(l) < 2) return l;
  const p: number[] = [];
  for (let k = 0; k < pieces(l); k++) {
    const steps = Math.max(1, Math.round((chord(l, k) * stretch(l.b[k]!)) / 0.09));
    for (let i = k === 0 ? 0 : 1; i <= steps; i++) p.push(...pointOn(l, k, i / steps));
  }
  if (l.closed) {
    const o = round(p, tolerance * 4.5);
    if (o) return { ...ovalLimb(o.cx, o.cy, o.rx, o.ry, 'poles'), weight: l.weight };
  }
  const n = p.length >> 1;
  const f = fit(p, new Array<boolean>(n).fill(false), tolerance, l.closed ? 0.32 : 0.5);
  if (!l.closed) return { ...l, n: f.n, b: f.b };
  if (f.n.length < 8) return l;
  return { ...l, n: f.n.slice(0, -2), b: f.b };
}

export function limbsOf(glyph: Glyph, how: Reading = {}): Limb[] {
  const out: Limb[] = [];
  for (const s of glyph.strokes) {
    const l = limbOf(s, how);
    if (l) out.push(l);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// To glyphs
// ---------------------------------------------------------------------------------------------------------------

/**
 * A limb as one stroke. Corners between pieces are cut by `soft`: a hair's breadth leaves them sharp, a tenth of the sign's
 * height makes a bend of them.
 */
export function strokeOf(l: Limb, soft = 0.004): Stroke {
  const out: Stroke = { pts: [], curve: false };
  if (l.weight !== 1) out.weight = l.weight;
  if (l.dot > 0) {
    out.pts = l.n.slice(0, 2);
    out.dot = l.dot;
    return out;
  }
  const k = pieces(l);
  if (l.closed) out.closed = true;
  if (soft <= 0.004 && l.b.every((b) => Math.abs(b) < 0.02)) {
    out.pts = l.n.slice();
    return out;
  }
  out.curve = true;
  const nodes = l.n.length >> 1;
  for (let i = 0; i < nodes; i++) {
    const x = l.n[i * 2]!, y = l.n[i * 2 + 1]!;
    const inner = l.closed || (i > 0 && i < nodes - 1);
    let single = !inner;
    if (inner) {
      const a = ((i + nodes - 1) % nodes) * 2, c = ((i + 1) % nodes) * 2;
      const ba = l.b[(i + nodes - 1) % nodes]!, bc = l.b[i]!;
      const ta = tangents(l.n[a]!, l.n[a + 1]!, x, y, ba);
      const tc = tangents(x, y, l.n[c]!, l.n[c + 1]!, bc);
      const cos = ta[2] * tc[0] + ta[3] * tc[1];
      if (cos > 0.88) single = true;
      else {
        const la = Math.sqrt((x - l.n[a]!) * (x - l.n[a]!) + (y - l.n[a + 1]!) * (y - l.n[a + 1]!));
        const lc = Math.sqrt((x - l.n[c]!) * (x - l.n[c]!) + (y - l.n[c + 1]!) * (y - l.n[c + 1]!));
        const e = Math.min(soft, la * 0.42), f = Math.min(soft, lc * 0.42);
        out.pts.push(x - ta[2] * e, y - ta[3] * e, x + tc[0] * f, y + tc[1] * f);
      }
    }
    if (single) out.pts.push(x, y);
    if (i >= k) continue;
    const j = ((i + 1) % nodes) * 2;
    const x1 = l.n[j]!, y1 = l.n[j + 1]!;
    const b = l.b[i]!;
    if (Math.abs(b) < 0.02) {
      // Between soft corners two more points hold a straight line straight.
      const d = Math.sqrt((x1 - x) * (x1 - x) + (y1 - y) * (y1 - y));
      if (soft > 0.01 && d > 5 * soft)
        for (const e of [2.1 * soft, d - 2.1 * soft]) out.pts.push(x + ((x1 - x) * e) / d, y + ((y1 - y) * e) / d);
      continue;
    }
    const [mx, my] = middle(x, y, x1, y1, b);
    if (Math.abs(b) < 0.14) {
      out.pts.push(mx, my);
      continue;
    }
    const h = halfBulge(b);
    out.pts.push(...middle(x, y, mx, my, h), mx, my, ...middle(mx, my, x1, y1, h));
  }
  return out;
}

export function drawn(limbs: readonly Limb[], width: number, soft?: number): Glyph {
  return { width, strokes: limbs.map((l) => strokeOf(l, soft)) };
}
