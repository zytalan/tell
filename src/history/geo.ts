/**
 * What the land offers people, worked out once per planet: how many could live where and by what means, what it costs
 * to get about, where a town would want to stand, and where nobody will ever come looking for you.
 *
 * Everything here is indexed by land index (position in `cell`), not by cell id, except where it says otherwise.
 */
import { MinHeap, clamp01, dlog10, dpow, hash01, ramp, type Rng } from '../kernel/index.ts';
import { distanceKm, spacingKm } from '../planet/grid.ts';
import { BIOMES, type Biome, type CellId, type Deposit, type GeoGrid, type Planet } from '../planet/types.ts';

export interface Geo {
  readonly planet: Planet;
  readonly grid: GeoGrid;
  /** Number of land cells. */
  readonly n: number;
  /** Land index to cell id, ascending. */
  readonly cell: Uint32Array;
  /** Cell id to land index, -1 at sea. */
  readonly at: Int32Array;
  /** Neighbouring land cells: `adj[start[i] .. start[i+1])`. */
  readonly start: Uint32Array;
  readonly adj: Uint32Array;
  /** Shores within a short crossing, on other islands or across a gulf: `hopTo[hopStart[i] .. hopStart[i+1])`. */
  readonly hopStart: Uint32Array;
  readonly hopTo: Uint32Array;
  /** Kilometres of open water for each hop. */
  readonly hopKm: Float32Array;
  /** Distance between neighbouring cells, km. */
  readonly spacing: number;
  /** Days on foot to cross the cell. */
  readonly rough: Float32Array;
  /** People the cell can feed by each means, before climate and technique. */
  readonly forage: Float32Array;
  readonly farm: Float32Array;
  readonly flood: Float32Array;
  readonly herd: Float32Array;
  readonly fish: Float32Array;
  /** 0..1, how badly a failed rain hurts here. */
  readonly dry: Float32Array;
  /** 0..1, strength of the river through the cell. */
  readonly river: Float32Array;
  /** Attraction for a town, about 0..1.5. */
  readonly site: Float32Array;
  /** 0..1, how remote and hard to govern. */
  readonly refuge: Float32Array;
  /** Connected piece of land, and how many cells each piece has. */
  readonly mass: Int32Array;
  readonly massCells: number[];
  /** Deposits near enough to be worked from the cell (own cell and neighbours). */
  readonly ore: ReadonlyMap<number, Deposit[]>;
  /** Landmarks on or beside a cell, by land index. */
  readonly marks: ReadonlyMap<number, number[]>;
}

const FORAGE: Partial<Record<Biome, number>> = {
  tundra: 0.015,
  taiga: 0.035,
  steppe: 0.07,
  'temperate-forest': 0.11,
  'temperate-rainforest': 0.2,
  mediterranean: 0.2,
  desert: 0.004,
  'cold-desert': 0.006,
  savanna: 0.16,
  'dry-forest': 0.14,
  rainforest: 0.06,
  alpine: 0.015,
  wetland: 0.22,
};

/** Share of good soil that hoe and ard can really use under each cover. */
const TILLABLE: Partial<Record<Biome, number>> = {
  tundra: 0.03,
  taiga: 0.25,
  steppe: 0.55,
  'temperate-forest': 0.8,
  'temperate-rainforest': 0.6,
  mediterranean: 1,
  desert: 0.3,
  'cold-desert': 0.25,
  savanna: 0.8,
  'dry-forest': 0.85,
  rainforest: 0.35,
  alpine: 0.2,
  wetland: 0.8,
};

const HERD: Partial<Record<Biome, number>> = {
  tundra: 0.05,
  taiga: 0.04,
  steppe: 0.85,
  'temperate-forest': 0.25,
  'temperate-rainforest': 0.15,
  mediterranean: 0.4,
  desert: 0.05,
  'cold-desert': 0.2,
  savanna: 0.5,
  'dry-forest': 0.22,
  rainforest: 0.03,
  alpine: 0.3,
  wetland: 0.2,
};

/** Ores a town would be founded for. */
const DRAW: Partial<Record<string, number>> = {
  copper: 0.22,
  tin: 0.32,
  gold: 0.22,
  silver: 0.22,
  iron: 0.08,
  salt: 0.16,
  lapis: 0.2,
  obsidian: 0.1,
  turquoise: 0.08,
};

