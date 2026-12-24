/**
 * The hand copy: the drawing an epigrapher publishes beside the photograph. Outline, signs in clean ink, hatching where
 * the surface is lost, dots for strokes that can only be guessed at.
 *
 * It is drawn from the object and not from the text. Every stroke is looked for in the height field, or in what is left of
 * the ink, and whatever cannot be found there is not drawn. Pure and deterministic.
 */
import { clamp, clamp01, dcos, dsin, DEG, smoothstep } from '../../kernel/index.ts';
import type { Stroke } from '../../script/types.ts';
import { bodyOf, skinOf, USUAL, wobble, type Shape } from './body.ts';
import { area2, contours, simplify } from './contour.ts';
import { floorOf, halfWidth, lineLength, NIB, placer, presses, pressOf, strokeLine } from './cut.ts';
import { blur, node, type Frame } from './field.ts';
import { makeRelief } from './relief.ts';
import type { Mark, ObjectSpec, Relief } from './types.ts';
import { unitOf } from './weather.ts';

export interface CopyOptions {
  /** The object as `makeRelief` made it, if it is at hand; otherwise a small one is made for the purpose. */
  relief?: Relief;
  /** Thickness of the thinnest line in mm. By default it goes with the size of the signs. */
  pen?: number;
  /** Only the drawing, in object millimetres, to be laid over a photograph. */
  bare?: boolean;
  /** Add a scale below the drawing. */
  scale?: boolean;
}

/** Shares of the strokes of one sign that are clear, doubtful and gone. */
export interface Legibility {
  mark: number;
  clear: number;
  doubtful: number;
  lost: number;
}

/** What is left of a stroke at one place: 2 clear, 1 a trace, 0 nothing. */
type State = 0 | 1 | 2;

/** One stroke, or one press of the reed, as found on the object. */
interface Found {
  mark: number;
  stroke: number;
  /** Points along it in mm, evenly spaced, what is left at each, and half its width there. */
  pts: number[];
  state: State[];
  half: number[];
  /** How much each point matters for reading the sign: the shallow tail of a wedge does little. */
  weight?: number[];
  /** Drawn from point `a` to point `b`, clear or dotted. */
  runs: { a: number; b: number; state: State }[];
  shape: 'line' | 'wedge' | 'dot' | 'corner';
  depth: number;
  closed?: boolean;
}

/** Share of the depth (or of the blackness) that must be left for a stroke to be read, and to be suspected. */
const CLEAR = 0.3;
const TRACE = 0.15;
/** A clear stroke is this much deeper than the pits around it. */
const OVER = 1.7;
/** Wedges are drawn a little leaner than they are, or crowded signs run together. */
const LEAN = 0.8;

// ---------------------------------------------------------------------------------------------------------------
// Looking for strokes
// ---------------------------------------------------------------------------------------------------------------

class Eyes {
  private readonly r: Relief;
  private readonly skin: Float32Array;
  /** Where strokes were made: no use as ground to measure other strokes against. */
  private readonly taken: Uint8Array;
  /** Usual height of the ground between the signs, over the skin the object once had. */
  private readonly ground: number;
  /** Depth of the pits and scratches that could be taken for strokes, in cells of `cell` mm. */
  private din: Float32Array | undefined;
  private cell = 1;
  private across = 1;

  constructor(r: Relief, skin: Float32Array, marks: readonly Mark[]) {
    this.r = r;
    this.skin = skin;
    this.taken = new Uint8Array(r.w * r.h);
    for (const m of marks) if (!inked(m)) this.take(m);
    const some: number[] = [];
    for (let p = 0; p < r.mask.length; p += 61) if (r.mask[p] === 255 && this.taken[p] === 0) some.push(r.height[p]! - skin[p]!);
    some.sort((a, b) => a - b);
    this.ground = some[some.length >> 1] ?? 0;
    const cut = marks.filter((m) => !inked(m));
    if (cut.length > 0) this.listen(cut[cut.length >> 1]!);
  }

  /** Look for strokes like those of `m` where none were made. What is found there is what a real stroke has to exceed. */
  private listen(m: Mark): void {
    const { r } = this;
    const raised = m.depth < 0;
    const half = raised ? m.size * 0.085 : halfWidth(m, 1, Math.abs(m.depth));
    this.cell = m.size * 0.7;
    this.across = Math.ceil((r.w * r.mmPerPixel) / this.cell) + 1;
    const down = Math.ceil((r.h * r.mmPerPixel) / this.cell) + 1;
    const sum = new Float32Array(this.across * down);
    const count = new Float32Array(this.across * down);
    for (let q = 0; q < sum.length; q++) {
      const x0 = r.x0 + ((q % this.across) - 0.5) * this.cell;
      const y0 = r.y0 + (Math.floor(q / this.across) - 0.5) * this.cell;
      for (let k = 1; k <= 14; k++) {
        const x = x0 + ((k * 0.7548777) % 1) * this.cell;
        const y = y0 + ((k * 0.5698403) % 1) * this.cell;
        const p = this.index(x, y);
        if (p < 0 || r.mask[p]! < 128 || this.taken[p] === 1) continue;
        sum[q] = sum[q]! + this.relief(x, y, k & 1, 1 - (k & 1), half, raised, Infinity);
        count[q] = count[q]! + 1;
      }
    }
    // Crowded signs leave little free ground: ask the neighbours too.
    this.din = new Float32Array(sum.length);
    for (let q = 0; q < sum.length; q++) {
      let a = 0;
      let b = 0;
      for (const [d, w] of [[0, 2], [-1, 1], [1, 1], [-this.across, 1], [this.across, 1]] as const) {
        a += (sum[q + d] ?? 0) * w;
        b += (count[q + d] ?? 0) * w;
      }
      this.din[q] = b > 0 ? a / b : 0;
    }
  }

