/**
 * The working state of one object while it is being made and unmade, and the small acts of damage that all substances
 * share: pits, cracks, flakes, roots, crusts. Each act changes geometry; colour follows from what it exposes.
 */
import { dcos, dpow, dsin, type Rng, TAU } from '../../kernel/index.ts';
import type { Body } from './body.ts';
import type { Piece } from './breaks.ts';
import { nearLine, node, pixelBox, seedOf, type Frame } from './field.ts';
import type { ObjectSpec, Relief } from './types.ts';

export interface Ground {
  spec: ObjectSpec;
  body: Body;
  piece: Piece;
  f: Frame;
  /** Random stream of the whole object, shared by its fragments. */
  rng: Rng;
  /** Millimetres inside the silhouette. */
  edge: Float32Array;
  /** Cuts, losses and growths in mm relative to the skin as made. */
  r: Float32Array;
  /** Texture of the substance itself in mm. Colour follows it; the cuts are kept out so that signs never tint. */
  tex: Float32Array;
  /** Local wear, 0 as made, 1 skin gone. */
  wear: Float32Array;
  /** 0..1 inner substance laid open. */
  bare: Float32Array;
  /** Depth into a fracture face: 0 not a break, up to 1 at its foot. */
  core: Float32Array;
  /** 0..1 dirt, soot, stain. */
  dirt: Float32Array;
  /** 0..1 pale mineral crust. */
  crust: Float32Array;
  /** Fire: up to 1 reddened, down to -1 blackened. */
  fire: Float32Array;
  /** The substance's own two pigments, see `Palette`. */
  first: Float32Array;
  second: Float32Array;
  /** 0..1 clean metal. */
  metal: Float32Array;
  ink: Float32Array;
  /** Where cracks run. */
  cracks: Relief['cracks'];
}

/** Visit cells of a grid in object coordinates that touch the raster; each cell has its own stream. */
export function scatter(g: Ground, name: string, cell: number, visit: (x: number, y: number, rng: Rng) => void, count: number): void {
  const { f } = g;
  const base = g.rng.fork('scatter', name);
  const i0 = Math.floor(f.x0 / cell);
  const j0 = Math.floor(f.y0 / cell);
  const i1 = Math.floor((f.x0 + f.w * f.mm) / cell);
  const j1 = Math.floor((f.y0 + f.h * f.mm) / cell);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const rng = base.fork(i, j);
      for (let n = rng.poisson(count); n > 0; n--) visit((i + rng.float()) * cell, (j + rng.float()) * cell, rng);
    }
}

export function pixelAt(f: Frame, x: number, y: number): number {
  const i = Math.floor((x - f.x0) / f.mm);
  const j = Math.floor((y - f.y0) / f.mm);
  return i < 0 || j < 0 || i >= f.w || j >= f.h ? -1 : j * f.w + i;
}

/** An oval hollow (depth > 0) or bump (depth < 0) with a slightly irregular rim. */
export function dent(g: Ground, x: number, y: number, a: number, b: number, turn: number, depth: number, dirt: number): void {
  const { f, tex } = g;
  if (a < f.mm * 0.6) return;
  const c = dcos(turn);
  const s = dsin(turn);
  const box = pixelBox(f, x - a, y - a, x + a, y + a);
  if (!box) return;
  for (let j = box[1]; j < box[3]; j++) {
    const dy = f.y0 + (j + 0.5) * f.mm - y;
    let p = j * f.w + box[0];
    for (let i = box[0]; i < box[2]; i++, p++) {
      const dx = f.x0 + (i + 0.5) * f.mm - x;
      const u = (dx * c + dy * s) / a;
      const v = (dy * c - dx * s) / b;
      const d = u * u + v * v + 0.35 * u * v * (u + v);
      if (d >= 1) continue;
      const k = 1 - d;
      tex[p] = tex[p]! - depth * k * (2 - k);
      if (dirt > 0) g.dirt[p] = Math.max(g.dirt[p]!, dirt * k);
    }
  }
}

/** Pits over the whole face, `count` per square centimetre at full wear, small ones far commoner than large ones. */
export function pits(g: Ground, name: string, o: { fresh: number; worn: number; min: number; max: number; depth: number; dirt?: number; long?: number }): void {
  const top = o.fresh + o.worn * 1.2;
  if (top <= 0) return;
  const cell = Math.max(3, o.max * 4);
  scatter(
    g,
    name,
    cell,
    (x, y, rng) => {
      const size = o.min * dpow(o.max / o.min, dpow(rng.float(), 2.4));
      const turn = rng.float() * TAU;
      const flat = rng.range(0.55, 1);
      const gate = rng.float();
      const deep = rng.range(0.6, 1.2);
      const p = pixelAt(g.f, x, y);
      const w = p < 0 ? g.spec.wear : g.wear[p]!;
      if (gate * top > o.fresh + o.worn * w) return;
      const a = size * (o.long ?? 1);
      dent(g, x, y, a, size * flat, turn, o.depth * size * deep, o.dirt ?? 0);
    },
    (top * cell * cell) / 100,
  );
}