export function surveyLand(planet: Planet, rng: Rng): Geo {
  const { grid, land, roughness, fertility, temp, rain, discharge, riverAt, coastal, downstream } = planet;
  const at = new Int32Array(grid.count).fill(-1);
  const list: number[] = [];
  for (let c = 0; c < grid.count; c++)
    if (land[c]) {
      at[c] = list.length;
      list.push(c);
    }
  const n = list.length;
  const cell = Uint32Array.from(list);
  const biome = (i: number): Biome => BIOMES[planet.biome[cell[i]!]!]!;

  const start = new Uint32Array(n + 1);
  const adj: number[] = [];
  for (let i = 0; i < n; i++) {
    const c = cell[i]!;
    for (let k = grid.adjStart[c]!; k < grid.adjStart[c + 1]!; k++) {
      const j = at[grid.adj[k]!]!;
      if (j >= 0) adj.push(j);
    }
    start[i + 1] = adj.length;
  }

  const mass = new Int32Array(n).fill(-1);
  const massCells: number[] = [];
  for (let i = 0; i < n; i++) {
    if (mass[i]! >= 0) continue;
    const id = massCells.length;
    const queue = [i];
    mass[i] = id;
    for (let h = 0; h < queue.length; h++)
      for (let k = start[queue[h]!]!; k < start[queue[h]! + 1]!; k++) {
        const j = adj[k]!;
        if (mass[j]! >= 0) continue;
        mass[j] = id;
        queue.push(j);
      }
    massCells.push(queue.length);
  }

  const spacing = spacingKm(grid);
  const rough = new Float32Array(n);
  const forage = new Float32Array(n);
  const farm = new Float32Array(n);
  const flood = new Float32Array(n);
  const herd = new Float32Array(n);
  const fish = new Float32Array(n);
  const dry = new Float32Array(n);
  const river = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = cell[i]!;
    const b = biome(i);
    if (b === 'lake' || b === 'ice') {
      rough[i] = roughness[c]!;
      continue;
    }
    const area = grid.areaKm2[c]!;
    const t = temp[c]!;
    const r = rain[c]!;
    rough[i] = roughness[c]!;
    river[i] = riverAt[c]! >= 0 ? ramp(dlog10(Math.max(1, discharge[c]!)), 2.1, 3.9) : 0;
    let lakeside = 0;
    for (let k = grid.adjStart[c]!; k < grid.adjStart[c + 1]!; k++) if (BIOMES[planet.biome[grid.adj[k]!]!] === 'lake') lakeside = 1;
    const season = ramp(t, 1, 11);
    const gentle = 1 - 0.8 * ramp(rough[i]!, 2.2, 5);
    forage[i] = area * ((FORAGE[b] ?? 0) + 0.12 * river[i]!) * (0.4 + 0.6 * season);
    farm[i] = area * 7.5 * dpow(clamp01(fertility[c]!), 1.35) * (TILLABLE[b] ?? 0) * season * gentle;
    // Great rivers through dry warm country: the fields a canal can reach, not the rain that falls on them.
    flood[i] = area * 38 * dpow(river[i]!, 1.4) * ramp(r, 700, 250) * ramp(t, 8, 16) * gentle;
    herd[i] = area * (HERD[b] ?? 0) * (0.35 + 0.65 * ramp(r, 60, 350)) * (0.5 + 0.5 * season);
    const waters = coastal[c] ? 0.3 + 0.25 * ramp(t, 20, 6) + 0.25 * river[i]! : 0;
    fish[i] = area * (waters + 0.22 * lakeside + 0.16 * river[i]!) * (0.35 + 0.65 * ramp(t, -4, 8));
    dry[i] = ramp(r, 1000, 280) * (1 - 0.65 * river[i]!);
  }

  const ore = new Map<number, Deposit[]>();
  for (const d of planet.deposits) {
    const i = at[d.cell]!;
    if (i < 0) continue;
    const near = [i];
    for (let k = start[i]!; k < start[i + 1]!; k++) near.push(adj[k]!);
    for (const j of near) {
      const l = ore.get(j);
      if (l) l.push(d);
      else ore.set(j, [d]);
    }
  }

  const marks = new Map<number, number[]>();
  for (const m of planet.landmarks) {
    const water = m.kind === 'sea' || m.kind === 'gulf' || m.kind === 'strait' || m.kind === 'lake';
    const touched = new Set<number>();
    for (const c of m.cells) {
      const i = at[c]!;
      if (i >= 0) touched.add(i);
      if (water || m.kind === 'river' || m.kind === 'peak' || m.kind === 'volcano')
        for (let k = grid.adjStart[c]!; k < grid.adjStart[c + 1]!; k++) {
          const j = at[grid.adj[k]!]!;
          if (j >= 0) touched.add(j);
        }
    }
    for (const i of [...touched].sort((a, b) => a - b)) {
      const l = marks.get(i);
      if (l) l.push(m.id);
      else marks.set(i, [m.id]);
    }
  }

  const inflow = new Uint8Array(grid.count);
  for (let c = 0; c < grid.count; c++) {
    const d = downstream[c]!;
    if (land[c] && d >= 0 && riverAt[c]! >= 0 && discharge[c]! > 150) inflow[d] = inflow[d]! + 1;
  }
  const site = new Float32Array(n);
  const refuge = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = cell[i]!;
    let around = 0;
    let fields = 0;
    const deg = start[i + 1]! - start[i]!;
    for (let k = start[i]!; k < start[i + 1]!; k++) {
      around += rough[adj[k]!]!;
      fields += farm[adj[k]!]!;
    }
    around = deg > 0 ? around / deg : 1;
    let sea = 0;
    for (let k = grid.adjStart[c]!; k < grid.adjStart[c + 1]!; k++) if (!land[grid.adj[k]!]) sea++;
    const down = downstream[c]!;
    const mouth = river[i]! > 0.1 && down >= 0 && !land[down] ? 1 : 0;
    let mines = 0;
    for (const d of ore.get(i) ?? []) mines = Math.max(mines, (DRAW[d.mineral] ?? 0) * (0.5 + 0.5 * d.richness));
    const s =
      0.2 +
      0.5 * dpow(river[i]!, 0.6) +
      (sea > 0 ? 0.14 : 0) +
      (sea > 0 && sea < 4 ? 0.1 : 0) +
      0.28 * mouth +
      (inflow[c]! > 1 && river[i]! > 0.15 ? 0.2 : 0) +
      0.25 * clamp01((around - rough[i]!) / 2.5) +
      0.3 * ramp(fields / Math.max(1, deg) / Math.max(1, grid.areaKm2[c]!), 0.3, 2.5) +
      mines +
      0.22 * hash01(rng.key, 'site', c);
    const water = rain[c]! < 170 && river[i]! < 0.05 ? 0.45 : 1;
    const biomeHere = biome(i);
    site[i] = biomeHere === 'lake' || biomeHere === 'ice' ? 0 : s * water * (1 - 0.6 * ramp(rough[i]!, 3, 6));
    const isle = ramp(massCells[mass[i]!]! * grid.areaKm2[c]!, 400_000, 20_000);
    refuge[i] =
      forage[i] === 0
        ? 0
        : clamp01(0.75 * ramp(Math.max(rough[i]!, 0.8 * around), 1.8, 5) + 0.7 * isle + (biomeHere === 'wetland' ? 0.35 : 0) + (biomeHere === 'rainforest' ? 0.2 : 0));
  }

  const hops = shortCrossings(planet, at, cell, mass);
  return {
    planet,
    grid,
    n,
    cell,
    at,
    start,
    adj: Uint32Array.from(adj),
    ...hops,
    spacing,
    rough,
    forage,
    farm,
    flood,
    herd,
    fish,
    dry,
    river,
    site,
    refuge,
    mass,
    massCells,
    ore,
    marks,
  };
}