  /** What is left of a stroke of depth `D`, 0 to 1; less where the ground all around looks just like it. */
  left(x: number, y: number, nx: number, ny: number, half: number, raised: boolean, D: number): number {
    const deep = Math.max(1e-6, D);
    const { r, cell, across, din } = this;
    const u = (x - r.x0) / cell;
    const v = (y - r.y0) / cell;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const at = (a: number, b: number): number => din?.[(j + b) * across + i + a] ?? 0;
    const noise = (at(0, 0) * (1 - u + i) + at(1, 0) * (u - i)) * (1 - v + j) + (at(0, 1) * (1 - u + i) + at(1, 1) * (u - i)) * (v - j);
    return this.relief(x, y, nx, ny, half, raised, deep) / deep / Math.max(1, (noise * OVER) / (CLEAR * deep));
  }

  private take(m: Mark): void {
    const { r } = this;
    const mm = r.mmPerPixel;
    const place = placer(m);
    for (const s of m.glyph.strokes) {
      const D = Math.abs(m.depth) * (s.weight ?? 1);
      const half = s.dot !== undefined ? s.dot * m.size : m.depth < 0 ? m.size * 0.085 : halfWidth(m, s.weight ?? 1, D);
      const pts = pace(place(strokeLine(s)), Math.max(mm, half * 0.5));
      const reach = (half * 1.05) / mm;
      for (let k = 0; k + 1 < pts.length; k += 2) {
        const u = (pts[k]! - r.x0) / mm;
        const v = (pts[k + 1]! - r.y0) / mm;
        // Wedges narrow towards the tail.
        const h = m.tool === 'reed-clay' && s.dot === undefined ? reach * (1 - (0.7 * k) / pts.length) : reach;
        for (let j = Math.max(0, Math.ceil(v - h - 0.5)); j <= Math.min(r.h - 1, v + h - 0.5); j++)
          for (let i = Math.max(0, Math.ceil(u - h - 0.5)); i <= Math.min(r.w - 1, u + h - 0.5); i++) {
            const dx = i + 0.5 - u;
            const dy = j + 0.5 - v;
            if (dx * dx + dy * dy <= h * h) this.taken[j * r.w + i] = 1;
          }
      }
    }
  }

  private index(x: number, y: number): number {
    const { r } = this;
    const i = Math.floor((x - r.x0) / r.mmPerPixel);
    const j = Math.floor((y - r.y0) / r.mmPerPixel);
    return i < 0 || j < 0 || i >= r.w || j >= r.h ? -1 : j * r.w + i;
  }

  on(x: number, y: number): boolean {
    const p = this.index(x, y);
    return p >= 0 && this.r.mask[p]! > 127;
  }

  /** Height over the skin the object once had; beside the object, nothing to compare with. */
  private rise(x: number, y: number): number | undefined {
    const p = this.index(x, y);
    return p < 0 || this.r.mask[p]! < 128 ? undefined : this.r.height[p]! - this.skin[p]!;
  }

  /**
   * How much deeper (or higher, for raised letters) the middle of a line lies than the ground on both sides, in mm. Where the
   * ground has sunk below the floor `D` that the stroke once had, whatever is there now is something else.
   */
  private relief(x: number, y: number, nx: number, ny: number, half: number, raised: boolean, D: number): number {
    const sign = raised ? -1 : 1;
    const look = (v: number): number | undefined => {
      const z = this.rise(x + nx * v * half, y + ny * v * half);
      return z === undefined ? undefined : z * sign;
    };
    let floor = Infinity;
    for (const v of [-0.4, -0.2, 0, 0.2, 0.4]) floor = Math.min(floor, look(v) ?? Infinity);
    if (floor === Infinity) return 0;
    const side = (s: number): number => {
      let top = -Infinity;
      for (const v of [1.4, 1.8, 2.3, 3]) {
        const p = this.index(x + nx * v * s * half, y + ny * v * s * half);
        if (p >= 0 && this.taken[p] === 0) top = Math.max(top, look(v * s) ?? -Infinity);
      }
      return top;
    };
    const a = side(-1);
    const b = side(1);
    if (!raised && Math.max(a, b) < -1.3 * D && Math.max(a, b) > -Infinity) return 0;
    // In the corner between two strokes there is ground on one side only, or on none.
    if (a === -Infinity && b === -Infinity) {
      const deep = sign * this.ground - floor;
      return deep > 2.2 * D ? 0 : Math.max(0, deep);
    }
    if (a === -Infinity || b === -Infinity) return Math.max(0, Math.max(a, b) - floor);
    // The brink of a scar has one high side only.
    return Math.max(0, 0.7 * Math.min(a, b) + 0.3 * Math.max(a, b) - floor);
  }

  ink(x: number, y: number, nx: number, ny: number, half: number): number {
    let s = 0;
    for (const v of [-0.4, 0, 0.4]) {
      const p = this.index(x + nx * v * half, y + ny * v * half);
      if (p >= 0 && this.r.mask[p]! > 127) s += this.r.ink[p]! / 255;
    }
    return s / 3;
  }
}

const apart = (ax: number, ay: number, bx: number, by: number): number => Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));

const inked = (m: Mark): boolean => m.tool === 'pen' || m.tool === 'brush' || m.tool === 'leaf-stylus';

