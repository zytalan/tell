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

// ---------------------------------------------------------------------------------------------------------------
// From glyphs
// ---------------------------------------------------------------------------------------------------------------

/** The same line with a point about every `step`, corners kept exactly. */
function resample(p: number[], step: number): { p: number[]; corner: boolean[] } {
  const out = [p[0]!, p[1]!];
  const corner = [true];
  let gone = 0;
  for (let i = 2; i < p.length; i += 2) {
    const x0 = p[i - 2]!, y0 = p[i - 1]!, x1 = p[i]!, y1 = p[i + 1]!;
    const dx = x1 - x0, dy = y1 - y0;
    const l = Math.sqrt(dx * dx + dy * dy);
    if (l < 1e-9) continue;
    let at = step - gone;
    while (at < l - 1e-9) {
      out.push(x0 + (dx * at) / l, y0 + (dy * at) / l);
      corner.push(false);
      at += step;
    }
    gone = l - (at - step);
    const last = i + 2 >= p.length;
    let sharp = last;
    if (!last) {
      const ex = p[i + 2]! - x1, ey = p[i + 3]! - y1;
      const m = Math.sqrt(ex * ex + ey * ey);
      sharp = m > 1e-9 && (dx * ex + dy * ey) / (l * m) < 0.8;
    }
    if (sharp) {
      out.push(x1, y1);
      corner.push(true);
      gone = 0;
    }
  }
  return { p: out, corner };
}

/**
 * The fewest lines and arcs that follow a drawn line within about `tolerance`: least cost over all ways to choose nodes
 * among its points, where straying by the tolerance costs as much as one more piece.
 */
function fit(p: number[], corner: boolean[], tolerance: number, most: number): { n: number[]; b: number[] } {
  const n = p.length >> 1;
  const cost = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const bow = new Array<number>(n).fill(0);
  cost[0] = 0;
  for (let j = 1; j < n; j++) {
    const bx = p[j * 2]!, by = p[j * 2 + 1]!;
    for (let i = j - 1; i >= 0; i--) {
      const ax = p[i * 2]!, ay = p[i * 2 + 1]!;
      const dx = bx - ax, dy = by - ay;
      const l2 = dx * dx + dy * dy;
      let stray = 0;
      let b = 0;
      if (j - i > 1) {
        if (l2 < 1e-6) continue;
        let top = 0;
        for (let k = i + 1; k < j; k++) {
          const h = ((p[k * 2 + 1]! - ay) * dx - (p[k * 2]! - ax) * dy) / l2;
          if (Math.abs(h) > Math.abs(top)) top = h;
        }
        b = Math.abs(top) < 0.03 ? 0 : top;
        if (Math.abs(b) > most) continue;
        const l = Math.sqrt(l2);
        if (b === 0) stray = Math.abs(top) * l;
        else {
          // Centre and radius of the circle through both ends with that height.
          const s = b * l;
          const r = (l2 / 4 + s * s) / (2 * s);
          const mx = (ax + bx) / 2, my = (ay + by) / 2;
          const cx = mx + (-dy / l) * (s - r), cy = my + (dx / l) * (s - r);
          for (let k = i + 1; k < j; k++) {
            const ex = p[k * 2]! - cx, ey = p[k * 2 + 1]! - cy;
            stray = Math.max(stray, Math.abs(Math.sqrt(ex * ex + ey * ey) - Math.abs(r)));
          }
        }
      }
      const e = stray / tolerance;
      const c = cost[i]! + 1 + e * e + (b === 0 ? 0 : 0.1);
      if (c < cost[j]!) {
        cost[j] = c;
        prev[j] = i;
        bow[j] = b;
      }
      if (corner[i]) break;
    }
  }
  const nodes: number[] = [];
  const bows: number[] = [];
  for (let j = n - 1; j >= 0; j = prev[j]!) {
    nodes.unshift(p[j * 2]!, p[j * 2 + 1]!);
    if (j === 0) break;
    bows.unshift(bow[j]!);
  }
  return { n: nodes, b: bows };
}

/** Whether a closed line is a circle or an upright ellipse, within a tenth. */
function round(p: number[]): { cx: number; cy: number; rx: number; ry: number } | undefined {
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
    if (r < 0.9 || r > 1.12) return undefined;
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
    if (Math.abs(b) < 0.02) continue;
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