/** Widest water that people cross without knowing what is on the other side. */
const CROSSING_KM = 190;

function shortCrossings(
  planet: Planet,
  at: Int32Array,
  cell: Uint32Array,
  mass: Int32Array,
): Pick<Geo, 'hopStart' | 'hopTo' | 'hopKm'> {
  const { grid, coastal } = planet;
  const steps = Math.max(1, Math.round(CROSSING_KM / spacingKm(grid)));
  const n = cell.length;
  const hopStart = new Uint32Array(n + 1);
  const to: number[] = [];
  const km: number[] = [];
  const stamp = new Int32Array(grid.count).fill(-1);
  for (let i = 0; i < n; i++) {
    const c = cell[i]!;
    if (coastal[c]) {
      const found: { j: number; d: number }[] = [];
      let ring = [c];
      stamp[c] = i;
      for (let s = 0; s <= steps && ring.length > 0; s++) {
        const next: number[] = [];
        for (const q of ring)
          for (let k = grid.adjStart[q]!; k < grid.adjStart[q + 1]!; k++) {
            const m = grid.adj[k]!;
            if (stamp[m] === i) continue;
            stamp[m] = i;
            const j = at[m]!;
            if (j < 0) next.push(m);
            else if (s > 0) {
              const d = distanceKm(grid, c, m);
              if (mass[j] !== mass[i] || d > 2.5 * spacingKm(grid)) found.push({ j, d });
            }
          }
        ring = next;
      }
      found.sort((a, b) => a.d - b.d || a.j - b.j);
      for (const f of found.slice(0, 6)) {
        to.push(f.j);
        km.push(f.d);
      }
    }
    hopStart[i + 1] = to.length;
  }
  return { hopStart, hopTo: Uint32Array.from(to), hopKm: Float32Array.from(km) };
}