/** Points every `step` mm along a line, both ends included. */
function pace(line: readonly number[], step: number): number[] {
  const out: number[] = [line[0]!, line[1]!];
  for (let k = 2; k + 1 < line.length; k += 2) {
    const x0 = line[k - 2]!;
    const y0 = line[k - 1]!;
    const dx = line[k]! - x0;
    const dy = line[k + 1]! - y0;
    const n = Math.max(1, Math.round(Math.sqrt(dx * dx + dy * dy) / step));
    for (let q = 1; q <= n; q++) out.push(x0 + (dx * q) / n, y0 + (dy * q) / n);
  }
  return out;
}

function find(spec: ObjectSpec, r: Relief, eyes: Eyes): Found[] {
  const found: Found[] = [];
  spec.marks.forEach((m, mark) => {
    const place = placer(m);
    const step = Math.max(r.mmPerPixel * 1.2, m.size * 0.028);
    m.glyph.strokes.forEach((s, stroke) => {
      const weight = s.weight ?? 1;
      const D = Math.abs(m.depth) * weight;
      const raised = m.depth < 0;
      if (s.dot !== undefined) {
        const [x, y] = place(s.pts) as [number, number];
        const half = s.dot * m.size;
        const left = inked(m)
          ? eyes.ink(x, y, 1, 0, half)
          : Math.max(eyes.left(x, y, 1, 0, half, raised, D), eyes.left(x, y, 0, 1, half, raised, D));
        const state = !eyes.on(x, y) ? 0 : left > CLEAR ? 2 : left > TRACE ? 1 : 0;
        found.push({
          mark, stroke, pts: [x, y], state: [state], half: [half], runs: state > 0 ? [{ a: 0, b: 0, state }] : [], depth: D,
          shape: m.tool === 'reed-clay' && !raised && s.dot < 0.13 ? 'corner' : 'dot',
        });
        return;
      }
      const line = place(strokeLine(s));
      if (m.tool === 'reed-clay' && !raised) {
        for (const [x0, y0, x1, y1] of presses(s, line)) found.push(foundPress(eyes, mark, stroke, x0, y0, x1, y1, D, step));
        return;
      }
      found.push(foundLine(eyes, m, s, mark, stroke, line, D, raised, step));
    });
  });
  return found;
}

function foundLine(eyes: Eyes, m: Mark, s: Stroke, mark: number, stroke: number, line: number[], D: number, raised: boolean, step: number): Found {
  const pts = pace(line, step);
  const n = pts.length >> 1;
  const full = raised ? m.size * 0.085 * (s.weight ?? 1) : halfWidth(m, s.weight ?? 1, D);
  const len = lineLength(pts);
  const left: number[] = [];
  const half: number[] = [];
  for (let k = 0, t = 0; k < n; k++) {
    const a = Math.max(0, k - 1);
    const b = Math.min(n - 1, k + 1);
    const dx = pts[b * 2]! - pts[a * 2]!;
    const dy = pts[b * 2 + 1]! - pts[a * 2 + 1]!;
    const l = Math.max(1e-9, Math.sqrt(dx * dx + dy * dy));
    if (k > 0) t += apart(pts[k * 2 - 2]!, pts[k * 2 - 1]!, pts[k * 2]!, pts[k * 2 + 1]!);
    const x = pts[k * 2]!;
    const y = pts[k * 2 + 1]!;
    half.push(raised ? full : widthAt(m, full, dx / l, dy / l, t, len, !!s.closed));
    left.push(!eyes.on(x, y) ? 0 : inked(m) ? eyes.ink(x, y, -dy / l, dx / l, full * 0.7) : eyes.left(x, y, -dy / l, dx / l, full, raised, D));
  }
  // Strokes run out shallow: near its ends a line is as visible as a little further in.
  const inset = Math.min(n >> 1, Math.ceil((full * 0.9) / step));
  for (let k = 0; k < inset; k++) {
    if (left[k]! > 0) left[k] = Math.max(left[k]!, left[inset]! * 0.9);
    if (left[n - 1 - k]! > 0) left[n - 1 - k] = Math.max(left[n - 1 - k]!, left[n - 1 - inset]! * 0.9);
  }
  const state = judge(left);
  return { mark, stroke, pts, state, half, runs: runsOf(state, Math.max(1, Math.round((full * 1.2) / step))), shape: 'line', depth: D, closed: !!s.closed };
}

/** Half the width of a line at a distance `t` along it, by tool. */
function widthAt(m: Mark, full: number, ux: number, uy: number, t: number, len: number, closed: boolean): number {
  const end = closed ? 1e9 : Math.min(t, len - t);
  switch (m.tool) {
    case 'chisel': {
      const e = end / (full * 1.6);
      return full * (e < 1 ? 1 + 0.4 * (1 - e) * (1 - e) : 1);
    }
    case 'knife-wood':
      return full * Math.sqrt(Math.min(1, (0.2 + end / (full * 2.2)) / 1.2));
    case 'pen':
    case 'brush': {
      const nib = NIB[m.tool];
      const across = ux * dsin(nib.angle * DEG) - uy * dcos(nib.angle * DEG);
      const u = t / Math.max(1e-9, len);
      return full * Math.sqrt(across * across + nib.thin * nib.thin * (1 - across * across)) * (1 - nib.taper * u * u);
    }
    default:
      return full;
  }
}

