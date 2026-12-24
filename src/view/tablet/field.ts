/**
 * Rasters in millimetre space: noise, blurs, distances. Nothing here knows about tablets.
 *
 * Everything random is anchored to object coordinates and not to pixels, so the same object looks the same at every
 * resolution and two fragments of it agree along their break.
 */
import { clamp, dcos, dsin, smoothstep, type Rng } from '../../kernel/index.ts';

/** Where a raster lies in object space. */
export interface Frame {
  w: number;
  h: number;
  /** Millimetres per pixel. */
  mm: number;
  /** Object coordinates of the outer corner of pixel (0, 0). */
  x0: number;
  y0: number;
}

export const field = (f: Frame): Float32Array => new Float32Array(f.w * f.h);

/** A plain 32-bit seed for the inner loops below. */
export const seedOf = (rng: Rng, ...path: (string | number)[]): number => rng.fork(...path).key[0] | 0;

/** Value in [-1, 1) that belongs to a lattice node. */
export function node(seed: number, i: number, j: number): number {
  let h = (Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1)) + seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) | 0) / 2147483648;
}

/** Column indices and cubic B-spline weights that carry lattice nodes to pixel centres. */
function spline(n: number, mm: number, origin: number, cell: number): { first: number; idx: Int32Array; wt: Float32Array; nodes: number } {
  const idx = new Int32Array(n);
  const wt = new Float32Array(n * 4);
  const first = Math.floor((origin + 0.5 * mm) / cell) - 1;
  for (let i = 0; i < n; i++) {
    const u = (origin + (i + 0.5) * mm) / cell;
    const k = Math.floor(u);
    const t = u - k;
    const s = 1 - t;
    idx[i] = k - 1 - first;
    wt[i * 4] = (s * s * s) / 6;
    wt[i * 4 + 1] = (3 * t * t * t - 6 * t * t + 4) / 6;
    wt[i * 4 + 2] = (3 * s * s * s - 6 * s * s + 4) / 6;
    wt[i * 4 + 3] = (t * t * t) / 6;
  }
  return { first, idx, wt, nodes: idx[n - 1]! + 4 };
}

/** Upsample a node grid onto a raster and add it, scaled. Smooth to the second derivative: raking light shows less. */
function addNodes(out: Float32Array, f: Frame, x: ReturnType<typeof spline>, y: ReturnType<typeof spline>, nodes: Float32Array, gain: number): void {
  const { w, h } = f;
  const lw = x.nodes;
  const row = new Float32Array(lw);
  const { idx, wt } = x;
  for (let j = 0, p = 0; j < h; j++) {
    const r0 = y.idx[j]! * lw;
    const r1 = r0 + lw;
    const r2 = r1 + lw;
    const r3 = r2 + lw;
    const a = y.wt[j * 4]! * gain;
    const b = y.wt[j * 4 + 1]! * gain;
    const c = y.wt[j * 4 + 2]! * gain;
    const d = y.wt[j * 4 + 3]! * gain;
    for (let i = 0; i < lw; i++) row[i] = a * nodes[r0 + i]! + b * nodes[r1 + i]! + c * nodes[r2 + i]! + d * nodes[r3 + i]!;
    for (let i = 0, k = 0; i < w; i++, k += 4, p++) {
      const q = idx[i]!;
      out[p] = out[p]! + row[q]! * wt[k]! + row[q + 1]! * wt[k + 1]! + row[q + 2]! * wt[k + 2]! + row[q + 3]! * wt[k + 3]!;
    }
  }
}

/** Uniform node values lose this much spread in the spline; noise amplitudes below are standard deviations. */
const SPLINE_GAIN = 3.6;

/**
 * Add band-limited noise with features about `cellX` by `cellY` millimetres and standard deviation `sd`. Detail finer
 * than the raster can hold is left out rather than aliased.
 */
export function addNoise(out: Float32Array, f: Frame, seed: number, cellX: number, cellY: number, sd: number): void {
  const gain = sd * SPLINE_GAIN * smoothstep(Math.min(cellX, cellY) / f.mm, 0.7, 1.6);
  if (gain === 0) return;
  const x = spline(f.w, f.mm, f.x0, cellX);
  const y = spline(f.h, f.mm, f.y0, cellY);
  const nodes = new Float32Array(x.nodes * y.nodes);
  for (let j = 0, p = 0; j < y.nodes; j++) for (let i = 0; i < x.nodes; i++, p++) nodes[p] = node(seed, i + x.first, j + y.first);
  addNodes(out, f, x, y, nodes, gain);
}