/**
 * Least-cost travel over land and water. One instance is reused for thousands of small searches, so it keeps its
 * arrays and marks what it has touched with a run number instead of clearing them.
 */
export class Pathfinder {
  private readonly grid: GeoGrid;
  /** Days for each entry of `grid.adj`, and whether the step touches water. */
  private readonly days: Float32Array;
  private readonly wet: Uint8Array;
  private readonly total: Float64Array;
  private readonly prev: Int32Array;
  private readonly root: Int32Array;
  private readonly mark: Int32Array;
  private readonly done: Int32Array;
  private run = 0;
  private heapKey: Float64Array;
  private heapCell: Int32Array;
  private size = 0;
  /** Cells settled by the last search, nearest first. */
  readonly settled: CellId[] = [];

  constructor(planet: Planet) {
    const { grid, roughness, land, riverAt, discharge } = planet;
    this.grid = grid;
    const n = grid.count;
    this.days = new Float32Array(grid.adj.length);
    this.wet = new Uint8Array(grid.adj.length);
    const scale = spacingKm(grid) / 50;
    for (let c = 0; c < n; c++)
      for (let k = grid.adjStart[c]!; k < grid.adjStart[c + 1]!; k++) {
        const d = grid.adj[k]!;
        let w = 0.5 * (roughness[c]! + roughness[d]!) * scale;
        if (land[c] && land[d] && riverAt[c]! >= 0 && riverAt[c] === riverAt[d] && Math.min(discharge[c]!, discharge[d]!) > 500) w *= 0.6;
        if (land[c] !== land[d]) w = 0.5 * Math.min(roughness[c]!, roughness[d]!) * scale + 0.6;
        this.days[k] = w;
        this.wet[k] = land[c] && land[d] ? 0 : 1;
      }
    this.total = new Float64Array(n);
    this.prev = new Int32Array(n);
    this.root = new Int32Array(n);
    this.mark = new Int32Array(n).fill(-1);
    this.done = new Int32Array(n).fill(-1);
    this.heapKey = new Float64Array(1 << 14);
    this.heapCell = new Int32Array(1 << 14);
  }