function foundPress(eyes: Eyes, mark: number, stroke: number, x0: number, y0: number, x1: number, y1: number, D: number, step: number): Found {
  const p = pressOf(x0, y0, x1, y1, D);
  if (!p) return { mark, stroke, pts: [x0, y0], state: [0], half: [0], runs: [], shape: 'wedge', depth: D };
  const pts = pace([x0, y0, x0 + p.ux * p.len, y0 + p.uy * p.len], step);
  const n = pts.length >> 1;
  const left: number[] = [];
  const half: number[] = [];
  const weight: number[] = [];
  for (let k = 0; k < n; k++) {
    // The very head and the very tail are too shallow to be judged by themselves.
    const u = clamp((k / (n - 1)) * p.len, p.deep, p.len * 0.8);
    const deep = floorOf(p, u);
    const x = x0 + p.ux * u;
    const y = y0 + p.uy * u;
    const wide = Math.max(deep / 1.1, p.D * 0.3);
    weight.push(floorOf(p, Math.max(p.deep, (k / (n - 1)) * p.len)) / p.D);
    half.push((weight[k]! * p.D) / 1.1);
    left.push(eyes.on(pts[k * 2]!, pts[k * 2 + 1]!) ? eyes.left(x, y, -p.uy, p.ux, wide, false, Math.max(deep, p.D * 0.35)) : 0);
  }
  const state = judge(left);
  // The head makes the wedge. A tail that fades is a shorter tail, not a doubtful one.
  const runs = runsOf(state, Math.max(1, Math.round((p.D * 0.7) / step))).filter((r) => weight[r.a]! > 0.3);
  return { mark, stroke, pts, state, half, weight, runs, shape: 'wedge', depth: D };
}

/** A pit in the way of a line proves nothing, nor does a scratch beside it: each place is judged with its neighbours. */
function judge(left: number[]): State[] {
  return left.map((v, k) => {
    if (v <= 0) return 0;
    const near = [left[Math.max(0, k - 2)]!, left[Math.max(0, k - 1)]!, v, left[Math.min(left.length - 1, k + 1)]!, left[Math.min(left.length - 1, k + 2)]!].sort((a, b) => a - b);
    const m = 0.5 * near[2]! + 0.25 * (near[1]! + near[3]!);
    return m > CLEAR ? 2 : m > TRACE ? 1 : 0;
  });
}

/** Stretches of one state, with those shorter than `least` points given to their neighbours. */
function runsOf(state: State[], least: number): Found['runs'] {
  const runs: Found['runs'] = [];
  state.forEach((s, k) => {
    const last = runs[runs.length - 1];
    if (last && last.state === s) last.b = k;
    else runs.push({ a: k, b: k, state: s });
  });
  for (let k = 0; k < runs.length; ) {
    const r = runs[k]!;
    const before = runs[k - 1];
    const after = runs[k + 1];
    if (r.b - r.a + 1 >= least || (!before && !after)) {
      k++;
      continue;
    }
    // A gap this small would be drawn through, a speck this small would not be drawn.
    const to = before && after ? (before.state === after.state ? before.state : (Math.min(before.state, after.state) as State)) : (before ?? after)!.state;
    r.state = to;
    if (after && after.state === to) {
      r.b = after.b;
      runs.splice(k + 1, 1);
    }
    if (before && before.state === to) {
      before.b = r.b;
      runs.splice(k, 1);
      k = Math.max(0, k - 1);
    } else if (r.b - r.a + 1 >= least || !after) k++;
    else if (after.state !== to) k++;
  }
  // Neighbouring runs share a point, so that no gap opens between them.
  return runs.filter((r) => r.state > 0).map((r) => ({ a: r.a > 0 ? r.a - 1 : 0, b: r.b, state: r.state }));
}

function weigh(found: Found[], marks: number): Legibility[] {
  const out: Legibility[] = Array.from({ length: marks }, (_, mark) => ({ mark, clear: 0, doubtful: 0, lost: 0 }));
  for (const f of found) {
    const l = out[f.mark]!;
    f.state.forEach((s, k) => {
      const w = f.weight?.[k] ?? 1;
      if (s === 2) l.clear += w;
      else if (s === 1) l.doubtful += w;
      else l.lost += w;
    });
  }
  for (const l of out) {
    const n = Math.max(1e-6, l.clear + l.doubtful + l.lost);
    l.clear /= n;
    l.doubtful /= n;
    l.lost /= n;
  }
  return out;
}

const frameOf = (r: Relief): Frame => ({ w: r.w, h: r.h, mm: r.mmPerPixel, x0: r.x0, y0: r.y0 });

/** How much of each sign can still be made out on the object, in any light. */
export function legibility(spec: ObjectSpec, relief: Relief): Legibility[] {
  return weigh(find(spec, relief, new Eyes(relief, skinOf(bodyOf(spec), frameOf(relief)).skin, spec.marks)), spec.marks.length);
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------------------------

/** Places between `a` and `b` where a line turns sharply. A band bent there would fold over itself, so it is cut in two. */
function corners(pts: number[], a: number, b: number): number[] {
  const out = [a];
  for (let k = a + 1; k < b; k++) {
    const ux = pts[k * 2]! - pts[k * 2 - 2]!;
    const uy = pts[k * 2 + 1]! - pts[k * 2 - 1]!;
    const vx = pts[k * 2 + 2]! - pts[k * 2]!;
    const vy = pts[k * 2 + 3]! - pts[k * 2 + 1]!;
    if (ux * vx + uy * vy < 0.8 * Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy))) out.push(k);
  }
  return [...out, b];
}