/** Sum of octaves starting at features of `cell` mm, total standard deviation about `sd`. */
export function addFbm(out: Float32Array, f: Frame, seed: number, cell: number, octaves: number, sd: number, gain = 0.5, stretch = 1): void {
  let total = 0;
  for (let o = 0, a = 1; o < octaves; o++, a *= gain) total += a * a;
  let a = sd / Math.sqrt(total);
  for (let o = 0; o < octaves; o++) {
    addNoise(out, f, seed + o * 7919, cell * stretch, cell, a);
    cell *= 0.5;
    a *= gain;
  }
}

export function fbm(f: Frame, seed: number, cell: number, octaves: number, sd = 1, gain = 0.5, stretch = 1): Float32Array {
  const out = field(f);
  addFbm(out, f, seed, cell, octaves, sd, gain, stretch);
  return out;
}

/** Noise stretched along any direction: tool marks, drawn metal, brushing. `along` and `across` are feature sizes in mm. */
export function addStreaks(out: Float32Array, f: Frame, seed: number, angle: number, along: number, across: number, sd: number): void {
  const fade = smoothstep(across / f.mm, 0.7, 1.6);
  if (fade === 0) return;
  const gain = sd * fade * 2.6;
  const c = dcos(angle);
  const s = dsin(angle);
  for (let j = 0, p = 0; j < f.h; j++) {
    const y = f.y0 + (j + 0.5) * f.mm;
    for (let i = 0; i < f.w; i++, p++) {
      const x = f.x0 + (i + 0.5) * f.mm;
      const u = (x * c + y * s) / along;
      const v = (y * c - x * s) / across;
      const a = Math.floor(u);
      const b = Math.floor(v);
      const fu = u - a;
      const fv = v - b;
      const su = fu * fu * (3 - 2 * fu);
      const sv = fv * fv * (3 - 2 * fv);
      const n0 = node(seed, a, b) * (1 - su) + node(seed, a + 1, b) * su;
      const n1 = node(seed, a, b + 1) * (1 - su) + node(seed, a + 1, b + 1) * su;
      out[p] = out[p]! + gain * (n0 + (n1 - n0) * sv);
    }
  }
}

/** Unsmoothed speckle, one value per node: the finest grain a raster can show. */
export function addSpeckle(out: Float32Array, f: Frame, seed: number, cell: number, sd: number): void {
  const c = Math.max(cell, f.mm);
  const col = new Int32Array(f.w);
  for (let i = 0; i < f.w; i++) col[i] = Math.imul(Math.floor((f.x0 + (i + 0.5) * f.mm) / c), 0x27d4eb2d);
  const k = (sd * 1.732) / 2147483648;
  for (let j = 0, p = 0; j < f.h; j++) {
    const row = Math.imul(Math.floor((f.y0 + (j + 0.5) * f.mm) / c), 0x165667b1);
    for (let i = 0; i < f.w; i++, p++) {
      let h = (col[i]! ^ row) + seed;
      h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      out[p] = out[p]! + k * ((h ^ (h >>> 16)) | 0);
    }
  }
}

/** Evaluate a slow function on a coarse grid of `cell` mm and spread it smoothly over the raster. */
export function spread(f: Frame, cell: number, at: (x: number, y: number) => number): Float32Array {
  const out = field(f);
  const x = spline(f.w, f.mm, f.x0, cell);
  const y = spline(f.h, f.mm, f.y0, cell);
  const nodes = new Float32Array(x.nodes * y.nodes);
  for (let j = 0, p = 0; j < y.nodes; j++) for (let i = 0; i < x.nodes; i++, p++) nodes[p] = at((i + x.first) * cell, (j + y.first) * cell);
  addNodes(out, f, x, y, nodes, 1);
  return out;
}

