/**
 * The geometry of a section: from what was measured in the squares along one line of the plan to the lines of the drawing.
 *
 * Every square gives one depth for each edge of a layer. Between two squares that were both dug, a layer that the foreman has
 * linked runs through; one that is missing on the other side wedges out at the edge between them; layers that nobody could link
 * end there against each other. Nothing is drawn where nothing was dug.
 *
 * Layers cannot cross: every edge is the surface less a sum of thicknesses, and no thickness is ever negative.
 *
 * Lengths are metres. `u` runs along the line from its left end, `z` upwards from the level of the plain.
 */

/** Edge of a square, and of the hole of a sounding, which lies in its middle. */
export const SQUARE = 20;
export const HOLE = 6.4;

/** One layer in one square: depths below the surface of that square. */
export interface Bed {
  context: number;
  layer: number;
  top: number;
  bottom: number;
}

export interface Dug {
  /** Place along the line, counted from the left. */
  at: number;
  /** Depth of the whole square, and of the sounding if that is deeper. */
  whole: number;
  sounding: number;
  /** Untouched ground was reached. */
  ground: boolean;
  /** Top to bottom, each beginning where the last one ends. */
  beds: Bed[];
}

/** The part of a layer that stands in the wall of one trench: between two curves over a stretch of the line. */
export interface Band {
  context: number;
  layer: number;
  at: number;
  /** In the whole square, or in the narrow hole below it. */
  narrow: boolean;
  u: Float64Array;
  upper: Float64Array;
  lower: Float64Array;
  /** Thickness in the middle. */
  thick: number;
  /** The lower edge is the end of the digging, not of the layer. */
  open: boolean;
}

/** Where layers of two squares meet that nobody could link. */
export interface Joint {
  u: number;
  from: number;
  to: number;
}

/** The outline of the digging in one square. */
export interface Trench {
  at: number;
  /** Closed: along the floors from left to right, step by step, and back along the surface. */
  outline: [u: number, z: number][];
  /** A side against ground that nobody has dug, or, further down, against the shelf beside a sounding. */
  walls: { u: number; from: number; to: number }[];
  /** The floors one stands on: of the whole square, and of the hole. */
  floors: { u: Float64Array; z: Float64Array; ground: boolean }[];
}

/** Stations in half a square: enough for a curve that is drawn some two hundred pixels long. */
const HALF = 10;