/** Outline of a line of changing width between two of its points. */
function ribbon(f: Found, a: number, b: number, round: boolean): number[] {
  const { pts, half } = f;
  const n = pts.length >> 1;
  const left: number[] = [];
  const right: number[] = [];
  for (let k = a; k <= b; k++) {
    const p = Math.max(a, k - 1);
    const q = Math.min(b, k + 1);
    const dx = pts[q * 2]! - pts[p * 2]!;
    const dy = pts[q * 2 + 1]! - pts[p * 2 + 1]!;
    const l = Math.max(1e-9, Math.sqrt(dx * dx + dy * dy));
    // At a corner the neighbours are closer together than two steps; the edge moves out so that the line keeps its width.
    const steps = p < k && k < q ? spanOf(pts, p, k) + spanOf(pts, k, q) : l;
    const h = half[k]! * Math.min(1.5, steps / l);
    const x = pts[k * 2]!;
    const y = pts[k * 2 + 1]!;
    left.push(x + (dy / l) * h, y - (dx / l) * h);
    right.push(x - (dy / l) * h, y + (dx / l) * h);
  }
  const cap = (k: number, sx: number, sy: number): number[] => {
    if (!round) return [];
    const h = half[k]!;
    const l = Math.max(1e-9, Math.sqrt(sx * sx + sy * sy));
    const [ux, uy] = [sx / l, sy / l];
    const x = pts[k * 2]!;
    const y = pts[k * 2 + 1]!;
    return [-60, -30, 0, 30, 60].flatMap((d) => {
      const c = dcos(d * DEG) * h;
      const s = dsin(d * DEG) * h;
      return [x + ux * c - uy * s, y + uy * c + ux * s];
    });
  };
  const m = Math.min(b, a + 1);
  const start = a === 0 ? cap(a, pts[a * 2]! - pts[m * 2]!, pts[a * 2 + 1]! - pts[m * 2 + 1]!) : [];
  const w = Math.max(a, b - 1);
  const stop = b === n - 1 ? cap(b, pts[b * 2]! - pts[w * 2]!, pts[b * 2 + 1]! - pts[w * 2 + 1]!) : [];
  const back: number[] = [];
  for (let k = right.length - 2; k >= 0; k -= 2) back.push(right[k]!, right[k + 1]!);
  return [...left, ...stop, ...back, ...start];
}

const spanOf = (p: number[], a: number, b: number): number => apart(p[a * 2]!, p[a * 2 + 1]!, p[b * 2]!, p[b * 2 + 1]!);

/** The hole one press of the reed leaves in the surface, from point `a` of the find to point `b`; `cut` off there by a break. */
function wedgeShape(f: Found, a: number, b: number, cut: boolean): number[] {
  const n = f.pts.length >> 1;
  const x0 = f.pts[0]!;
  const y0 = f.pts[1]!;
  const p = pressOf(x0, y0, f.pts[n * 2 - 2]!, f.pts[n * 2 - 1]!, f.depth);
  if (!p) return [];
  const from = (a / (n - 1)) * p.len;
  const to = (b / (n - 1)) * p.len;
  const at = (u: number, v: number): [number, number] => [x0 + p.ux * u - p.uy * v, y0 + p.uy * u + p.ux * v];
  const right: number[] = [];
  const left: number[] = [];
  // Where the skin has worn down, a wedge is narrower and its tail ends sooner. Where it runs into a break, it is cut off.
  const worn = cut ? 0 : Math.min(0.6 * p.D, floorOf(p, to));
  const kr = LEAN / p.kRight;
  const kl = LEAN / p.kLeft;
  if (a === 0) {
    right.push(...at(-0.1 * p.D * kr, (p.D - worn) * kr));
    left.push(...at(0.1 * p.D * kl, (worn - p.D) * kl));
  }
  for (let k = 0; k <= 6; k++) {
    const u = Math.max(p.deep, from) + ((to - Math.max(p.deep, from)) * k) / 6;
    // Pens draw the tail as a line, not as a needle.
    const d = Math.max(floorOf(p, u) - worn, p.D * 0.075);
    right.push(...at(u, d * kr));
    left.push(...at(u, -d * kl));
  }
  // All shapes run clockwise, so that they add up where they overlap.
  const back: number[] = [];
  for (let k = right.length - 2; k >= 0; k -= 2) back.push(right[k]!, right[k + 1]!);
  return [...left, ...back];
}

/** The corner of the reed set down without a tail: a triangle open to the right. */
function cornerShape(x: number, y: number, radius: number): number[] {
  const r = radius * 1.35 * LEAN;
  const right = r * 1.05;
  const tall = (r * 0.5 + 0.5 * right) / 0.866;
  return [x - r * 1.3, y, x + right - r * 0.3, y - tall, x + right - r * 0.3, y + tall];
}

