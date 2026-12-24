/**
 * What each tool does to a surface. Cuts go into `r`, the height in mm relative to the untouched skin of the object;
 * ink goes into `ink`. Shapes follow the tool: a wedge is the hole left by the corner of a reed, three planes meeting
 * in the deepest point; a point ploughs a furrow and piles up burrs; a chisel leaves two walls and a sharp floor.
 */
import { clamp, clamp01, dcos, dsin, DEG } from '../../kernel/index.ts';
import type { Stroke } from '../../script/types.ts';
import { nearLine, node, pixelBox, type Frame } from './field.ts';
import type { Mark, Rule } from './types.ts';

export interface Surface {
  f: Frame;
  r: Float32Array;
  ink: Float32Array;
  seed: number;
}

// ---------------------------------------------------------------------------------------------------------------
// From sign to millimetres
// ---------------------------------------------------------------------------------------------------------------

/** Points of a stroke in the sign's own box, curves resolved into short straight pieces (centripetal Catmull-Rom). */
export function strokeLine(s: Stroke, steps = 7): number[] {
  const p = s.pts;
  const n = p.length >> 1;
  if (n < 2) return p.slice();
  if (!s.curve || n < 3) return s.closed ? [...p, p[0]!, p[1]!] : p.slice();
  const at = (i: number): [number, number] => {
    if (s.closed) {
      const k = ((i % n) + n) % n;
      return [p[k * 2]!, p[k * 2 + 1]!];
    }
    if (i < 0) return [2 * p[0]! - p[2]!, 2 * p[1]! - p[3]!];
    if (i >= n) return [2 * p[n * 2 - 2]! - p[n * 2 - 4]!, 2 * p[n * 2 - 1]! - p[n * 2 - 3]!];
    return [p[i * 2]!, p[i * 2 + 1]!];
  };
  const knot = (a: [number, number], b: [number, number]): number =>
    Math.max(1e-4, Math.sqrt(Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]))));
  const out: number[] = [];
  const spans = s.closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const t1 = knot(a, b);
    const t2 = t1 + knot(b, c);
    const t3 = t2 + knot(c, d);
    for (let k = 0; k < steps; k++) {
      const t = t1 + ((t2 - t1) * k) / steps;
      for (let q = 0; q < 2; q++) {
        const a1 = (a[q]! * (t1 - t) + b[q]! * t) / t1;
        const a2 = (b[q]! * (t2 - t) + c[q]! * (t - t1)) / (t2 - t1);
        const a3 = (c[q]! * (t3 - t) + d[q]! * (t - t2)) / (t3 - t2);
        const b1 = (a1 * (t2 - t) + a2 * t) / t2;
        const b2 = (a2 * (t3 - t) + a3 * (t - t1)) / (t3 - t1);
        out.push((b1 * (t2 - t) + b2 * (t - t1)) / (t2 - t1));
      }
    }
  }
  const last = at(spans);
  out.push(last[0], last[1]);
  return out;
}

/** Sign box to object coordinates. */
export function placer(m: Mark): (pts: ArrayLike<number>) => number[] {
  const cx = m.x + (m.glyph.width * m.size) / 2;
  const cy = m.y + m.size / 2;
  const c = dcos(m.angle * DEG);
  const s = dsin(m.angle * DEG);
  return (pts) => {
    const out = new Array<number>(pts.length);
    for (let k = 0; k + 1 < pts.length; k += 2) {
      const dx = (pts[k]! - m.glyph.width / 2) * m.size;
      const dy = (pts[k + 1]! - 0.5) * m.size;
      out[k] = cx + dx * c - dy * s;
      out[k + 1] = cy + dx * s + dy * c;
    }
    return out;
  };
}