/** A curve through the heights in the middle of the squares that never rises above or falls below its neighbours. */
export function surfaceOf(relief: readonly number[]): (u: number) => number {
  const n = relief.length;
  const secant = Array.from({ length: Math.max(0, n - 1) }, (_, i) => relief[i + 1]! - relief[i]!);
  const slope = relief.map((_, i) => {
    const [a, b] = [secant[i - 1] ?? 0, secant[i] ?? 0];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (u) => {
    const x = u / SQUARE - 0.5;
    const i = Math.max(0, Math.min(n - 1, Math.floor(x)));
    if (x <= 0 || n < 2) return relief[0] ?? 0;
    if (i >= n - 1) return relief[n - 1]!;
    return hermite(relief[i]!, relief[i + 1]!, slope[i]!, slope[i + 1]!, x - i);
  };
}

const hermite = (a: number, b: number, da: number, db: number, t: number): number => {
  const s = t * t;
  const c = s * t;
  return a * (2 * c - 3 * s + 1) + da * (c - 2 * s + t) + b * (3 * s - 2 * c) + db * (c - s);
};

/** Depths of all edges of layers at one end of a square, from the surface (0) down: one more than there are beds. */
type Edges = number[];

/** The depths where nothing is known of the neighbour: beside a slope the lower layers lie flatter than the surface. */
function alone(d: Dug, fall: number): Edges {
  const calm = Math.max(10, 2 * Math.abs(fall));
  return [0, ...d.beds.map((b) => b.bottom)].map((x) => x + fall * (1 - Math.exp(-x / calm)));
}

/** The depths at the edge between two squares that were both dug, as each of them sees it, and where they do not fit. */
function meeting(a: Dug, b: Dug): { left: Edges; right: Edges; gaps: [number, number][] } {
  const left: Edges = new Array<number>(a.beds.length + 1).fill(0);
  const right: Edges = new Array<number>(b.beds.length + 1).fill(0);
  const gaps: [number, number][] = [];
  const pairs = matched(a, b);
  /** Beds between two pairs share the room between them by their thickness. */
  const fill = (d: Dug, out: Edges, from: number, to: number, top: number, bottom: number): void => {
    const [t0, t1] = [d.beds[from]!.top, d.beds[to - 1]!.bottom];
    for (let k = from; k < to; k++) {
      out[k] = top + ((bottom - top) * (d.beds[k]!.top - t0)) / Math.max(1e-9, t1 - t0);
      out[k + 1] = top + ((bottom - top) * (d.beds[k]!.bottom - t0)) / Math.max(1e-9, t1 - t0);
    }
  };
  let [i, j, at] = [0, 0, 0];
  for (const [p, q] of pairs) {
    const [l, r] = [a.beds[p]!, b.beds[q]!];
    let top = (l.top + r.top) / 2;
    if (p > i && q > j) {
      top = Math.max(at, top);
      fill(a, left, i, p, at, top);
      fill(b, right, j, q, at, top);
      gaps.push([at, top]);
    } else if (p > i || q > j) {
      // A layer that is missing on one side wedges out: its two edges meet halfway, but never above the surface.
      const meet = i === 0 && j === 0 ? 0 : (at + Math.max(at, top)) / 2;
      if (i > 0) [left[i], right[j]] = [meet, meet];
      for (let k = i; k <= p; k++) left[k] = meet;
      for (let k = j; k <= q; k++) right[k] = meet;
      top = meet;
    } else top = at;
    const bottom = Math.max(top, (l.bottom + r.bottom) / 2);
    [left[p], left[p + 1], right[q], right[q + 1]] = [top, bottom, top, bottom];
    [i, j, at] = [p + 1, q + 1, bottom];
  }
  // Below the last pair nothing is known of the other side: the shift dies away with depth.
  const below = (d: Dug, out: Edges, from: number): void => {
    const was = from > 0 ? d.beds[from - 1]!.bottom : 0;
    const shift = at - was;
    const calm = Math.max(6, 2 * Math.abs(shift));
    for (let k = from; k < d.beds.length; k++) {
      const x = d.beds[k]!.bottom;
      out[k] = k === from ? at : out[k]!;
      out[k + 1] = x + shift * Math.exp(-(x - was) / calm);
    }
  };
  below(a, left, i);
  below(b, right, j);
  if (i < a.beds.length && j < b.beds.length) gaps.push([at, Math.min(left.at(-1)!, right.at(-1)!)]);
  return { left, right, gaps };
}

/** Which bed of one square is which of the other, as many as can be without crossing. */
function matched(a: Dug, b: Dug): [number, number][] {
  const [n, m] = [a.beds.length, b.beds.length];
  const best = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i]![j] = a.beds[i]!.layer === b.beds[j]!.layer ? 1 + best[i + 1]![j + 1]! : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m; )
    if (a.beds[i]!.layer === b.beds[j]!.layer) out.push([i++, j++]);
    else if (best[i + 1]![j]! >= best[i]![j + 1]!) i++;
    else j++;
  return out;
}

/** What stands in one trench: gives the height of any depth anywhere in it. */
export class Stack {
  readonly from: number;
  readonly to: number;
  private readonly middle: Edges;

  constructor(
    readonly dug: Dug,
    private readonly surface: (u: number) => number,
    private readonly left: { edges: Edges; tied: boolean },
    private readonly right: { edges: Edges; tied: boolean },
  ) {
    this.from = dug.at * SQUARE;
    this.to = this.from + SQUARE;
    this.middle = [0, ...dug.beds.map((b) => b.bottom)];
  }