export function handCopy(spec: ObjectSpec, options: CopyOptions = {}): string {
  const r = options.relief ?? makeRelief(spec, { max: 760 });
  const f = frameOf(r);
  const body = bodyOf(spec);
  const { skin } = skinOf(body, f);
  const sign = signSize(spec);
  const pen = options.pen ?? sign * 0.026;
  const digits = sign > 20 ? 1 : 2;
  const num = (v: number): string => String(+v.toFixed(digits));
  const line = (p: ArrayLike<number>, close = false): string => {
    let s = '';
    for (let k = 0; k + 1 < p.length; k += 2) s += `${k === 0 ? 'M' : k === 2 ? 'L' : ' '}${num(p[k]!)} ${num(p[k + 1]!)}`;
    return close ? `${s}Z` : s;
  };

  // --- Signs -------------------------------------------------------------------------------------------------------
  const eyes = new Eyes(r, skin, spec.marks);
  const found = find(spec, r, eyes);
  const ink = new Map<number, string>();
  const dots = new Map<number, string>();
  const add = (to: Map<number, string>, mark: number, d: string): void => void to.set(mark, (to.get(mark) ?? '') + d);
  for (const s of found) {
    const m = spec.marks[s.mark]!;
    const round = m.tool !== 'chisel' || m.depth < 0;
    for (const { a, b, state } of s.runs) {
      const x = s.pts[a * 2]!;
      const y = s.pts[a * 2 + 1]!;
      const disc = (x: number, y: number, h: number): string => `M${num(x - h)} ${num(y)}a${num(h)} ${num(h)} 0 1 1 ${num(2 * h)} 0a${num(h)} ${num(h)} 0 1 1 ${num(-2 * h)} 0Z`;
      const to = state === 2 ? ink : dots;
      if (s.shape === 'dot') add(to, s.mark, disc(x, y, s.half[a]!));
      else if (s.shape === 'corner') add(to, s.mark, line(cornerShape(x, y, s.half[a]!), true));
      else if (s.shape === 'wedge') {
        // Dotted, a thin tail is one row of dots: two would run into each other.
        let thin = a;
        while (state === 1 && thin <= b && s.half[thin]! > pen * 2.4) thin++;
        const end = state === 2 || thin > b ? b : thin;
        if (end > a + 1 || state === 2) add(to, s.mark, line(wedgeShape(s, a, end, end === b && b + 1 < s.state.length && !eyes.on(s.pts[b * 2 + 2]!, s.pts[b * 2 + 3]!)), true));
        if (end < b) add(to, s.mark, line([s.pts[(end > a + 1 ? end : a) * 2]!, s.pts[(end > a + 1 ? end : a) * 2 + 1]!, s.pts[b * 2]!, s.pts[b * 2 + 1]!]));
      }
      else if (state === 1) add(to, s.mark, line(simplify(s.pts.slice(a * 2, b * 2 + 2), pen * 0.3)));
      else {
        const turns = corners(s.pts, a, b);
        for (let k = 1; k < turns.length; k++) {
          const [p, q] = [turns[k - 1]!, turns[k]!];
          if (p < q) add(to, s.mark, line(simplify(ribbon(s, p, q, round), pen * 0.12), true));
          // A round joint, also where a closed line comes back to its beginning.
          if (k > 1 || (s.closed && p === 0)) add(to, s.mark, disc(s.pts[p * 2]!, s.pts[p * 2 + 1]!, s.half[p]!));
        }
      }
    }
  }

  // --- Outline ------------------------------------------------------------------------------------------------------
  const shape: Shape = { edge: 0, round: 0, crown: 0, rise: 0 };
  const near = Math.max(1.2, Math.min(spec.width, spec.height) * 0.03);
  let whole = '';
  let torn = '';
  const breaks: number[] = [];
  for (const loop of contours(r.mask, r.w, r.h, 127.5)) {
    const size = Math.abs(area2(loop)) * 0.5 * f.mm * f.mm;
    if (size < 0.02 * sign * sign) continue;
    const n = loop.length >> 1;
    const p = loop.map((v, k) => (k % 2 === 0 ? r.x0 : r.y0) + v * f.mm);
    // An edge that lies well inside the silhouette of the whole object is a break.
    const broken = Array.from({ length: n }, (_, k) => {
      body.at(p[k * 2]!, p[k * 2 + 1]!, shape);
      return shape.edge > near;
    });
    const small = size < 0.6 * sign * sign;
    let from = broken.findIndex((b, k) => b !== broken[(k + n - 1) % n]!);
    if (from < 0) from = 0;
    for (let k = 0; k < n; ) {
      const is = broken[(from + k) % n]!;
      const part: number[] = [];
      let q = k;
      for (; q < n && broken[(from + q) % n] === is; q++) part.push(p[((from + q) % n) * 2]!, p[((from + q) % n) * 2 + 1]!);
      // On to the first point of the next part, or back to the start.
      part.push(p[((from + q) % n) * 2]!, p[((from + q) % n) * 2 + 1]!);
      if (is) {
        torn += line(simplify(part, pen * 0.7));
        if (!small) for (let t = 0; t + 1 < part.length; t += 2) breaks.push(part[t]!, part[t + 1]!);
      } else whole += curve(simplify(part, pen * 0.35), num);
      k = q;
    }
  }

  // --- Damage -------------------------------------------------------------------------------------------------------
  const cell = Math.max(sign * 0.09, f.mm * 2);
  const g: Frame = { w: Math.ceil((r.w * f.mm) / cell), h: Math.ceil((r.h * f.mm) / cell), mm: cell, x0: r.x0, y0: r.y0 };
  const harm = damage(spec, r, skin, g);
  const stamp = (to: Float32Array, x: number, y: number, radius: number, value: number): void => {
    const i0 = Math.max(0, Math.floor((x - radius - g.x0) / cell));
    const i1 = Math.min(g.w - 1, Math.floor((x + radius - g.x0) / cell));
    const j0 = Math.max(0, Math.floor((y - radius - g.y0) / cell));
    const j1 = Math.min(g.h - 1, Math.floor((y + radius - g.y0) / cell));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = g.x0 + (i + 0.5) * cell - x;
        const dy = g.y0 + (j + 0.5) * cell - y;
        const v = value * (1 - Math.sqrt(dx * dx + dy * dy) / radius);
        if (v > to[j * g.w + i]!) to[j * g.w + i] = v;
      }
  };
  for (let k = 0; k + 1 < breaks.length; k += 2) {
    const x = breaks[k]!;
    const y = breaks[k + 1]!;
    stamp(harm, x, y, sign * (0.72 + 0.4 * wobble(911, x / (sign * 1.3), y / (sign * 1.3))), 1);
  }
  const kept = new Float32Array(harm.length);
  const seen = weigh(found, spec.marks.length);
  for (const s of found) {
    const m = spec.marks[s.mark]!;
    const { clear, doubtful, lost } = seen[s.mark]!;
    // Nobody hatches a sign of which nothing is left to see.
    const partly = clear + doubtful > 0.12 && lost > 0.2;
    const held = new Uint8Array(s.state.length);
    for (const { a, b, state } of s.runs) if (state === 2) held.fill(1, a, b + 1);
    for (let k = 0; k < held.length; k++) {
      const x = s.pts[k * 2]!;
      const y = s.pts[k * 2 + 1]!;
      if (held[k]) stamp(kept, x, y, Math.max(sign * 0.2, cell * 1.8), 1.6);
      else if (partly && (s.weight?.[k] ?? 1) > 0.45) stamp(harm, x, y, m.size * 0.32, 1.25);
    }
  }
  for (let p = 0; p < harm.length; p++) harm[p] = Math.min(1, harm[p]!) * (1 - clamp01(kept[p]!));
  blur(harm, g.w, g.h, 0.7);
  const hatching = hatch(r, harm, g, sign * 0.17);

  // --- Guide lines ---------------------------------------------------------------------------------------------------
  let rules = '';
  for (const rule of spec.rules ?? []) {
    const pts = pace([rule.x0, rule.y0, rule.x1, rule.y1], sign * 0.12);
    const l = Math.max(1e-9, apart(rule.x0, rule.y0, rule.x1, rule.y1));
    const nx = -(rule.y1 - rule.y0) / l;
    const ny = (rule.x1 - rule.x0) / l;
    const left = Array.from({ length: pts.length >> 1 }, (_, k) => (eyes.on(pts[k * 2]!, pts[k * 2 + 1]!) ? eyes.left(pts[k * 2]!, pts[k * 2 + 1]!, nx, ny, rule.depth * 1.1, false, rule.depth) : 0));
    for (const { a, b, state } of runsOf(judge(left), 5)) if (state === 2 && b > a) rules += line([pts[a * 2]!, pts[a * 2 + 1]!, pts[b * 2]!, pts[b * 2 + 1]!]);
  }

  let cracks = '';
  for (const { pts, width } of r.cracks) {
    if (width < f.mm * 0.35) continue;
    const part: number[] = [];
    const fine = pace(pts, f.mm * 3);
    // The end of a crack is finer than any pen.
    const stop = Math.floor((fine.length >> 1) * 0.88);
    for (let k = 0; k <= stop; k++) {
      const x = fine[k * 2]!;
      const y = fine[k * 2 + 1]!;
      const on = k < stop && eyes.on(x, y);
      if (on) part.push(x, y);
      else if (part.length > 0) {
        if (part.length > 6) cracks += line(simplify(part, pen * 0.6));
        part.length = 0;
      }
    }
  }

  const w = (k: number): string => String(+(pen * k).toFixed(3));
  const open = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  const signs = spec.marks
    .map((_, k) => {
      const full = ink.get(k);
      const faint = dots.get(k);
      if (!full && !faint) return '';
      const clear = full ? `<path d="${full}"/>` : '';
      const guess = faint ? `<path d="${faint}" ${open} stroke-width="${w(1.25)}" stroke-dasharray="0 ${w(2.7)}"/>` : '';
      return `<g data-mark="${k}">${clear}${guess}</g>`;
    })
    .join('');
  const path = (name: string, d: string, k: number): string => (d ? `<path class="${name}" d="${d}" ${open} stroke-width="${w(k)}"/>` : '');
  const drawing = `<g class="copy">${path('hatch', hatching, 0.5)}${path('rule', rules, 0.6)}${path('crack', cracks, 0.75)}${path('break', torn, 0.9)}${path('edge', whole, 1.7)}<g class="signs" fill="currentColor">${signs}</g></g>`;
  if (options.bare) return drawing;

  const pad = pen * 5;
  const wide = r.w * f.mm;
  const high = r.h * f.mm;
  let foot = 0;
  let measure = '';
  if (options.scale) {
    const long = [1, 2, 5, 10, 20, 50, 100, 200, 500].filter((v) => v <= wide * 0.42).pop() ?? 1;
    const y = r.y0 + high + sign * 0.55;
    const tick = sign * 0.14;
    foot = sign * 1.05;
    measure = `<g class="scale">${path('bar', `M${num(r.x0)} ${num(y - tick)}V${num(y + tick)}M${num(r.x0)} ${num(y)}H${num(r.x0 + long)}M${num(r.x0 + long)} ${num(y - tick)}V${num(y + tick)}`, 0.9)}<text x="${num(r.x0 + long + sign * 0.2)}" y="${num(y + sign * 0.14)}" font-size="${num(sign * 0.42)}" fill="currentColor">${long >= 10 ? `${long / 10} cm` : `${long} mm`}</text></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${num(r.x0 - pad)} ${num(r.y0 - pad)} ${num(wide + 2 * pad)} ${num(high + 2 * pad + foot)}">${drawing}${measure}</svg>`;
}