export function lineLength(p: ArrayLike<number>): number {
  let s = 0;
  for (let k = 2; k + 1 < p.length; k += 2) s += Math.sqrt((p[k]! - p[k - 2]!) * (p[k]! - p[k - 2]!) + (p[k + 1]! - p[k - 1]!) * (p[k + 1]! - p[k - 1]!));
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// Reed in clay
// ---------------------------------------------------------------------------------------------------------------

/** Clay pushed aside rises next to the cut: up from the rim, highest a little way out, gone at four units. */
const lip = (x: number): number => (x >= 4 || x <= 0 ? 0 : 1.6875 * x * (1 - x / 4) * (1 - x / 4));

/** Geometry of one impression of the reed: direction, length, depth, slopes of the two walls, place of the deepest point. */
export interface Press {
  ux: number;
  uy: number;
  len: number;
  D: number;
  kRight: number;
  kLeft: number;
  deep: number;
}

/** Slope of the steep face at the head of a wedge. */
const HEAD = 3.4;

export function pressOf(x0: number, y0: number, x1: number, y1: number, depth: number): Press | undefined {
  const l = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
  if (l < 1e-6) return undefined;
  const ux = (x1 - x0) / l;
  const uy = (y1 - y0) / l;
  const D = Math.min(depth, l * 0.42);
  // Which side lies towards the lower right, where the reed leans.
  const lean = (-uy + ux) * 0.7071;
  return { ux, uy, len: Math.max(l, D * 1.9), D, kRight: 1.1 - 0.4 * lean, kLeft: 1.1 + 0.4 * lean, deep: D / HEAD };
}

/** Depth of a wedge's floor at a distance `u` from its head. */
export function floorOf(p: Press, u: number): number {
  const q = clamp01(1 - (u - p.deep) / (p.len - p.deep));
  return q * (0.5 + 0.5 * q) * p.D;
}

/** Straight stretches of a stroke, each made with one press of the reed; a curve becomes as many as it has corners. */
export function presses(stroke: Stroke, pts: number[]): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let q = 0; q + 3 < pts.length; q += stroke.curve ? 4 : 2) {
    const e = stroke.curve ? Math.min(q + 4, pts.length - 2) : q + 2;
    out.push([pts[q]!, pts[q + 1]!, pts[e]!, pts[e + 1]!]);
  }
  return out;
}

/**
 * One impression of the reed's corner from head (x0, y0) to tail. The head face is steep; the floor climbs to the
 * surface along the reed's edge; the wall away from the scribe's hand is steeper than the one under it.
 */
export function wedge(s: Surface, x0: number, y0: number, x1: number, y1: number, depth: number, turn: number): void {
  const { f, r } = s;
  const press = pressOf(x0, y0, x1, y1, depth);
  if (!press) return;
  const { ux, uy, len, D, kRight, kLeft, deep } = press;
  const rise = 0.11 * D;
  const unit = 0.3 * D;
  const reach = 4 * unit;
  const half = D / Math.min(kLeft, kRight) + reach;
  const ax = x0 - ux * reach;
  const ay = y0 - uy * reach;
  const bx = x0 + ux * (len + reach);
  const by = y0 + uy * (len + reach);
  const box = pixelBox(
    f,
    Math.min(ax, bx) - Math.abs(uy) * half,
    Math.min(ay, by) - Math.abs(ux) * half,
    Math.max(ax, bx) + Math.abs(uy) * half,
    Math.max(ay, by) + Math.abs(ux) * half,
  );
  if (!box) return;
  const span = 1 / (len - deep);
  for (let j = box[1]; j < box[3]; j++) {
    const py = f.y0 + (j + 0.5) * f.mm - y0;
    let p = j * f.w + box[0];
    for (let i = box[0]; i < box[2]; i++, p++) {
      const px = f.x0 + (i + 0.5) * f.mm - x0;
      const u = px * ux + py * uy;
      const v = py * ux - px * uy;
      const q = clamp01(1 - (u - deep) * span);
      const floor = q * (0.5 + 0.5 * q) * D;
      const k = v > 0 ? kRight : kLeft;
      const wall = floor - k * (v < 0 ? -v : v);
      const head = HEAD * (u + v * turn);
      if (wall > 0 && head > 0) {
        const z = -(wall < head ? wall : head);
        if (z < r[p]!) r[p] = z;
        continue;
      }
      const a = wall < 0 ? -wall / k : 0;
      const b = head < 0 ? -head / HEAD : 0;
      const c = u > len ? u - len : 0;
      const d = Math.sqrt(a * a + b * b + c * c);
      if (d < reach) r[p] = r[p]! + rise * (0.25 + (0.75 * floor) / D) * lip(d / unit);
    }
  }
}

