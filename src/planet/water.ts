/**
 * Running water: how it cuts and fills the land, and where it finally goes.
 */
import { Noise3, clamp, dexp, dpow, type Rng } from '../kernel/index.ts';
import type { Compass } from './climate.ts';
import type { Coarse } from './coarse.ts';
import { patches, spacingKm } from './grid.ts';
import type { CellId, GeoGrid } from './types.ts';

/** The grain of the rock changes direction every radius / GRAIN or so; PULL is how strongly it leads the water astray. */
const GRAIN = 16;
const PULL = 5;

/**
 * Finds the way out of every cell. Water rises from the sea (`base` cells) inland, always over the lowest lip; what it
 * fills on the way are the hollows of the land (Barnes' priority flood).
 */
export class Flood {
  /** Water level needed to leave the cell: its own height, or that of the lip of the hollow it lies in. */
  readonly level: Float64Array;
  /** Next cell on the way out, -1 for base cells. */
  readonly next: Int32Array;
  /** Land cells in the order they were reached; everything downstream of a cell comes before it. */
  readonly order: Int32Array;
  length = 0;
  private readonly heap: Int32Array;
  private readonly key: Float64Array;
  private readonly seen: Uint8Array;
  private size = 0;
  /** Breaks ties on level ground, so that water crosses flats in a wandering tree instead of straight lines. */
  private readonly jitter: Float32Array;
  /**
   * How much easier (or harder) a way down is than its slope says. Rock has a grain of beds and joints that rivers follow
   * for some hundred kilometres; without it they would run down an even slope side by side, straight as the grid.
   */
  private readonly bias: Float32Array;

  constructor(
    private readonly grid: GeoGrid,
    private readonly compass: Compass,
    rng: Rng,
  ) {
    const n = grid.count;
    const r = rng.fork('water');
    this.jitter = new Float32Array(n);
    for (let i = 0; i < n; i++) this.jitter[i] = r.float() * 0.5;
    this.bias = new Float32Array(grid.adj.length);
    const { x, y, z, adj, adjStart } = grid;
    const step = spacingKm(grid) / grid.radiusKm;
    const f = GRAIN / Math.max(1, (GRAIN * step) / 0.3);
    const grain = [new Noise3(r.fork('grain', 0)), new Noise3(r.fork('grain', 1)), new Noise3(r.fork('grain', 2))];
    for (let i = 0; i < n; i++) {
      const [gx, gy, gz] = grain.map((g) => g.fbm(x[i]! * f, y[i]! * f, z[i]! * f, 2)) as [number, number, number];
      for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
        const j = adj[k]!;
        const along = (gx * (x[j]! - x[i]!) + gy * (y[j]! - y[i]!) + gz * (z[j]! - z[i]!)) / step;
        this.bias[k] = r.range(0.7, 1.3) * dexp(PULL * along);
      }
    }
    this.level = new Float64Array(n);
    this.next = new Int32Array(n);
    this.order = new Int32Array(n);
    this.heap = new Int32Array(n);
    this.key = new Float64Array(n);
    this.seen = new Uint8Array(n);
  }

  private push(c: CellId, k: number): void {
    const { heap, key } = this;
    let at = this.size++;
    key[c] = k;
    while (at > 0) {
      const p = (at - 1) >> 1;
      const q = heap[p]!;
      if (key[q]! < k || (key[q]! === k && q < c)) break;
      heap[at] = q;
      at = p;
    }
    heap[at] = c;
  }

  private pop(): CellId {
    const { heap, key } = this;
    const top = heap[0]!;
    const last = heap[--this.size]!;
    const k = key[last]!;
    let at = 0;
    for (;;) {
      let child = 2 * at + 1;
      if (child >= this.size) break;
      const r = child + 1;
      if (r < this.size) {
        const a = heap[r]!;
        const b = heap[child]!;
        if (key[a]! < key[b]! || (key[a]! === key[b]! && a < b)) child = r;
      }
      const c = heap[child]!;
      if (k < key[c]! || (k === key[c]! && last < c)) break;
      heap[at] = c;
      at = child;
    }
    heap[at] = last;
    return top;
  }

  run(height: ArrayLike<number>, base: Uint8Array): void {
    const { adj, adjStart, count } = this.grid;
    const { level, next, order, jitter, bias, seen } = this;
    const { km } = this.compass;
    this.length = 0;
    this.size = 0;
    seen.fill(0);
    for (let i = 0; i < count; i++) {
      if (!base[i]) continue;
      seen[i] = 1;
      next[i] = -1;
      level[i] = height[i]!;
    }
    for (let i = 0; i < count; i++) {
      if (!base[i]) continue;
      for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
        const n = adj[k]!;
        if (seen[n]) continue;
        seen[n] = 1;
        level[n] = Math.max(height[n]!, height[i]!);
        next[n] = i;
        this.push(n, level[n]! + jitter[n]!);
      }
    }
    while (this.size > 0) {
      const c = this.pop();
      order[this.length++] = c;
      const l = level[c]!;
      // Away from hollows and flats water takes the steepest way down.
      if (height[c]! >= l) {
        let steepest = 0;
        for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
          const n = adj[k]!;
          if (seen[n] !== 2 && !base[n]) continue;
          const s = ((l - Math.max(level[n]!, height[n]!)) / km[k]!) * bias[k]!;
          if (s > steepest) {
            steepest = s;
            next[c] = n;
          }
        }
      }
      seen[c] = 2;
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
        const n = adj[k]!;
        if (seen[n]) continue;
        seen[n] = 1;
        level[n] = Math.max(height[n]!, l);
        next[n] = c;
        this.push(n, level[n]! + jitter[n]!);
      }
    }
  }
}