/** Several slow quantities at once; `at` fills `v` with one value per output field. */
export function spreadMany(f: Frame, cell: number, n: number, at: (x: number, y: number, v: number[]) => void): Float32Array[] {
  const x = spline(f.w, f.mm, f.x0, cell);
  const y = spline(f.h, f.mm, f.y0, cell);
  const nodes = Array.from({ length: n }, () => new Float32Array(x.nodes * y.nodes));
  const v = new Array<number>(n).fill(0);
  for (let j = 0, p = 0; j < y.nodes; j++)
    for (let i = 0; i < x.nodes; i++, p++) {
      at((i + x.first) * cell, (j + y.first) * cell, v);
      for (let k = 0; k < n; k++) nodes[k]![p] = v[k]!;
    }
  return nodes.map((g) => {
    const out = field(f);
    addNodes(out, f, x, y, g, 1);
    return out;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Blur
// ---------------------------------------------------------------------------------------------------------------

/** One running mean of width 2r + 1 plus a fractional pixel on each side, along rows. */
function meanRows(src: Float32Array, dst: Float32Array, w: number, h: number, r: number, frac: number): void {
  const k = 1 / (2 * r + 1 + 2 * frac);
  const line = new Float32Array(w + 2 * r + 4);
  const e = r + 1;
  for (let j = 0; j < h; j++) {
    const o = j * w;
    for (let i = 0; i < w; i++) line[i + e] = src[o + i]!;
    line.fill(src[o]!, 0, e);
    line.fill(src[o + w - 1]!, w + e);
    let acc = 0;
    for (let i = 1; i <= 2 * r + 1; i++) acc += line[i]!;
    for (let i = 0; i < w; i++) {
      const a = line[i]!;
      const b = line[i + 2 * r + 2]!;
      dst[o + i] = (acc + frac * (a + b)) * k;
      acc += b - line[i + 1]!;
    }
  }
}

function meanColumns(src: Float32Array, dst: Float32Array, w: number, h: number, r: number, frac: number): void {
  const k = 1 / (2 * r + 1 + 2 * frac);
  const acc = new Float64Array(w);
  const at = (j: number): number => clamp(j, 0, h - 1) * w;
  for (let j = -r; j <= r; j++) {
    const o = at(j);
    for (let i = 0; i < w; i++) acc[i] = acc[i]! + src[o + i]!;
  }
  for (let j = 0; j < h; j++) {
    const o = j * w;
    const up = at(j - r - 1);
    const down = at(j + r + 1);
    const out = at(j - r);
    for (let i = 0; i < w; i++) {
      const b = src[down + i]!;
      dst[o + i] = (acc[i]! + frac * (src[up + i]! + b)) * k;
      acc[i] = acc[i]! + b - src[out + i]!;
    }
  }
}

function tap3(a: Float32Array, w: number, h: number, k: number): void {
  const c = 1 - 2 * k;
  for (let j = 0; j < h; j++) {
    let prev = a[j * w]!;
    for (let p = j * w, end = p + w - 1; p < end; p++) {
      const here = a[p]!;
      a[p] = c * here + k * (prev + a[p + 1]!);
      prev = here;
    }
  }
  const above = a.slice(0, w);
  for (let j = 0; j + 1 < h; j++)
    for (let i = 0, p = j * w; i < w; i++, p++) {
      const here = a[p]!;
      a[p] = c * here + k * (above[i]! + a[p + w]!);
      above[i] = here;
    }
}

/** Gaussian blur in place, `sigma` in pixels. Three extended running means, so the cost does not depend on sigma. */
export function blur(a: Float32Array, w: number, h: number, sigma: number): Float32Array {
  if (sigma <= 0.05) return a;
  if (sigma < 0.7) {
    tap3(a, w, h, (sigma * sigma) / 2);
    return a;
  }
  const v = (sigma * sigma) / 3;
  const r = Math.floor((Math.sqrt(12 * v + 1) - 1) / 2);
  const frac = ((2 * r + 1) * (r * (r + 1) - 3 * v)) / (6 * (v - (r + 1) * (r + 1)));
  const b = new Float32Array(a.length);
  meanRows(a, b, w, h, r, frac);
  meanRows(b, a, w, h, r, frac);
  meanRows(a, b, w, h, r, frac);
  meanColumns(b, a, w, h, r, frac);
  meanColumns(a, b, w, h, r, frac);
  meanColumns(b, a, w, h, r, frac);
  return a;
}

/** Blurred copy; wide blurs are done on a smaller raster, which the eye cannot tell from the real thing. */
export function blurred(a: Float32Array, w: number, h: number, sigma: number): Float32Array {
  if (sigma < 5) return blur(a.slice(), w, h, sigma);
  const s = Math.min(8, Math.floor(sigma / 2.5));
  const lw = Math.ceil(w / s);
  const lh = Math.ceil(h / s);
  const low = new Float32Array(lw * lh);
  for (let j = 0; j < lh; j++) {
    const y1 = Math.min(h, (j + 1) * s);
    for (let i = 0; i < lw; i++) {
      const x1 = Math.min(w, (i + 1) * s);
      let t = 0;
      for (let y = j * s; y < y1; y++) for (let x = i * s; x < x1; x++) t += a[y * w + x]!;
      low[j * lw + i] = t / ((y1 - j * s) * (x1 - i * s));
    }
  }
  // The spline below smooths by a third of a cell, the averaging above by a twelfth (variances in cells).
  blur(low, lw, lh, Math.sqrt(Math.max(0, (sigma * sigma) / (s * s) - 5 / 12)));
  const out = new Float32Array(w * h);
  // Lattice nodes at cell centres: shift the frame by half a cell; clamp by padding one node on each side.
  const pw = lw + 4;
  const ph = lh + 4;
  const pad = new Float32Array(pw * ph);
  for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) pad[j * pw + i] = low[clamp(j - 2, 0, lh - 1) * lw + clamp(i - 2, 0, lw - 1)]!;
  const x = spline(w, 1, -s / 2, s);
  const y = spline(h, 1, -s / 2, s);
  const nodes = new Float32Array(x.nodes * y.nodes);
  for (let j = 0; j < y.nodes; j++)
    for (let i = 0; i < x.nodes; i++) nodes[j * x.nodes + i] = pad[clamp(j + y.first + 2, 0, ph - 1) * pw + clamp(i + x.first + 2, 0, pw - 1)]!;
  addNodes(out, { w, h, mm: 1, x0: 0, y0: 0 }, x, y, nodes, 1);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Lines and polygons
// ---------------------------------------------------------------------------------------------------------------

/** Pixels within reach of a polyline: distance to it, where along it (mm from the start), and which side. */
export interface Near {
  /** Pixel rectangle covered. */
  i0: number;
  j0: number;
  w: number;
  h: number;
  /** Distance in mm, `reach` where nothing is near. Beyond an open end cut square, the larger of the two offsets. */
  dist: Float32Array;
  along: Float32Array;
  /** +1 to the right of the direction of travel, -1 to the left. */
  side: Int8Array;
}

const scratch: { dist: Float32Array; along: Float32Array; side: Int8Array } = {
  dist: new Float32Array(0),
  along: new Float32Array(0),
  side: new Int8Array(0),
};

/**
 * Distance to a polyline in object coordinates. The result lives in shared scratch memory and is valid until the next
 * call. Returns undefined when nothing falls on the raster.
 */
export function nearLine(f: Frame, pts: ArrayLike<number>, reach: number, square: boolean): Near | undefined {
  const n = pts.length >> 1;
  let ax = Infinity;
  let ay = Infinity;
  let bx = -Infinity;
  let by = -Infinity;
  for (let k = 0; k < n; k++) {
    ax = Math.min(ax, pts[k * 2]!);
    bx = Math.max(bx, pts[k * 2]!);
    ay = Math.min(ay, pts[k * 2 + 1]!);
    by = Math.max(by, pts[k * 2 + 1]!);
  }
  const box = pixelBox(f, ax - reach, ay - reach, bx + reach, by + reach);
  if (!box) return undefined;
  const [i0, j0, i1, j1] = box;
  const w = i1 - i0;
  const h = j1 - j0;
  if (scratch.dist.length < w * h) {
    scratch.dist = new Float32Array(w * h * 2);
    scratch.along = new Float32Array(w * h * 2);
    scratch.side = new Int8Array(w * h * 2);
  }
  const { dist, along, side } = scratch;
  dist.fill(reach, 0, w * h);
  // Out of reach there is nothing to say, but it must not be what the last line left there.
  along.fill(0, 0, w * h);
  side.fill(1, 0, w * h);
  let s0 = 0;
  for (let k = 0; k + 1 < Math.max(n, 2); k++) {
    const x0 = pts[k * 2]!;
    const y0 = pts[k * 2 + 1]!;
    const x1 = n > 1 ? pts[k * 2 + 2]! : x0;
    const y1 = n > 1 ? pts[k * 2 + 3]! : y0;
    const len = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
    const ux = len > 1e-9 ? (x1 - x0) / len : 1;
    const uy = len > 1e-9 ? (y1 - y0) / len : 0;
    const b = pixelBox(f, Math.min(x0, x1) - reach, Math.min(y0, y1) - reach, Math.max(x0, x1) + reach, Math.max(y0, y1) + reach);
    if (b) {
      const openStart = square && k === 0;
      const openEnd = square && k === n - 2;
      for (let j = b[1]; j < b[3]; j++) {
        const py = f.y0 + (j + 0.5) * f.mm - y0;
        let p = (j - j0) * w + (b[0] - i0);
        for (let i = b[0]; i < b[2]; i++, p++) {
          const px = f.x0 + (i + 0.5) * f.mm - x0;
          const u = px * ux + py * uy;
          const v = py * ux - px * uy;
          let d = v < 0 ? -v : v;
          let t = u;
          if (u < 0) {
            d = openStart ? Math.max(d, -u) : Math.sqrt(d * d + u * u);
            t = 0;
          } else if (u > len) {
            const e = u - len;
            d = openEnd ? Math.max(d, e) : Math.sqrt(d * d + e * e);
            t = len;
          }
          if (d < dist[p]!) {
            dist[p] = d;
            along[p] = s0 + t;
            side[p] = v < 0 ? -1 : 1;
          }
        }
      }
    }
    s0 += len;
  }
  return { i0, j0, w, h, dist, along, side };
}

/** Pixel rectangle [i0, j0, i1, j1) covering a rectangle in object coordinates, or undefined when it misses the raster. */
export function pixelBox(f: Frame, ax: number, ay: number, bx: number, by: number): [number, number, number, number] | undefined {
  const i0 = Math.max(0, Math.floor((ax - f.x0) / f.mm));
  const j0 = Math.max(0, Math.floor((ay - f.y0) / f.mm));
  const i1 = Math.min(f.w, Math.ceil((bx - f.x0) / f.mm));
  const j1 = Math.min(f.h, Math.ceil((by - f.y0) / f.mm));
  return i0 < i1 && j0 < j1 ? [i0, j0, i1, j1] : undefined;
}

/** Even-odd fill of a closed polygon in object coordinates, sampled at pixel centres: 1 inside, 0 outside. */
export function fillPolygon(f: Frame, pts: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(f.w * f.h);
  const n = pts.length >> 1;
  const rows: number[][] = Array.from({ length: f.h }, () => []);
  for (let k = 0; k < n; k++) {
    const m = (k + 1) % n;
    let xa = (pts[k * 2]! - f.x0) / f.mm - 0.5;
    let ya = (pts[k * 2 + 1]! - f.y0) / f.mm - 0.5;
    let xb = (pts[m * 2]! - f.x0) / f.mm - 0.5;
    let yb = (pts[m * 2 + 1]! - f.y0) / f.mm - 0.5;
    if (ya === yb) continue;
    if (ya > yb) {
      [xa, xb] = [xb, xa];
      [ya, yb] = [yb, ya];
    }
    const slope = (xb - xa) / (yb - ya);
    for (let j = Math.max(0, Math.ceil(ya)); j < Math.min(f.h, Math.ceil(yb)); j++) rows[j]!.push(xa + (j - ya) * slope);
  }
  for (let j = 0; j < f.h; j++) {
    const xs = rows[j]!.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil(xs[k]!));
      const b = Math.min(f.w, Math.ceil(xs[k + 1]!));
      if (b > a) out.fill(1, j * f.w + a, j * f.w + b);
    }
  }
  return out;
}