/** Usual height of the signs on this object. */
function signSize(spec: ObjectSpec): number {
  if (spec.marks.length === 0) return USUAL[spec.support].sign;
  const sizes = spec.marks.map((m) => m.size).sort((a, b) => a - b);
  return sizes[sizes.length >> 1]!;
}

/** A smooth line through points, as cubic curves (Catmull and Rom). */
function curve(p: number[], num: (v: number) => string): string {
  const n = p.length >> 1;
  if (n < 2) return '';
  const shut = p[0] === p[n * 2 - 2] && p[1] === p[n * 2 - 1];
  const at = (k: number, c: number): number => p[(shut ? (k + n - 1) % (n - 1) : clamp(k, 0, n - 1)) * 2 + c]!;
  let s = `M${num(p[0]!)} ${num(p[1]!)}`;
  // Real corners stay corners.
  const bend = (k: number): number => {
    const [ux, uy, vx, vy] = [at(k, 0) - at(k - 1, 0), at(k, 1) - at(k - 1, 1), at(k + 1, 0) - at(k, 0), at(k + 1, 1) - at(k, 1)];
    return ux * vx + uy * vy > 0.75 * Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy)) ? 1 / 6 : 0;
  };
  for (let k = 0; k + 1 < n; k++) {
    // No handle reaches further than its own piece, whatever the length of the piece before.
    const reach = apart(at(k, 0), at(k, 1), at(k + 1, 0), at(k + 1, 1));
    const pull = (j: number): [number, number] => {
      const x = (at(j + 1, 0) - at(j - 1, 0)) * bend(j);
      const y = (at(j + 1, 1) - at(j - 1, 1)) * bend(j);
      const l = Math.sqrt(x * x + y * y);
      const s = l > reach / 3 ? reach / 3 / l : 1;
      return [x * s, y * s];
    };
    const from = pull(k);
    const to = pull(k + 1);
    const c = [0, 1].map((q) => at(k, q) + from[q]!);
    const d = [0, 1].map((q) => at(k + 1, q) - to[q]!);
    s += `C${num(c[0]!)} ${num(c[1]!)} ${num(d[0]!)} ${num(d[1]!)} ${num(at(k + 1, 0))} ${num(at(k + 1, 1))}`;
  }
  return shut ? `${s}Z` : s;
}