/** The corner alone, set down without drawing out a tail: three faces, open to the right. */
function hook(s: Surface, cx: number, cy: number, radius: number, depth: number): void {
  const { f, r } = s;
  const D = Math.min(depth, radius * 0.85);
  const unit = 0.3 * D;
  const reach = radius * 1.4 + 4 * unit;
  const box = pixelBox(f, cx - reach, cy - reach, cx + reach, cy + reach);
  if (!box) return;
  // In-plane distance from the deepest point to each side of the triangle.
  const right = radius * 1.05;
  const left = radius * 0.5;
  for (let j = box[1]; j < box[3]; j++) {
    const y = f.y0 + (j + 0.5) * f.mm - cy;
    let p = j * f.w + box[0];
    for (let i = box[0]; i < box[2]; i++, p++) {
      const x = f.x0 + (i + 0.5) * f.mm - cx + radius * 0.3;
      const slant = 0.866 * (y < 0 ? -y : y) - 0.5 * x;
      const a = x / right;
      const b = slant / left;
      const z = D * (1 - (a > b ? a : b));
      if (z > 0) {
        if (-z < r[p]!) r[p] = -z;
        continue;
      }
      const da = x > right ? x - right : 0;
      const db = slant > left ? slant - left : 0;
      const d = Math.sqrt(da * da + db * db);
      if (d < 4 * unit) r[p] = r[p]! + 0.1 * D * lip(d / unit);
    }
  }
}