/** km^2 below which salt water that the ocean cannot reach is a lake, and has to live on its rivers. */
const INLAND_SEA = 75000;

/** Marks the hollows below sea level that no sea fills. */
export function landlocked(grid: GeoGrid, height: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(grid.count);
  for (const pool of patches(grid, (i) => height[i]! < 0)) {
    if (pool.reduce((s, c) => s + grid.areaKm2[c]!, 0) < INLAND_SEA) for (const c of pool) out[c] = 1;
  }
  return out;
}

export interface ErosionInput {
  /** Metres above the sea; changed in place. */
  height: Float64Array;
  /** Metres still to be raised over the whole run. */
  uplift: ArrayLike<number>;
  /** mm per year left over for rivers, and what the ground would like to evaporate beyond the rain. */
  runoff: ArrayLike<number>;
  deficit: ArrayLike<number>;
  steps: number;
}

/**
 * Stream-power erosion solved implicitly from the sea upward (Braun and Willett), with sediment that settles where rivers
 * slow down (Davy and Lague). Discharge, not area, does the cutting: hollows in dry country that evaporate all they
 * receive never cut their lip and stay closed.
 */
export function erode(grid: GeoGrid, flood: Flood, coarse: Coarse, input: ErosionInput, onStep: (step: number) => void): void {
  const { count, areaKm2 } = grid;
  const { height, uplift, runoff, deficit, steps } = input;
  const { level, next, order } = flood;
  const cell = spacingKm(grid);
  const base = new Uint8Array(count);
  const flow = new Float64Array(count);
  const load = new Float64Array(count);
  const before = new Float64Array(count);
  let gone = new Float64Array(count);
  let hollow = landlocked(grid, height);
  const K = 11 / steps;
  // Discharge as the area that would yield it at 400 mm of runoff.
  const unit = 1 / 400;

  for (let step = 0; step < steps; step++) {
    for (let i = 0; i < count; i++) {
      base[i] = height[i]! < 0 && !hollow[i] ? 1 : 0;
      flow[i] = 0;
    }
    if (step > 0) for (let i = 0; i < count; i++) if (!base[i]) height[i] = height[i]! + uplift[i]! / steps;
    flood.run(height, base);
    const n = flood.length;

    for (let o = n - 1; o >= 0; o--) {
      const i = order[o]!;
      let q = flow[i]! + (runoff[i]! + 12) * areaKm2[i]! * unit;
      if (level[i]! > height[i]! + 1) q -= deficit[i]! * areaKm2[i]! * unit;
      q = Math.max(0, q);
      flow[i] = q;
      const r = next[i]!;
      if (r >= 0) flow[r] = flow[r]! + q;
    }

    for (let o = 0; o < n; o++) {
      const i = order[o]!;
      const r = next[i]!;
      const h = height[i]!;
      before[i] = h;
      const low = base[r] ? Math.min(0, height[r]! * 0.02) : height[r]!;
      if (low >= h || level[i]! > h + 1) continue;
      const f = (K * dpow(flow[i]!, 0.45)) / cell;
      height[i] = (h + f * low) / (1 + f);
    }

    // Sediment: what was cut goes down the river and settles where the river has too little slope to carry it.
    for (let o = n - 1; o >= 0; o--) {
      const i = order[o]!;
      const r = next[i]!;
      const a = areaKm2[i]!;
      let s = load[i]! + Math.max(0, before[i]! - height[i]!) * a;
      load[i] = 0;
      if (s > 0) {
        const pool = level[i]! - height[i]!;
        let settle: number;
        if (pool > 1) settle = Math.min(0.5 * s, 0.6 * pool * a);
        else {
          const slope = Math.max(0, height[i]! - (base[r] ? 0 : height[r]!)) / cell;
          settle = Math.min(s * 0.3 * dexp(-slope / 1.1), 14 * a);
        }
        height[i] = height[i]! + settle / a;
        s -= settle;
      }
      if (base[r]) {
        // Most of it slides off into deep water; the rest builds the coast forward.
        const deep = -height[r]!;
        const ar = areaKm2[r]!;
        const build = Math.min(s * 0.12 * dexp(-deep / 130), (deep + 2) * ar * 0.5);
        height[r] = height[r]! + build / ar;
      } else load[r] = load[r]! + s;
    }

    // The crust floats: where much has been carried away the land rises again, and with it the ridges between the valleys.
    for (let o = 0; o < n; o++) {
      const i = order[o]!;
      gone[i] = gone[i]! + before[i]! - height[i]!;
    }
    if (step % 4 === 3) {
      const rebound = coarse.blur(gone, 160);
      for (let i = 0; i < count; i++) if (!base[i]) height[i] = Math.max(Math.min(0.5, height[i]!), height[i]! + 0.72 * rebound[i]!);
      gone = new Float64Array(count);
      hollow = landlocked(grid, height);
    }
    onStep(step);
  }
}