/** Where the skin is gone, 0..1 per cell: even the highest spots lie well below it, and below the rest of the face. */
function damage(spec: ObjectSpec, r: Relief, skin: Float32Array, g: Frame): Float32Array {
  const out = new Float32Array(g.w * g.h);
  if (USUAL[spec.support].depth === 0) return out;
  const unit = unitOf(spec);
  const k = g.mm / r.mmPerPixel;
  const some = Math.max(3, Math.min(6, Math.floor(k)));
  const lost = new Float32Array(out.length).fill(-1);
  const all: number[] = [];
  const here: number[] = [];
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++) {
      here.length = 0;
      for (let b = 0; b < some; b++) {
        const row = Math.min(r.h - 1, Math.floor((j + (b + 0.5) / some) * k)) * r.w;
        for (let a = 0; a < some; a++) {
          const p = row + Math.min(r.w - 1, Math.floor((i + (a + 0.5) / some) * k));
          if (r.mask[p]! > 200) here.push(r.height[p]! - skin[p]!);
        }
      }
      if (here.length < 3) continue;
      here.sort((a, b) => a - b);
      const v = -here[Math.floor(here.length * 0.8)]! / unit;
      lost[j * g.w + i] = v;
      all.push(v);
    }
  all.sort((a, b) => a - b);
  const usual = all[all.length >> 1] ?? 0;
  for (let p = 0; p < out.length; p++) if (lost[p]! > -1) out[p] = smoothstep(lost[p]! - usual, 0.16, 0.42);
  return out;
}

/** Parallel strokes rising to the right over every place where `field` is above one half. */
function hatch(r: Relief, field: Float32Array, g: Frame, gap: number): string {
  const S = Math.SQRT1_2;
  const at = (x: number, y: number): number => {
    const i = Math.floor((x - r.x0) / r.mmPerPixel);
    const j = Math.floor((y - r.y0) / r.mmPerPixel);
    if (i < 0 || j < 0 || i >= r.w || j >= r.h || r.mask[j * r.w + i]! < 128) return 0;
    const u = clamp((x - g.x0) / g.mm - 0.5, 0, g.w - 1.001);
    const v = clamp((y - g.y0) / g.mm - 0.5, 0, g.h - 1.001);
    const a = u | 0;
    const b = v | 0;
    const p = b * g.w + a;
    const q = a + 1 < g.w ? 1 : 0;
    const d = b + 1 < g.h ? g.w : 0;
    const top = field[p]! + (field[p + q]! - field[p]!) * (u - a);
    const low = field[p + d]! + (field[p + d + q]! - field[p + d]!) * (u - a);
    return top + (low - top) * (v - b);
  };
  const wide = r.w * r.mmPerPixel;
  const high = r.h * r.mmPerPixel;
  const reach = (wide + high) * S;
  const step = Math.min(gap * 0.3, g.mm * 0.6);
  const digits = gap > 3 ? 1 : 2;
  const num = (v: number): string => String(+v.toFixed(digits));
  let out = '';
  // Lines are numbered from the object's own corner, so that fragments of one object are hatched alike.
  const first = Math.ceil(((r.x0 + r.y0) * S) / gap);
  const last = Math.floor(((r.x0 + wide + r.y0 + high) * S) / gap);
  for (let k = first; k <= last; k++) {
    const c = (k + 0.18 * node(41, k, 0)) * gap;
    let from = NaN;
    let count = 0;
    const base = (r.x0 - (r.y0 + high)) * S;
    for (let t = 0; t <= reach + step; t += step) {
      const u = base + t;
      const x = (c + u) * S;
      const y = (c - u) * S;
      const high_ = t <= reach && at(x, y) > 0.5;
      if (high_ && Number.isNaN(from)) from = u;
      if (!high_ && !Number.isNaN(from)) {
        const a = from + gap * 0.16 * node(42, k, count);
        const b = u - step + gap * 0.16 * node(43, k, count);
        if (b - a > gap * 0.55) out += `M${num((c + a) * S)} ${num((c - a) * S)}L${num((c + b) * S)} ${num((c - b) * S)}`;
        from = NaN;
        count++;
      }
    }
  }
  return out;
}