  /** Depth of the k-th edge at a place: the sum of the thicknesses above it. */
  private edge(k: number, u: number): number {
    const c = this.from + SQUARE / 2;
    const t = Math.min(1, Math.abs(u - c) / (SQUARE / 2));
    const side = u < c ? this.left.edges : this.right.edges;
    const other = u < c ? this.right.edges : this.left.edges;
    let sum = 0;
    for (let i = 0; i < k; i++) {
      const [m, e, o] = [this.middle[i + 1]! - this.middle[i]!, Math.max(0, side[i + 1]! - side[i]!), Math.max(0, other[i + 1]! - other[i]!)];
      const [out, back] = [e - m, m - o];
      const at = out * back <= 0 ? 0 : (2 * out * back) / (out + back);
      // A wedge runs out thin; everything else arrives at the edge in the direction in which it goes on.
      sum += Math.max(0, hermite(m, e, at, e < 1e-6 ? 0 : out, t));
    }
    return sum;
  }

  /** The height of what lies `depth` metres down in the middle of the square, at another place of it. */
  z(u: number, depth: number): number {
    return this.surface(u) - this.depth(u, depth);
  }

  private depth(u: number, depth: number): number {
    const { beds } = this.dug;
    if (beds.length === 0 || depth <= 0) return Math.max(0, depth);
    let k = beds.findIndex((b) => depth <= b.bottom + 1e-9);
    if (k < 0) k = beds.length - 1;
    const b = beds[k]!;
    const share = (depth - b.top) / Math.max(1e-9, b.bottom - b.top);
    const [top, bottom] = [this.edge(k, u), this.edge(k + 1, u)];
    return top + (bottom - top) * share;
  }

  stations(narrow: boolean): Float64Array {
    const half = (narrow ? HOLE : SQUARE) / 2;
    const c = this.from + SQUARE / 2;
    return Float64Array.from({ length: 2 * HALF + 1 }, (_, i) => c + (half * (i - HALF)) / HALF);
  }

  bands(): Band[] {
    const { beds, whole, sounding, at } = this.dug;
    const out: Band[] = [];
    const cut = (narrow: boolean, from: number, to: number): void => {
      const u = this.stations(narrow);
      for (const b of beds) {
        const [top, bottom] = [Math.max(from, b.top), Math.min(to, b.bottom)];
        if (bottom - top < 1e-6) continue;
        out.push({
          context: b.context, layer: b.layer, at, narrow, u,
          upper: u.map((x) => this.z(x, top)), lower: u.map((x) => this.z(x, bottom)),
          thick: bottom - top, open: bottom < b.bottom - 1e-6 || (b === beds.at(-1) && !this.dug.ground),
        });
      }
    };
    cut(false, 0, whole);
    cut(true, whole, Math.max(whole, sounding));
    return out;
  }

  trench(): Trench {
    const { whole, sounding, ground, at } = this.dug;
    const out: Trench = { at, outline: [], walls: [], floors: [] };
    const c = this.from + SQUARE / 2;
    const [a, b] = [c - HOLE / 2, c + HOLE / 2];
    const deep = sounding > whole + 1e-6;
    const wall = (u: number, from: number, to: number): void => void out.walls.push({ u, from: this.z(u, from), to: this.z(u, to) });
    const floor = (narrow: boolean, depth: number, g: boolean): void => {
      const u = this.stations(narrow);
      out.floors.push({ u, z: u.map((x) => this.z(x, depth)), ground: g });
    };
    if (whole > 0) {
      // Against a neighbour that is dug as deep there is no wall; only below its floor.
      if (!this.left.tied) wall(this.from, 0, whole);
      if (!this.right.tied) wall(this.to, 0, whole);
      floor(false, whole, ground && !deep);
    }
    if (deep) {
      wall(a, whole, sounding);
      wall(b, whole, sounding);
      floor(true, sounding, ground);
    }
    const push = (u: number, d: number): void => void out.outline.push([u, this.z(u, d)]);
    /** Along a floor or the surface, which are no straight lines: whatever is cut out by this outline would lose its foot otherwise. */
    const along = (x: number, y: number, d: number): void => {
      const n = Math.max(1, Math.round(Math.abs(y - x)));
      for (let i = 0; i <= n; i++) push(x + ((y - x) * i) / n, d);
    };
    if (whole > 0) along(this.from, deep ? a : this.to, whole);
    if (deep) along(a, b, sounding);
    if (whole > 0 && deep) along(b, this.to, whole);
    if (whole > 0) along(this.to, this.from, 0);
    else along(b, a, 0);
    return out;
  }
}