/** A wandering polyline, for cracks and roots. */
export function wander(rng: Rng, x: number, y: number, heading: number, length: number, step: number, stray: number): number[] {
  const pts = [x, y];
  let bend = 0;
  for (let s = 0; s < length; s += step) {
    bend = bend * 0.72 + rng.gauss(0, stray);
    const a = heading + bend;
    x += dcos(a) * step;
    y += dsin(a) * step;
    pts.push(x, y);
  }
  return pts;
}

/** A crack: narrow, deep, tapering to nothing, its lips slightly rounded. */
export function crack(g: Ground, pts: number[], width: number, depth: number, id: number): void {
  g.cracks.push({ pts, width });
  // Its width varies by a quarter, and its lips reach a little over twice as far as that.
  const n = nearLine(g.f, pts, Math.max(width * 1.25, g.f.mm * 0.75) * 2.2, false);
  if (!n) return;
  let len = 0;
  for (let k = 2; k < pts.length; k += 2) len += Math.sqrt((pts[k]! - pts[k - 2]!) * (pts[k]! - pts[k - 2]!) + (pts[k + 1]! - pts[k - 1]!) * (pts[k + 1]! - pts[k - 1]!));
  const seed = seedOf(g.rng, 'crack', id);
  // Never thinner than the raster can show, but then shallower, so that hairlines stay hairlines.
  for (let j = 0, q = 0; j < n.h; j++) {
    let p = (j + n.j0) * g.f.w + n.i0;
    for (let i = 0; i < n.w; i++, q++, p++) {
      const t = n.along[q]! / len;
      const k = Math.floor(n.along[q]! / 1.3);
      const u = n.along[q]! / 1.3 - k;
      const vary = 0.75 + 0.5 * (node(seed, k, 0) * (1 - u) + node(seed, k + 1, 0) * u);
      const w = width * vary * (1 - t * t);
      const shown = Math.max(w, g.f.mm * 0.75);
      const d = n.dist[q]! / shown;
      if (d >= 2.2) continue;
      const cut = depth * (w / shown) * (d < 1 ? 1 - d * 0.55 : 0.45 * (1 - (d - 1) / 1.2) * (1 - (d - 1) / 1.2));
      g.tex[p] = g.tex[p]! - cut;
      if (d < 1) g.dirt[p] = Math.max(g.dirt[p]!, 0.55 * (w / shown) * (1 - d));
    }
  }
}

/**
 * Weight 1 inside an irregular patch, 0 outside, with an edge `soft` wide (as a share of the radius). The rim follows
 * noise, so that no damage is ever a circle.
 */
export function patch(g: Ground, x: number, y: number, r: number, ragged: number, soft: number, seed: number, act: (p: number, weight: number, depthInside: number) => void): void {
  const { f } = g;
  const reach = r * (1 + ragged * 1.3) + soft * r;
  const box = pixelBox(f, x - reach, y - reach, x + reach, y + reach);
  if (!box) return;
  const c1 = r * 0.55;
  const c2 = r * 0.2;
  const c3 = Math.max(r * 0.07, f.mm * 2);
  const at = (px: number, py: number, c: number, s: number): number => {
    const u = px / c;
    const v = py / c;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const sa = a * a * (3 - 2 * a);
    const sb = b * b * (3 - 2 * b);
    return (node(s, i, j) * (1 - sa) + node(s, i + 1, j) * sa) * (1 - sb) + (node(s, i, j + 1) * (1 - sa) + node(s, i + 1, j + 1) * sa) * sb;
  };
  for (let j = box[1]; j < box[3]; j++) {
    const py = f.y0 + (j + 0.5) * f.mm;
    let p = j * f.w + box[0];
    for (let i = box[0]; i < box[2]; i++, p++) {
      const px = f.x0 + (i + 0.5) * f.mm;
      const d = Math.sqrt((px - x) * (px - x) + (py - y) * (py - y)) / r;
      if (d > 1 + ragged * 1.3) continue;
      const inside = 1 - d + ragged * (0.62 * at(px, py, c1, seed) + 0.36 * at(px, py, c2, seed + 1) + 0.22 * at(px, py, c3, seed + 2));
      if (inside <= 0) continue;
      act(p, soft > 0 ? Math.min(1, inside / soft) : 1, inside);
    }
  }
}