export interface Lake {
  cells: CellId[];
  /** Metres above the sea. */
  surface: number;
  salt: boolean;
  /** First cell of the river that leaves it, or -1. */
  outlet: CellId;
}

export interface Drainage {
  downstream: Int32Array;
  /** m^3/s */
  discharge: Float32Array;
  /** Index into `lakes`, or -1. */
  lakeAt: Int32Array;
  lakes: Lake[];
  /** Dry ends of closed basins. */
  sinks: CellId[];
  /** Total catchment above each cell, km^2. */
  catchment: Float64Array;
}

/** Turns (mm/year) x km^2 into m^3/s. */
const CUMEC = 1000 / (365.25 * 86400);

/**
 * Final drainage. Hollows become lakes if enough water reaches them to spill over the lip, salt lakes or dry pans if it
 * does not. `height` is adjusted so that water runs downhill everywhere.
 */
export function drain(
  grid: GeoGrid,
  flood: Flood,
  height: Float64Array,
  sea: Uint8Array,
  runoff: ArrayLike<number>,
  /** Net evaporation from open water, mm/year; negative where it rains more than that. */
  deficit: ArrayLike<number>,
): Drainage {
  const { adj, adjStart, count, areaKm2 } = grid;
  const { level, next, order } = flood;
  const lakeAt = new Int32Array(count).fill(-1);
  const lakes: Lake[] = [];
  const sinks: CellId[] = [];
  const base = Uint8Array.from(sea);

  flood.run(height, base);

  // ---- hollows: touching cells below the level they drain at. Two that touch always share the lip. ---------------------
  const hollowAt = new Int32Array(count).fill(-1);
  const hollows: CellId[][] = [];
  const sunk = (i: CellId): boolean => !base[i] && level[i]! - height[i]! >= 0.5;
  for (let o = 0; o < flood.length; o++) {
    if (hollowAt[order[o]!]! >= 0 || !sunk(order[o]!)) continue;
    const cells = [order[o]!];
    hollowAt[cells[0]!] = hollows.length;
    for (let head = 0; head < cells.length; head++) {
      const c = cells[head]!;
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
        const n = adj[k]!;
        if (hollowAt[n]! >= 0 || !sunk(n)) continue;
        hollowAt[n] = hollows.length;
        cells.push(n);
      }
    }
    hollows.push(cells);
  }

  // ---- water balance, from the headwaters down ----------------------------------------------------------------------
  const flow = new Float64Array(count);
  const inflowOf = new Float64Array(hollows.length);
  const waiting = Int32Array.from(hollows, (h) => h.length);
  const closed = new Uint8Array(hollows.length);
  for (let o = flood.length - 1; o >= 0; o--) {
    const i = order[o]!;
    const q = flow[i]! + runoff[i]! * areaKm2[i]!;
    const h = hollowAt[i]!;
    const r = next[i]!;
    if (h < 0) {
      flow[r] = flow[r]! + q;
      continue;
    }
    // Inside a hollow the water meets in one body before any of it leaves.
    inflowOf[h] = inflowOf[h]! + q;
    waiting[h] = waiting[h]! - 1;
    if (waiting[h]! > 0) continue;
    let loss = 0;
    for (const c of hollows[h]!) loss += (runoff[c]! + Math.max(-300, deficit[c]!)) * areaKm2[c]!;
    const left = inflowOf[h]! - loss;
    if (left > 0) flow[r] = flow[r]! + left;
    else closed[h] = 1;
  }

  // ---- closed basins keep their water: a salt lake as large as the sun allows, or a pan --------------------------------
  hollows.forEach((cells, h) => {
    if (!closed[h]) return;
    const byDepth = cells.slice().sort((a, b) => height[a]! - height[b]! || a - b);
    const floor = byDepth[0]!;
    let need = inflowOf[h]!;
    const wet: CellId[] = [];
    // Grow outward from the deepest cell so that the lake is one body.
    const ready = new Set<CellId>([floor]);
    for (const c of byDepth) {
      if (!ready.has(c)) continue;
      const drink = Math.max(200, deficit[c]! + runoff[c]!) * areaKm2[c]!;
      if (need < (wet.length === 0 ? 0.55 : 0.8) * drink) break;
      need -= drink;
      wet.push(c);
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) if (hollowAt[adj[k]!] === h) ready.add(adj[k]!);
    }
    if (wet.length === 0) {
      sinks.push(floor);
      base[floor] = 1;
      return;
    }
    const surface = height[wet[wet.length - 1]!]!;
    for (const c of wet) {
      lakeAt[c] = lakes.length;
      height[c] = surface;
      base[c] = 1;
    }
    lakes.push({ cells: wet, surface, salt: true, outlet: -1 });
  });

  // ---- open lakes: deep hollows stay under water, shallow ones have long been filled with mud -------------------------
  hollows.forEach((cells, h) => {
    if (closed[h]) return;
    const surface = cells.reduce((l, c) => Math.min(l, level[c]!), Infinity);
    const deep = cells.filter((c) => surface - height[c]! > 12);
    if (!deep.some((c) => surface - height[c]! >= 25)) return;
    for (const c of deep) {
      lakeAt[c] = lakes.length;
      height[c] = surface;
    }
    lakes.push({ cells: deep, surface, salt: false, outlet: -1 });
  });

  // ---- drainage of what is left ------------------------------------------------------------------------------------------
  flood.run(height, base);
  for (let o = 0; o < flood.length; o++) {
    const i = order[o]!;
    if (lakeAt[i]! >= 0) continue;
    const r = next[i]!;
    // Silted hollows and flats get the faint slope a river needs.
    const floor = (sea[r] ? 0 : height[r]!) + 0.2;
    if (height[i]! < floor) height[i] = floor;
  }

  const downstream = new Int32Array(count).fill(-1);
  const discharge = new Float32Array(count);
  const catchment = new Float64Array(count);
  const spill = new Float64Array(lakes.length);
  const spillArea = new Float64Array(lakes.length);
  const lakeLeft = Int32Array.from(lakes, (l) => l.cells.length);
  flow.fill(0);
  for (let i = 0; i < count; i++) if (base[i] && !sea[i]) catchment[i] = areaKm2[i]!;
  for (let o = flood.length - 1; o >= 0; o--) {
    const i = order[o]!;
    const r = next[i]!;
    const l = lakeAt[i]!;
    const area = catchment[i]! + areaKm2[i]!;
    if (l < 0) {
      // Rivers lose water on the way through dry country: a little to the sun, more to the sand if they are small.
      const q = flow[i]! + runoff[i]! * areaKm2[i]!;
      const cumec = q * CUMEC;
      const thirsty = Math.max(0, deficit[i]!) / 1500;
      const loss = Math.min(0.5, thirsty * (0.012 + 0.9 / (cumec + 12)));
      const out = q * (1 - loss);
      discharge[i] = out * CUMEC;
      catchment[i] = area;
      downstream[i] = r;
      flow[r] = flow[r]! + out;
      if (!sea[r]) catchment[r] = catchment[r]! + area;
      continue;
    }
    const lake = lakes[l]!;
    spill[l] = spill[l]! + flow[i]! - Math.max(-300, deficit[i]!) * areaKm2[i]!;
    spillArea[l] = spillArea[l]! + area;
    lakeLeft[l] = lakeLeft[l]! - 1;
    if (lakeLeft[l]! > 0) continue;
    // The cell reached first, and so handled last here, is the one at the lip.
    const out = Math.max(0, spill[l]!);
    for (const c of lake.cells) {
      discharge[c] = out * CUMEC;
      catchment[c] = spillArea[l]!;
    }
    lake.outlet = lakeAt[r]! >= 0 || sea[r] ? -1 : r;
    flow[r] = flow[r]! + out;
    if (!sea[r]) catchment[r] = catchment[r]! + spillArea[l]!;
  }
  for (let i = 0; i < count; i++) {
    if (!base[i] || sea[i]) continue;
    discharge[i] = flow[i]! * CUMEC;
  }
  for (const l of lakes)
    if (l.salt) {
      let q = 0;
      for (const c of l.cells) q += flow[c]!;
      for (const c of l.cells) discharge[c] = q * CUMEC;
    }
  return { downstream, discharge, lakeAt, lakes, sinks, catchment };
}

/** Hollows scoured by the ice sheets of colder ages: the lake districts of high latitudes. */
export function scour(grid: GeoGrid, height: Float64Array, temp: ArrayLike<number>, rng: Rng): void {
  const { x, y, z, count } = grid;
  const n = new Noise3(rng.fork('ice age'));
  for (let i = 0; i < count; i++) {
    const h = height[i]!;
    if (h < 25 || h > 900) continue;
    const cold = clamp((4.5 - temp[i]!) / 5, 0, 1);
    if (cold <= 0) continue;
    const v = n.fbm(x[i]! * 13, y[i]! * 13, z[i]! * 13, 3);
    const deep = clamp((v - 0.3) / 0.3, 0, 1) * cold * 170;
    height[i] = Math.max(8, h - deep);
  }
}