export interface Section {
  /** Squares along the line. */
  n: number;
  relief: readonly number[];
  surface: (u: number) => number;
  stacks: Stack[];
  bands: Band[];
  trenches: Trench[];
  joints: Joint[];
}

/** Everything that is drawn of the ground along a line. `dug` in any order; squares in which nothing was dug are not in it. */
export function sectionOf(relief: readonly number[], dug: readonly Dug[]): Section {
  const surface = surfaceOf(relief);
  const list = dug.filter((d) => d.beds.length > 0 && Math.max(d.whole, d.sounding) > 0).sort((a, b) => a.at - b.at);
  const joints: Joint[] = [];
  const at = new Map(list.map((d) => [d.at, d]));
  // Only whole squares touch each other. Between two soundings there is ground that nobody has seen.
  const upTo = (d: Dug): Dug => ({ ...d, beds: d.beds.flatMap((b) => (b.top < d.whole - 1e-6 ? [{ ...b, bottom: Math.min(b.bottom, d.whole) }] : [])) });
  const side = (d: Dug, step: -1 | 1): { edges: Edges; tied: boolean } => {
    const other = at.get(d.at + step);
    const u = (d.at + (step > 0 ? 1 : 0)) * SQUARE;
    const fall = surface(u) - relief[d.at]!;
    const free = alone(d, fall);
    if (!other || other.whole <= 0 || d.whole <= 0) return { edges: free, tied: false };
    const [mine, theirs] = [upTo(d), upTo(other)];
    const m = step > 0 ? meeting(mine, theirs) : meeting(theirs, mine);
    const edges = step > 0 ? m.left : m.right;
    if (step > 0) for (const [from, to] of m.gaps) if (to - from > 0.02) joints.push({ u, from: surface(u) - from, to: surface(u) - to });
    // What lies below the floor of the square is seen in the hole only, and goes on as if alone.
    const known = edges.length - 1;
    const shift = edges[known]! - mine.beds[known - 1]!.bottom;
    const calm = Math.max(6, 2 * Math.abs(shift));
    const last = mine.beds[known - 1]!.bottom;
    const all = [0, ...d.beds.map((b) => b.bottom)].map((x, k) => (k < known || (k === known && Math.abs(x - last) < 1e-6) ? edges[k]! : x + shift * Math.exp(-(x - last) / calm)));
    return { edges: rising(all), tied: true };
  };
  const stacks = list.map((d) => new Stack(d, surface, side(d, -1), side(d, 1)));
  const trenches = stacks.map((s) => s.trench());
  // A deeper square beside a shallower one has a wall below the floor of the other.
  stacks.forEach((s, i) => {
    const next = stacks[i + 1];
    if (!next || next.dug.at !== s.dug.at + 1 || s.dug.whole <= 0 || next.dug.whole <= 0) return;
    const [a, b] = [s.z(s.to, s.dug.whole), next.z(next.from, next.dug.whole)];
    if (Math.abs(a - b) < 0.02) return;
    (a < b ? trenches[i]! : trenches[i + 1]!).walls.push({ u: s.to, from: Math.max(a, b), to: Math.min(a, b) });
  });
  return { n: relief.length, relief, surface, stacks, bands: stacks.flatMap((s) => s.bands()), trenches, joints };
}

/** Depths that never go back up. */
function rising(xs: Edges): Edges {
  let most = 0;
  return xs.map((x) => (most = Math.max(most, x)));
}