/** The round end of the reed, pressed in at a slant: tallies and old numerals. */
function punch(s: Surface, cx: number, cy: number, radius: number, depth: number): void {
  const { f, r } = s;
  const reach = radius * 1.7;
  const box = pixelBox(f, cx - reach, cy - reach, cx + reach, cy + reach);
  if (!box) return;
  for (let j = box[1]; j < box[3]; j++) {
    const y = (f.y0 + (j + 0.5) * f.mm - cy) / radius;
    let p = j * f.w + box[0];
    for (let i = box[0]; i < box[2]; i++, p++) {
      const x = (f.x0 + (i + 0.5) * f.mm - cx) / radius;
      const d = Math.sqrt(x * x + y * y);
      if (d < 1) {
        // Deepest on the upper side, where the reed's rim bites.
        const z = depth * Math.min(1, (1 - d) * 3.2) * (0.78 - 0.22 * y);
        r[p] = Math.min(r[p]!, -z);
      } else r[p] = r[p]! + 0.12 * depth * lip((d - 1) / 0.16);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Lines
// ---------------------------------------------------------------------------------------------------------------

/** Smooth one-dimensional noise along a stroke. */
function along(seed: number, row: number, s: number): number {
  const k = Math.floor(s);
  const t = s - k;
  const u = t * t * (3 - 2 * t);
  return node(seed, k, row) * (1 - u) + node(seed, k + 1, row) * u;
}

/** A blunt point dragged through damp clay (or lead): round floor, burrs thrown up on both sides. */
export function furrow(s: Surface, pts: number[], half: number, depth: number, burr: number, id: number): void {
  const len = lineLength(pts);
  const reach = half * 2.6;
  const n = nearLine(s.f, pts, reach, false);
  if (!n) return;
  const { r, f } = s;
  for (let j = 0, q = 0; j < n.h; j++) {
    let p = (j + n.j0) * f.w + n.i0;
    for (let i = 0; i < n.w; i++, q++, p++) {
      const d = n.dist[q]!;
      if (d >= reach) continue;
      const t = n.along[q]!;
      const press = 0.86 + 0.18 * along(s.seed, id, t / (half * 5));
      const out = Math.min(1, 0.45 + (len - t) / (half * 3));
      const z = depth * press * out;
      const x = d / half;
      if (x < 1) r[p] = Math.min(r[p]!, -z * (1 - x * x));
      else {
        const crumb = 0.6 + 0.9 * along(s.seed, id * 2 + (n.side[q]! > 0 ? 7001 : 9001), t / (half * 1.4));
        if (crumb > 0) r[p] = r[p]! + burr * z * crumb * lip((x - 1) / 0.34);
      }
    }
  }
}

/**
 * A letter cut in stone: two walls meeting in a sharp floor, a little uneven from blow to blow, ends squared off and
 * widened where the mason finished the stroke with the full edge of the chisel.
 */
function groove(s: Surface, pts: number[], closed: boolean, half: number, depth: number, serif: number, rough: number, id: number): void {
  const len = lineLength(pts);
  const reach = half * (1.25 + serif);
  const n = nearLine(s.f, pts, reach, !closed);
  if (!n) return;
  const { r, f } = s;
  const blow = half * 2.3;
  for (let j = 0, q = 0; j < n.h; j++) {
    let p = (j + n.j0) * f.w + n.i0;
    for (let i = 0; i < n.w; i++, q++, p++) {
      const d = n.dist[q]!;
      if (d >= reach) continue;
      const t = n.along[q]!;
      const end = closed ? 1e9 : Math.min(t, len - t);
      const e = end / (half * 1.6);
      const flare = e < 1 ? serif * (1 - e) * (1 - e) : 0;
      const wall = along(s.seed, id * 2 + (n.side[q]! > 0 ? 0 : 1), t / blow);
      const w = half * (1 + flare + rough * wall);
      const z = depth * (1 - d / w) * (1 + 0.5 * rough * along(s.seed, id + 5003, t / (blow * 0.6)));
      if (z > 0) r[p] = Math.min(r[p]!, -z);
    }
  }
}

/** A knife across the grain: narrow, one wall steeper, in and out in a single rocking movement. */
function notch(s: Surface, pts: number[], half: number, depth: number, id: number): void {
  const len = lineLength(pts);
  const n = nearLine(s.f, pts, half * 1.7, false);
  if (!n) return;
  const { r, f } = s;
  for (let j = 0, q = 0; j < n.h; j++) {
    let p = (j + n.j0) * f.w + n.i0;
    for (let i = 0; i < n.w; i++, q++, p++) {
      const t = n.along[q]!;
      const rock = Math.min(1, (0.25 + Math.min(t, len - t) / (half * 2.2)) / 1.25);
      const w = half * (n.side[q]! > 0 ? 1.25 : 0.75) * Math.sqrt(rock) * (1 + 0.1 * along(s.seed, id, t / (half * 1.5)));
      const z = depth * rock * (1 - n.dist[q]! / w);
      if (z > 0) r[p] = Math.min(r[p]!, -z);
    }
  }
}

/** Letters that stand up, as a die makes them: steep sides, soft top. */
function ridge(s: Surface, pts: number[], half: number, height: number): void {
  const n = nearLine(s.f, pts, half * 1.5, false);
  if (!n) return;
  const { r, f } = s;
  for (let j = 0, q = 0; j < n.h; j++) {
    let p = (j + n.j0) * f.w + n.i0;
    for (let i = 0; i < n.w; i++, q++, p++) {
      const x = n.dist[q]! / (half * 1.35);
      if (x >= 1) continue;
      const z = height * Math.min(1, 1.5 * (1 - x * x));
      if (z > r[p]!) r[p] = z;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Ink
// ---------------------------------------------------------------------------------------------------------------

/**
 * Ink from a nib that is wide in one direction. In space squeezed along the nib, the nib is a disc and the stroke is
 * everything within its radius, so thick and thin come out of the geometry.
 */
function penLine(s: Surface, pts: number[], wide: number, thin: number, nib: number, load: (t: number) => number, taper: number): void {
  const { f, ink } = s;
  const c = dcos(nib);
  const k = dsin(nib);
  const squeeze = thin / wide;
  const n = pts.length >> 1;
  const len = lineLength(pts);
  const q = new Float64Array(n * 2);
  let ax = Infinity;
  let ay = Infinity;
  let bx = -Infinity;
  let by = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    q[i * 2] = (x * c + y * k) * squeeze;
    q[i * 2 + 1] = y * c - x * k;
    ax = Math.min(ax, x);
    bx = Math.max(bx, x);
    ay = Math.min(ay, y);
    by = Math.max(by, y);
  }
  const reach = wide / 2 + f.mm;
  const box = pixelBox(f, ax - reach, ay - reach, bx + reach, by + reach);
  if (!box) return;
  const rad = thin / 2;
  // Half a pixel of soft edge, measured in the squeezed space.
  const soft = f.mm * (0.35 + 0.65 * squeeze);
  for (let j = box[1]; j < box[3]; j++) {
    const y = f.y0 + (j + 0.5) * f.mm;
    let p = j * f.w + box[0];
    for (let i = box[0]; i < box[2]; i++, p++) {
      const x = f.x0 + (i + 0.5) * f.mm;
      const a = (x * c + y * k) * squeeze;
      const b = y * c - x * k;
      let best = 1e9;
      let where = 0;
      let run = 0;
      for (let g = 0; g < Math.max(1, n - 1); g++) {
        const x0 = q[g * 2]!;
        const y0 = q[g * 2 + 1]!;
        const dx = n > 1 ? q[g * 2 + 2]! - x0 : 0;
        const dy = n > 1 ? q[g * 2 + 3]! - y0 : 0;
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? clamp01(((a - x0) * dx + (b - y0) * dy) / l2) : 0;
        const ex = a - x0 - t * dx;
        const ey = b - y0 - t * dy;
        const d = ex * ex + ey * ey;
        if (d < best) {
          best = d;
          where = run + t;
        }
        run++;
      }
      const t = n > 1 ? where / (n - 1) : 0;
      const d = Math.sqrt(best);
      const w = rad * (1 - taper * t * t);
      const cover = clamp01((w - d) / soft + 0.5);
      if (cover <= 0) continue;
      // Ink creeps to the rim of the stroke while it dries, and pools where the pen stops.
      const pool = 0.88 + 0.14 * clamp01(d / w) + 0.12 * clamp01((t * len - len + wide) / wide);
      const v = cover * load(t) * pool;
      if (v > ink[p]!) ink[p] = v;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Signs
// ---------------------------------------------------------------------------------------------------------------

/** Nibs: direction of the wide side in degrees, the narrow side as a share of it, and how much a stroke thins out. */
export const NIB = { pen: { angle: -40, thin: 0.36, taper: 0 }, brush: { angle: 55, thin: 0.72, taper: 0.55 } } as const;

/** Half the width in mm of the line a tool leaves at its widest; `D` is the depth of the cut. Wedges have no one width. */
export function halfWidth(m: Mark, weight: number, D: number): number {
  switch (m.tool) {
    case 'reed-clay':
      return D * 0.9;
    case 'point-clay':
      return clamp(m.size * 0.055, 0.22, 1.4) * weight;
    case 'chisel':
      return clamp(D * 0.85, m.size * 0.035, m.size * 0.09) * weight;
    case 'knife-wood':
      return clamp(D * 0.6, m.size * 0.035, m.size * 0.1) * weight;
    case 'pen':
      return m.size * 0.0575 * weight;
    case 'brush':
      return m.size * 0.075 * weight;
    case 'leaf-stylus':
      return clamp(m.size * 0.0175, 0.06, 0.175) * weight;
  }
}

/** Cut or write one sign. `order` is its place in the text: hands tire and pens run dry. */
export function applyMark(s: Surface, m: Mark, order: number): void {
  const place = placer(m);
  const jitter = (k: number, row: number): number => node(s.seed, order * 64 + k, row);
  m.glyph.strokes.forEach((stroke, k) => {
    const weight = stroke.weight ?? 1;
    const id = order * 64 + k;
    if (stroke.dot !== undefined) {
      const [cx, cy] = place(stroke.pts) as [number, number];
      const rad = stroke.dot * m.size;
      const D = Math.abs(m.depth) * weight;
      if (m.depth < 0) ridge(s, [cx, cy], rad, -m.depth);
      else if (m.tool === 'reed-clay') {
        if (stroke.dot < 0.13) hook(s, cx, cy, rad * 1.35, D * 0.9);
        else punch(s, cx, cy, rad, D);
      } else if (m.tool === 'pen' || m.tool === 'brush') penLine(s, [cx, cy], rad * 2, rad * 2, 0, () => 0.95, 0);
      else if (m.tool === 'leaf-stylus') {
        furrow(s, [cx, cy], rad, D, 0.1, id);
        penLine(s, [cx, cy], rad * 1.6, rad * 1.6, 0, () => 0.9, 0);
      } else if (m.tool === 'point-clay') furrow(s, [cx, cy], rad, D, 0.25, id);
      else groove(s, [cx, cy], true, rad, D, 0, 0.12, id);
      return;
    }
    const pts = place(strokeLine(stroke));
    if (m.depth < 0) {
      ridge(s, pts, m.size * 0.075 * weight, -m.depth);
      return;
    }
    const D = m.depth * weight * (1 + 0.12 * jitter(k, 1));
    switch (m.tool) {
      case 'reed-clay':
        for (const [x0, y0, x1, y1] of presses(stroke, pts)) wedge(s, x0, y0, x1, y1, D, 0.16 * jitter(k, 2) + 0.1);
        break;
      case 'point-clay':
        furrow(s, pts, halfWidth(m, weight, D), D, 0.3, id);
        break;
      case 'chisel':
        groove(s, pts, !!stroke.closed, halfWidth(m, weight, D), D, 0.45, 0.13, id);
        break;
      case 'knife-wood':
        notch(s, pts, halfWidth(m, weight, D), D, id);
        break;
      case 'pen': {
        const dip = 0.72 + 0.28 * (1 - ((order * 3 + k + 11) % 31) / 31);
        const wide = 2 * halfWidth(m, weight, D);
        penLine(s, pts, wide, wide * NIB.pen.thin, NIB.pen.angle * DEG, (t) => dip * (1 - 0.1 * t), 0);
        break;
      }
      case 'brush': {
        const wide = 2 * halfWidth(m, weight, D);
        penLine(s, pts, wide, wide * NIB.brush.thin, NIB.brush.angle * DEG, (t) => 1 - 0.22 * t, NIB.brush.taper);
        break;
      }
      case 'leaf-stylus': {
        const wide = 2 * halfWidth(m, weight, D);
        furrow(s, pts, wide * 0.8, D, 0.15, id);
        penLine(s, pts, wide, wide, 0, () => 0.92, 0);
        break;
      }
    }
  });
}

/** Guide lines: a string or the reed's edge pressed into clay, a scratched line in anything harder. */
export function applyRule(s: Surface, rule: Rule, soft: boolean, id: number): void {
  const dx = rule.x1 - rule.x0;
  const dy = rule.y1 - rule.y0;
  const len = Math.sqrt(dx * dx + dy * dy);
  const n = Math.max(2, Math.ceil(len / 9));
  const pts: number[] = [];
  const sway = Math.min(0.3, len * 0.004);
  for (let k = 0; k <= n; k++) {
    const w = sway * node(s.seed, k, 40000 + id);
    pts.push(rule.x0 + (dx * k) / n - (dy / len) * w, rule.y0 + (dy * k) / n + (dx / len) * w);
  }
  if (soft) furrow(s, pts, rule.depth * 1.1, rule.depth, 0.18, 50000 + id);
  else groove(s, pts, false, rule.depth * 0.9, rule.depth, 0, 0.18, 50000 + id);
}