  private push(key: number, c: number): void {
    if (this.size === this.heapCell.length) {
      const k = new Float64Array(this.size * 2);
      const v = new Int32Array(this.size * 2);
      k.set(this.heapKey);
      v.set(this.heapCell);
      this.heapKey = k;
      this.heapCell = v;
    }
    const hk = this.heapKey;
    const hc = this.heapCell;
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      const pk = hk[p]!;
      if (pk < key || (pk === key && hc[p]! <= c)) break;
      hk[i] = pk;
      hc[i] = hc[p]!;
      i = p;
    }
    hk[i] = key;
    hc[i] = c;
  }

  private pop(): number {
    const hk = this.heapKey;
    const hc = this.heapCell;
    const top = hc[0]!;
    const n = --this.size;
    if (n > 0) {
      const key = hk[n]!;
      const c = hc[n]!;
      let i = 0;
      for (;;) {
        let l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        if (r < n && (hk[r]! < hk[l]! || (hk[r]! === hk[l]! && hc[r]! < hc[l]!))) l = r;
        if (hk[l]! > key || (hk[l]! === key && hc[l]! >= c)) break;
        hk[i] = hk[l]!;
        hc[i] = hc[l]!;
        i = l;
      }
      hk[i] = key;
      hc[i] = c;
    }
    return top;
  }

  /**
   * Search outward from `sources` up to `limit` days. `water` multiplies the price of steps on or into water (0 forbids
   * them); `late` gives each source a handicap in days.
   */
  flood(sources: ArrayLike<CellId>, limit: number, water = 1, late?: ArrayLike<number>): void {
    const { adj, adjStart } = this.grid;
    const { days, wet, total, prev, root, mark, done, settled } = this;
    const run = ++this.run;
    this.size = 0;
    settled.length = 0;
    for (let s = 0; s < sources.length; s++) {
      const c = sources[s]!;
      if (mark[c] === run) continue;
      mark[c] = run;
      total[c] = late ? late[s]! : 0;
      prev[c] = -1;
      root[c] = c;
      this.push(total[c]!, c);
    }
    while (this.size > 0) {
      const c = this.pop();
      if (done[c] === run) continue;
      done[c] = run;
      settled.push(c);
      const base = total[c]!;
      const end = adjStart[c + 1]!;
      for (let k = adjStart[c]!; k < end; k++) {
        const d = adj[k]!;
        if (done[d] === run) continue;
        let w = days[k]!;
        if (wet[k]) {
          if (water === 0) continue;
          w *= water;
        }
        const t = base + w;
        if (t > limit || (mark[d] === run && t >= total[d]!)) continue;
        mark[d] = run;
        total[d] = t;
        prev[d] = c;
        root[d] = root[c]!;
        this.push(t, d);
      }
    }
  }

  /** Days from the nearest source of the last search; Infinity if it was not reached. */
  cost(c: CellId): number {
    return this.done[c] === this.run ? this.total[c]! : Infinity;
  }

  source(c: CellId): CellId {
    return this.done[c] === this.run ? this.root[c]! : -1;
  }

  /** Cells from the source to `c`, both included. */
  path(c: CellId): CellId[] {
    if (this.done[c] !== this.run) return [];
    const out: CellId[] = [];
    for (let k = c; k >= 0; k = this.prev[k]!) out.push(k);
    return out.reverse();
  }
}

/** Least-cost search over land cells and short crossings, in land indices, with whatever price the caller puts on a step. */
export class LandSearch {
  private readonly geo: Geo;
  private readonly heap = new MinHeap();
  private readonly total: Float64Array;
  private readonly root: Int32Array;
  private readonly mark: Int32Array;
  private readonly done: Int32Array;
  private run = 0;
  /** Cells reached by the last search, nearest first. */
  readonly settled: number[] = [];

  constructor(geo: Geo) {
    this.geo = geo;
    this.total = new Float64Array(geo.n);
    this.root = new Int32Array(geo.n);
    this.mark = new Int32Array(geo.n).fill(-1);
    this.done = new Int32Array(geo.n).fill(-1);
  }

  /** `step(i, j, km)` prices a move; `km` is 0 over land and the width of the water for a crossing. Infinity forbids it. */
  flood(sources: readonly number[], step: (i: number, j: number, km: number) => number): void {
    const { geo, heap, total, root, mark, done, settled } = this;
    const run = ++this.run;
    heap.clear();
    settled.length = 0;
    const offer = (j: number, t: number, r: number): void => {
      if (t === Infinity || done[j] === run || (mark[j] === run && t >= total[j]!)) return;
      mark[j] = run;
      total[j] = t;
      root[j] = r;
      heap.push(j, t);
    };
    for (const s of sources) offer(s, 0, s);
    while (heap.size > 0) {
      const i = heap.pop();
      if (done[i] === run) continue;
      done[i] = run;
      settled.push(i);
      const base = total[i]!;
      for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++) offer(geo.adj[k]!, base + step(i, geo.adj[k]!, 0), root[i]!);
      for (let k = geo.hopStart[i]!; k < geo.hopStart[i + 1]!; k++) offer(geo.hopTo[k]!, base + step(i, geo.hopTo[k]!, geo.hopKm[k]!), root[i]!);
    }
  }

  cost(i: number): number {
    return this.done[i] === this.run ? this.total[i]! : Infinity;
  }

  source(i: number): number {
    return this.done[i] === this.run ? this.root[i]! : -1;
  }
}
