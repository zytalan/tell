/**
 * Plates, crust and the relief they make before water touches it.
 *
 * Plates and continents are grown on a mosaic of some 180 blocks whose outlines are functions of position, not of
 * the grid. The same seed therefore gives the same geography at every resolution, only coarser or finer.
 */
import {
  DEG,
  Noise3,
  PI,
  clamp,
  clamp01,
  dexp,
  dcos,
  dsin,
  lerp,
  smoothstep,
  type Rng,
} from '../kernel/index.ts';
import { blur, cellAt, distanceKm, makeGrid, seaLevel, spacingKm, spread, within } from './grid.ts';
import type { CellId, GeoGrid } from './types.ts';

const BLOCKS = 180;
/** Resolution at which blocks learn who their neighbours are; fixed, so that it never depends on the grid asked for. */
const MOSAIC_FREQ = 20;

/** The plan of a planet: which block belongs to which plate and continent, and how the plates move. */
export interface Blueprint {
  /** Block centres, xyz. */
  site: Float64Array;
  warp: Noise3;
  /** Plate of each block. */
  plate: Int32Array;
  plateCount: number;
  /** Angular velocity of each plate, xyz; length 1 is the fastest a plate goes. */
  spin: Float64Array;
  /** What each block is made of: 0 ocean floor, 1 continent; between, drowned or thinned crust. */
  crust: Float64Array;
  /** The same for the plates of an earlier age, whose collisions left worn ranges. */
  oldPlate: Int32Array;
  oldSpin: Float64Array;
  plumes: { x: number; y: number; z: number; strength: number }[];
}

export interface Tectonics {
  plate: Uint8Array;
  /** 0 ocean floor .. 1 continental. */
  crust: Float32Array;
  /** Relief before erosion in metres, relative to no particular level. */
  relief: Float64Array;
  /** The part of `relief` that is still being pushed up. */
  uplift: Float64Array;
  seismic: Float32Array;
  /** 0..1: magma from subduction, plumes and rifts. */
  volcanic: Float32Array;
  /** 0..1: volcanic belt above a subduction zone. */
  arc: Float32Array;
  /** 0..1: root of a collision range. */
  collision: Float32Array;
  /** 0..1: continental rift. */
  rift: Float32Array;
  /** 0..1: worn range of an earlier age. */
  old: Float32Array;
  /** Cells on top of a plume or its trail, strongest first. */
  hotspots: { cell: CellId; strength: number }[];
}

/** Block mosaic on the fixed coarse grid: areas and shared borders. */
interface Mosaic {
  area: Float64Array;
  touch: number[][];
  lat: Float64Array;
}

const V = new Float64Array(3);

/** Pushes a point sideways by smooth noise so that straight borders become natural ones. Result in V. */
function warpPoint(n: Noise3, x: number, y: number, z: number): void {
  const a = 0.15;
  const f = 1.7;
  const dx = n.fbm(x * f + 11.3, y * f, z * f, 5, 2.1, 0.55);
  const dy = n.fbm(x * f, y * f + 27.1, z * f, 5, 2.1, 0.55);
  const dz = n.fbm(x * f, y * f, z * f + 41.7, 5, 2.1, 0.55);
  V[0] = x + a * dx;
  V[1] = y + a * dy;
  V[2] = z + a * dz;
}

function blockOf(bp: { site: Float64Array; warp: Noise3 }, x: number, y: number, z: number): number {
  warpPoint(bp.warp, x, y, z);
  const px = V[0]!;
  const py = V[1]!;
  const pz = V[2]!;
  const s = bp.site;
  let best = 0;
  let bd = -Infinity;
  for (let k = 0, p = 0; k < BLOCKS; k++, p += 3) {
    const d = s[p]! * px + s[p + 1]! * py + s[p + 2]! * pz;
    if (d > bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}

function randomPoint(rng: Rng, out: Float64Array, at: number): void {
  const z = rng.range(-1, 1);
  const a = rng.range(0, 2 * PI);
  const r = Math.sqrt(1 - z * z);
  out[at] = r * dcos(a);
  out[at + 1] = r * dsin(a);
  out[at + 2] = z;
}

/** Points spread fairly evenly: each new one is the best of a few random candidates. */
function scatter(rng: Rng, n: number, candidates: number): Float64Array {
  const out = new Float64Array(n * 3);
  const c = new Float64Array(3);
  for (let i = 0; i < n; i++) {
    let far = -1;
    for (let t = 0; t < candidates; t++) {
      randomPoint(rng, c, 0);
      let near = Infinity;
      for (let j = 0; j < i * 3; j += 3) {
        const d = (out[j]! - c[0]!) * (out[j]! - c[0]!) + (out[j + 1]! - c[1]!) * (out[j + 1]! - c[1]!) + (out[j + 2]! - c[2]!) * (out[j + 2]! - c[2]!);
        if (d < near) near = d;
      }
      if (near > far) {
        far = near;
        out[i * 3] = c[0]!;
        out[i * 3 + 1] = c[1]!;
        out[i * 3 + 2] = c[2]!;
      }
    }
  }
  return out;
}

function mosaicOf(bp: { site: Float64Array; warp: Noise3 }, coarse: GeoGrid): Mosaic {
  const of = new Int32Array(coarse.count);
  const area = new Float64Array(BLOCKS);
  const lat = new Float64Array(BLOCKS);
  for (let i = 0; i < coarse.count; i++) {
    const b = blockOf(bp, coarse.x[i]!, coarse.y[i]!, coarse.z[i]!);
    of[i] = b;
    area[b] = area[b]! + coarse.areaKm2[i]!;
    lat[b] = lat[b]! + coarse.lat[i]! * coarse.areaKm2[i]!;
  }
  const border = new Int32Array(BLOCKS * BLOCKS);
  for (let i = 0; i < coarse.count; i++)
    for (let k = coarse.adjStart[i]!; k < coarse.adjStart[i + 1]!; k++) {
      const o = of[coarse.adj[k]!]!;
      if (o !== of[i]!) border[of[i]! * BLOCKS + o] = border[of[i]! * BLOCKS + o]! + 1;
    }
  const touch: number[][] = [];
  for (let b = 0; b < BLOCKS; b++) {
    const t: number[] = [];
    for (let o = 0; o < BLOCKS; o++) if (border[b * BLOCKS + o]! >= 2) t.push(o);
    touch.push(t);
    if (area[b]! > 0) lat[b] = lat[b]! / area[b]!;
  }
  return { area, touch, lat };
}

/** Random flood fill over the blocks from `count` seeds that grow at very different rates. */
function growPlates(rng: Rng, m: Mosaic, site: Float64Array, count: number, unevenness: number): Int32Array {
  const owner = new Int32Array(BLOCKS).fill(-1);
  const pace = new Float64Array(count);
  const seeds: number[] = [];
  /** How many blocks of each plate a block touches, times the plate's pace: its chance to be taken next. */
  const pull = new Float64Array(BLOCKS * count);
  let total = 0;
  const take = (b: number, p: number): void => {
    owner[b] = p;
    for (let q = 0; q < count; q++) {
      total -= pull[b * count + q]!;
      pull[b * count + q] = 0;
    }
    for (const t of m.touch[b]!) {
      if (owner[t]! >= 0) continue;
      pull[t * count + p] = pull[t * count + p]! + pace[p]!;
      total += pace[p]!;
    }
  };
  for (let p = 0; p < count; p++) {
    let best = -1;
    let far = -1;
    for (let t = 0; t < 6; t++) {
      const c = rng.int(BLOCKS);
      if (owner[c]! >= 0 || m.area[c]! === 0) continue;
      let near = Infinity;
      for (const s of seeds) {
        const d = 1 - (site[c * 3]! * site[s * 3]! + site[c * 3 + 1]! * site[s * 3 + 1]! + site[c * 3 + 2]! * site[s * 3 + 2]!);
        near = Math.min(near, d);
      }
      if (near > far) {
        far = near;
        best = c;
      }
    }
    if (best < 0) best = owner.indexOf(-1);
    // Quantised, so that the running total of chances stays exact.
    pace[p] = Math.max(1, Math.round(64 * dexp(rng.gauss(0, unevenness))));
    seeds.push(best);
    take(best, p);
  }
  while (total > 0) {
    let r = rng.float() * total;
    let at = 0;
    for (; at < pull.length; at++) {
      r -= pull[at]!;
      if (r < 0) break;
    }
    if (at >= pull.length) break;
    take(Math.floor(at / count), at % count);
  }
  for (let b = 0; b < BLOCKS; b++) if (owner[b]! < 0) owner[b] = 0;
  return owner;
}

function spins(rng: Rng, count: number, slowest: number): Float64Array {
  const out = new Float64Array(count * 3);
  for (let p = 0; p < count; p++) {
    const r = rng.fork(p);
    randomPoint(r, out, p * 3);
    const w = r.range(slowest, 1);
    for (let k = 0; k < 3; k++) out[p * 3 + k] = out[p * 3 + k]! * w;
  }
  return out;
}

/** Grows a few continents of unequal size and shape over the blocks. */
function growCrust(rng: Rng, m: Mosaic, plate: Int32Array, plateCount: number, share: number): Float64Array {
  const crust = new Float64Array(BLOCKS);
  const owner = new Int32Array(BLOCKS).fill(-1);
  let total = 0;
  for (let b = 0; b < BLOCKS; b++) total += m.area[b]!;

  const n = rng.between(4, 6);
  const sizes: number[] = [];
  for (let c = 0; c < n; c++) sizes.push(dexp(rng.gauss(0, 0.55)));
  sizes.sort((a, b) => b - a);
  const sum = sizes.reduce((a, b) => a + b, 0);

  /** Land is most use to people outside the polar caps. */
  const mild = (b: number): number => 1 - 0.93 * smoothstep(Math.abs(m.lat[b]!), 50 * DEG, 74 * DEG);

  const used = new Uint8Array(plateCount);
  const grown = new Float64Array(n);
  const target = sizes.map((s) => (s / sum) * share * total);
  const shape: { compact: number; roam: number }[] = [];
  for (let c = 0; c < n; c++) {
    const seed = rng.weighted(
      Array.from({ length: BLOCKS }, (_, b) => {
        if (owner[b]! >= 0 || m.area[b]! === 0) return 0;
        const crowded = m.touch[b]!.some((t) => owner[t]! >= 0);
        return mild(b) * (used[plate[b]!]! ? 0.1 : 1) * (crowded ? 0.02 : 1);
      }),
    );
    if (seed < 0) continue;
    owner[seed] = c;
    used[plate[seed]!] = 1;
    grown[c] = m.area[seed]!;
    shape.push({ compact: rng.range(0.6, 2.2), roam: rng.range(0.04, 0.3) });
  }
  // All grow together, in proportion to what they still lack, so that none is boxed in by an earlier one.
  for (;;) {
    const lack = target.map((t, c) => Math.max(0, t - grown[c]!));
    const c = rng.weighted(lack);
    if (c < 0) break;
    const w = new Float64Array(BLOCKS);
    const s = shape[c];
    if (s)
      for (let b = 0; b < BLOCKS; b++) {
        if (owner[b]! >= 0 || m.area[b]! === 0) continue;
        let own = 0;
        let other = 0;
        let kin = false;
        for (const t of m.touch[b]!) {
          if (owner[t]! === c) {
            own++;
            if (plate[t] === plate[b]) kin = true;
          } else if (owner[t]! >= 0) other++;
        }
        if (own === 0) continue;
        let v = mild(b) * (kin ? 1 : s.roam);
        for (let k = 1; k < own; k++) v *= s.compact;
        // Keep a sea between continents, most of the time.
        for (let k = 0; k < other; k++) v *= 0.12;
        w[b] = v;
      }
    const b = rng.weighted(w);
    if (b < 0) {
      target[c] = grown[c]!;
      continue;
    }
    owner[b] = c;
    grown[c] = grown[c]! + m.area[b]!;
  }
  for (let b = 0; b < BLOCKS; b++) if (owner[b]! >= 0) crust[b] = 1;

  // Splinters and drowned platforms off the coasts: the raw material of archipelagos.
  const shoals = rng.between(7, 12);
  for (let k = 0; k < shoals; k++) {
    const b = rng.weighted(
      Array.from({ length: BLOCKS }, (_, i) => {
        if (crust[i]! > 0 || m.area[i]! === 0) return 0;
        const near = m.touch[i]!.filter((t) => crust[t]! === 1).length;
        const shoal = m.touch[i]!.some((t) => crust[t]! > 0 && crust[t]! < 1);
        return mild(i) * (near === 0 ? 0.25 : near <= 3 ? 1 : 0.25) * (shoal ? 0.6 : 1);
      }),
    );
    if (b >= 0) crust[b] = rng.range(0.5, 0.8);
  }
  return crust;
}

/** Plans drawn for one planet. Most are judged from the plan alone, the best few are tried out (see scout.ts). */
const DRAFTS = 40;

/** The most promising plans for a planet, best first. */
export function drawBlueprints(rng: Rng, landFraction: number, keep: number): Blueprint[] {
  const site = scatter(rng.fork('blocks'), BLOCKS, 8);
  const warp = new Noise3(rng.fork('warp'));
  const m = mosaicOf({ site, warp }, makeGrid(MOSAIC_FREQ, 2900));

  const o = rng.fork('old');
  const oldCount = o.between(9, 13);
  const oldPlate = growPlates(o, m, site, oldCount, 0.5);
  const oldSpin = spins(rng.fork('old motion'), oldCount, 0.4);
  const plumes: Blueprint['plumes'] = [];
  const pr = rng.fork('plumes');
  const at = scatter(pr, pr.between(5, 8), 5);
  for (let i = 0; i < at.length; i += 3) plumes.push({ x: at[i]!, y: at[i + 1]!, z: at[i + 2]!, strength: pr.range(0.5, 1) });

  const drafts: { score: number; plan: Blueprint }[] = [];
  for (let k = 0; k < DRAFTS; k++) {
    const r = rng.fork('draft', k);
    const plateCount = r.between(10, 16);
    const plate = growPlates(r, m, site, plateCount, 0.75);
    const spin = spins(r.fork('motion'), plateCount, 0.35);
    const crust = growCrust(r.fork('crust'), m, plate, plateCount, landFraction + 0.02);
    drafts.push({ score: promise(m, site, plate, spin, crust), plan: { site, warp, plate, plateCount, spin, crust, oldPlate, oldSpin, plumes } });
  }
  return drafts
    .sort((a, b) => b.score - a.score)
    .slice(0, keep)
    .map((d) => d.plan);
}

/**
 * How good a stage for history a plan would make: several continents, none of them everything, most land where people can
 * farm, a sea or two that land nearly closes, and plates that meet under and along the coasts.
 */
function promise(m: Mosaic, site: Float64Array, plate: Int32Array, spin: Float64Array, crust: Float64Array): number {
  const body = new Int32Array(BLOCKS).fill(-1);
  const sizes: number[] = [];
  let land = 0;
  let polar = 0;
  let mild = 0;
  for (let s = 0; s < BLOCKS; s++) {
    if (crust[s] !== 1) continue;
    const a = m.area[s]!;
    const l = Math.abs(m.lat[s]!);
    land += a;
    if (l > 60 * DEG) polar += a;
    if (l > 10 * DEG && l < 45 * DEG) mild += a;
    if (body[s]! >= 0) continue;
    const stack = [s];
    body[s] = sizes.length;
    let size = 0;
    while (stack.length > 0) {
      const b = stack.pop()!;
      size += m.area[b]!;
      for (const t of m.touch[b]!)
        if (crust[t] === 1 && body[t]! < 0) {
          body[t] = sizes.length;
          stack.push(t);
        }
    }
    sizes.push(size);
  }
  const continents = sizes.filter((s) => s > 0.07 * land).length;
  const largest = Math.max(...sizes) / land;

  let pockets = 0;
  let collisions = 0;
  let margins = 0;
  for (let b = 0; b < BLOCKS; b++) {
    const t = m.touch[b]!;
    if (crust[b]! < 0.5 && Math.abs(m.lat[b]!) < 58 * DEG && t.length > 0) {
      const around = t.filter((o) => crust[o] === 1).length / t.length;
      if (around >= 0.6) pockets++;
    }
    for (const o of t) {
      if (o < b || plate[o] === plate[b]) continue;
      const solid = (crust[b] === 1 ? 1 : 0) + (crust[o] === 1 ? 1 : 0);
      if (solid === 0) continue;
      const mx = site[b * 3]! + site[o * 3]!;
      const my = site[b * 3 + 1]! + site[o * 3 + 1]!;
      const mz = site[b * 3 + 2]! + site[o * 3 + 2]!;
      const nx = site[o * 3]! - site[b * 3]!;
      const ny = site[o * 3 + 1]! - site[b * 3 + 1]!;
      const nz = site[o * 3 + 2]! - site[b * 3 + 2]!;
      const p = plate[b]! * 3;
      const q = plate[o]! * 3;
      const wx = spin[p]! - spin[q]!;
      const wy = spin[p + 1]! - spin[q + 1]!;
      const wz = spin[p + 2]! - spin[q + 2]!;
      const l = Math.sqrt(mx * mx + my * my + mz * mz) * Math.sqrt(nx * nx + ny * ny + nz * nz);
      const c = ((wy * mz - wz * my) * nx + (wz * mx - wx * mz) * ny + (wx * my - wy * mx) * nz) / l;
      if (c < 0.18) continue;
      if (solid === 2) collisions++;
      else margins++;
    }
  }

  const count = [0, 0, 0.7, 1, 1, 0.8, 0.3][Math.min(6, continents)]!;
  return (
    3 * count -
    5 * Math.max(0, largest - 0.5) -
    4 * Math.max(0, polar / land - 0.06) +
    2 * Math.min(1, mild / land / 0.55) +
    1.6 * Math.min(1, pockets / 2) -
    0.25 * Math.max(0, pockets - 6) +
    1.4 * Math.min(1, collisions / 5) -
    0.1 * Math.max(0, collisions - 12) +
    1.4 * Math.min(1, margins / 14)
  );
}

/** What happens along a plate border, for each cell that touches one. */
interface Border {
  cells: number[];
  /** Approach of the two plates, -1..1; positive where they collide. */
  closing: Float64Array;
  /** Sliding past each other, 0..1. */
  shear: Float64Array;
  /** Crust on the near and the far side. */
  mine: Float64Array;
  theirs: Float64Array;
  other: Int32Array;
  /** For every cell: distance to the nearest border of its own plate, and the border cell there (-1 if none). */
  km: Float64Array;
  at: Int32Array;
}

function bordersOf(grid: GeoGrid, plate: ArrayLike<number>, plateCount: number, spin: Float64Array, crust: ArrayLike<number>): Border {
  const { x, y, z, adj, adjStart, count } = grid;
  const cells: number[] = [];
  const mine = new Float64Array(count);
  const theirs = new Float64Array(count);
  const other = new Int32Array(count).fill(-1);
  const rawClosing = new Float64Array(count);
  const rawShear = new Float64Array(count);

  const votes = new Int32Array(plateCount);
  for (let i = 0; i < count; i++) {
    const p = plate[i]!;
    let who = -1;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const q = plate[adj[k]!]!;
      if (q === p) continue;
      votes[q] = votes[q]! + 1;
      if (who < 0 || votes[q]! > votes[who]!) who = q;
    }
    if (who < 0) continue;
    votes.fill(0);
    cells.push(i);
    other[i] = who;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const j = adj[k]!;
      if (plate[j] !== who) continue;
      nx += x[j]! - x[i]!;
      ny += y[j]! - y[i]!;
      nz += z[j]! - z[i]!;
    }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const wx = spin[p * 3]! - spin[who * 3]!;
    const wy = spin[p * 3 + 1]! - spin[who * 3 + 1]!;
    const wz = spin[p * 3 + 2]! - spin[who * 3 + 2]!;
    const vx = wy * z[i]! - wz * y[i]!;
    const vy = wz * x[i]! - wx * z[i]!;
    const vz = wx * y[i]! - wy * x[i]!;
    const c = vx * nx + vy * ny + vz * nz;
    rawClosing[i] = c;
    rawShear[i] = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - c * c));
  }

  // The direction of a border is only known roughly from one cell; its neighbours along the same border help.
  const step = spacingKm(grid);
  const passes = Math.max(1, Math.round((230 / step) * (230 / step) * 0.6));
  const along = (field: Float64Array): Float64Array => {
    let a: Float64Array = field;
    let b: Float64Array = new Float64Array(count);
    for (let p = 0; p < passes; p++) {
      for (const i of cells) {
        let s = 2 * a[i]!;
        let w = 2;
        for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
          const j = adj[k]!;
          if (other[j]! < 0) continue;
          const same = plate[j] === plate[i] && other[j] === other[i];
          const mirror = plate[j] === other[i] && other[j] === plate[i];
          if (!same && !mirror) continue;
          s += a[j]!;
          w++;
        }
        b[i] = s / w;
      }
      const t = a;
      a = b;
      b = t;
    }
    return a;
  };
  const closing = along(rawClosing);
  const shear = along(rawShear);

  // What each side is made of, looking no further than its own plate.
  let own: Float64Array = Float64Array.from(crust);
  let next: Float64Array = new Float64Array(count);
  const deep = Math.max(1, Math.round((170 / step) * (170 / step) * 1.4));
  for (let p = 0; p < deep; p++) {
    for (let i = 0; i < count; i++) {
      let s = own[i]!;
      let w = 1;
      for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
        const j = adj[k]!;
        if (plate[j] !== plate[i]) continue;
        s += own[j]!;
        w++;
      }
      next[i] = s / w;
    }
    const t = own;
    own = next;
    next = t;
  }
  for (const i of cells) {
    let s = 0;
    let w = 0;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const j = adj[k]!;
      if (plate[j] !== other[i]) continue;
      s += own[j]!;
      w++;
    }
    mine[i] = own[i]!;
    theirs[i] = w > 0 ? s / w : own[i]!;
  }

  const s = spread(grid, cells, (a, b) => (plate[a] === plate[b] ? 1 : Infinity));
  const km = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const c = s.source[i]!;
    // The border runs between two cells, so even the nearest cell is half a step away from it.
    km[i] = c < 0 ? 1e6 : distanceKm(grid, i, c) + 0.5 * step;
  }
  return { cells, closing, shear, mine, theirs, other, km, at: s.source };
}

const bell = (d: number, at: number, width: number): number => dexp(-((d - at) * (d - at)) / (width * width));

/** Height of the crust itself in metres. `level` runs from deep sea floor (0) to continental interior (1). */
function hypsography(level: number): number {
  if (level <= 0.2) return -4400 + 400 * (level / 0.2);
  if (level <= 0.5) return lerp(-4000, -420, smoothstep(level, 0.2, 0.5));
  if (level <= 0.68) return lerp(-420, 60, (level - 0.5) / 0.18);
  return lerp(60, 430, (level - 0.68) / 0.32);
}

export function buildRelief(
  grid: GeoGrid,
  bp: Blueprint,
  rng: Rng,
  landFraction: number,
  /** Averages a field over a wide radius in km. */
  broad: (field: Float64Array, km: number) => Float64Array,
): Tectonics {
  const { x, y, z, count } = grid;
  const step = spacingKm(grid);
  const plate = new Uint8Array(count);
  const oldPlate = new Uint8Array(count);
  const raw = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const b = blockOf(bp, x[i]!, y[i]!, z[i]!);
    plate[i] = bp.plate[b]!;
    oldPlate[i] = bp.oldPlate[b]!;
    raw[i] = bp.crust[b]!;
  }
  const level = blur(grid, raw, 130);
  const inner = broad(raw, 420);
  const border = bordersOf(grid, plate, bp.plateCount, bp.spin, raw);
  let oldCount = 0;
  for (let b = 0; b < BLOCKS; b++) oldCount = Math.max(oldCount, bp.oldPlate[b]! + 1);
  const scar = bordersOf(grid, oldPlate, oldCount, bp.oldSpin, raw);

  const nLow = new Noise3(rng.fork('swell'));
  const nFine = new Noise3(rng.fork('grain'));
  const nRidge = new Noise3(rng.fork('ridges'));
  const nAxis = new Noise3(rng.fork('strike'));

  const relief = new Float64Array(count);
  const uplift = new Float64Array(count);
  const seismic = new Float32Array(count);
  const volcanic = new Float32Array(count);
  const arc = new Float32Array(count);
  const collision = new Float32Array(count);
  const rift = new Float32Array(count);
  const old = new Float32Array(count);
  const crust = new Float32Array(count);

  /** Which of two plates rides over the other where neither or both are continental. */
  const over = new Uint8Array(bp.plateCount * bp.plateCount);
  for (let a = 0; a < bp.plateCount; a++)
    for (let b = a + 1; b < bp.plateCount; b++) {
      const first = rng.fork('over', a, b).chance(0.5);
      over[first ? a * bp.plateCount + b : b * bp.plateCount + a] = 1;
    }

  // Ranges narrower than two cells would vanish on a coarse grid.
  const wide = (km: number): number => Math.max(km, 0.9 * step);

  for (let i = 0; i < count; i++) {
    const px = x[i]!;
    const py = y[i]!;
    const pz = z[i]!;

    // ---- the crust and its slow warping --------------------------------------------------------------------------------
    const tilt = nLow.fbm(px * 0.95, py * 0.95, pz * 0.95 + 31, 2);
    const swell = nLow.fbm(px * 2.1, py * 2.1, pz * 2.1, 3);
    const grain = nFine.fbm(px * 5, py * 5, pz * 5, 5, 2.05, 0.62);
    // Some coasts are smooth for a thousand kilometres, others are all bays and skerries.
    const broken = smoothstep(nLow.fbm(px * 1.6 + 50, py * 1.6, pz * 1.6, 2), -0.3, 0.45);
    const lv = clamp01(level[i]! + (0.1 + 0.42 * broken) * grain + 0.06 * swell);
    crust[i] = lv;
    const land = smoothstep(lv, 0.45, 0.7);
    let h = hypsography(lv);
    if (land > 0) {
      const rough = nFine.fbm(px * 13 + 5, py * 13, pz * 13, 3, 2.1, 0.6);
      h += land * (240 * tilt + 230 * swell + 120 * grain + 180 * rough);
      // Many old continents have a raised rim and a sagging middle, which is why their great rivers turn inland first.
      h -= 200 * land * smoothstep(inner[i]!, 0.75, 1) * smoothstep(nLow.fbm(px * 1.3, py * 1.3 + 80, pz * 1.3, 2), 0, 0.45);
    }
    h += (1 - land) * 350 * grain;

    // ---- living plate borders ------------------------------------------------------------------------------------------------
    let up = 0;
    let quake = 0;
    let magma = 0;
    const at = border.at[i]!;
    if (at >= 0 && border.km[i]! < 1300) {
      const d = Math.max(0, border.km[i]! + 70 * nAxis.fbm(px * 4 + 9, py * 4, pz * 4, 3));
      const c = border.closing[at]!;
      const mine = border.mine[at]!;
      const theirs = border.theirs[at]!;
      const rider = over[plate[i]! * bp.plateCount + border.other[at]!]! === 1;
      // Strength varies along the strike of a range, which leaves the gaps that become passes.
      const strike = 0.76 + 0.62 * nAxis.fbm(px * 3.1, py * 3.1, pz * 3.1 + 17, 3);
      if (c > 0.04) {
        const push = (0.15 + 0.85 * smoothstep(c, 0.04, 0.5)) * clamp(strike, 0.15, 1.1);
        const both = mine * theirs;
        const alone = mine * (1 - theirs);
        const under = (1 - mine) * theirs;
        const sea = (1 - mine) * (1 - theirs);
        // Continent against continent: a high front, and on the riding side a plateau of varying width behind it.
        const breadth = 210 + 260 * clamp(0.5 + strike - 0.76, 0, 1);
        const wall = rider
          ? 4500 * bell(d, wide(70), wide(130)) + 3300 * (d < breadth ? smoothstep(d, 0, 130) : bell(d, breadth, wide(150)))
          : 3700 * bell(d, wide(60), wide(170)) - 420 * bell(d, wide(430), wide(150));
        // Ocean floor going down under a continent: coastal range with volcanoes, lowland behind.
        const andes = 4100 * bell(d, wide(150), wide(120)) + 900 * bell(d, wide(330), wide(170)) - 260 * bell(d, wide(720), wide(200));
        // Ocean under ocean: a string of islands.
        const islands = rider && sea > 0.02 ? (3500 + 4900 * nRidge.ridged(px * 8, py * 8, pz * 8, 2)) * bell(d, wide(140), wide(85)) : 0;
        const trench = 3300 * bell(d, 0, wide(75));
        const u = push * (both * wall + alone * andes) + Math.sqrt(push) * sea * islands;
        up += Math.max(0, u);
        h += Math.min(0, u) - push * (under + (rider ? 0 : sea)) * trench;
        const a = push * bell(d, wide(170), wide(110)) * (alone + (rider ? sea : 0));
        arc[i] = clamp01(1.3 * a);
        collision[i] = clamp01(1.3 * push * both * bell(d, wide(120), wide(260)));
        magma = a;
        quake = (0.45 + 0.55 * push) * bell(d, 60, wide(230));
      } else if (c < -0.04) {
        const pull = smoothstep(-c, 0.04, 0.6);
        const inland = mine * theirs;
        // A continent coming apart: a trough between raised shoulders, which the sea enters if it goes far enough.
        h -= inland * pull * (350 + 900 * smoothstep(pull, 0.5, 1)) * bell(d, 0, wide(65));
        h += (1 - mine) * (0.4 + 0.6 * pull) * 1700 * dexp(-d / 420);
        up += inland * pull * (1100 * bell(d, wide(190), wide(95)) * clamp(strike, 0.2, 1) - 900 * bell(d, 0, wide(65)));
        rift[i] = clamp01(inland * pull * bell(d, 0, wide(170)));
        magma = 0.55 * rift[i]!;
        quake = (0.2 + 0.35 * pull) * bell(d, 0, wide(150));
      }
      const slide = smoothstep(border.shear[at]!, 0.15, 0.8) * (1 - smoothstep(Math.abs(c), 0.25, 0.8));
      up += slide * mine * 800 * bell(d, wide(70), wide(90)) * clamp(strike, 0, 1);
      quake = Math.max(quake, 0.75 * slide * bell(d, 0, wide(130)));
    }

    // ---- scars of an earlier age -----------------------------------------------------------------------------------------------
    const was = scar.at[i]!;
    if (was >= 0 && lv > 0.4 && scar.km[i]! < 700) {
      const both = scar.mine[was]! * scar.theirs[was]!;
      const c = scar.closing[was]!;
      const d = Math.max(0, scar.km[i]! + 60 * nAxis.fbm(px * 4, py * 4 + 31, pz * 4, 3));
      if (c > 0.05) {
        const strike = clamp(0.6 + 0.8 * nAxis.fbm(px * 3.3 + 71, py * 3.3, pz * 3.3, 3), 0, 1.1);
        const m = both * smoothstep(c, 0.05, 0.6) * strike * bell(d, 0, wide(140));
        up += 2100 * m;
        old[i] = clamp01(1.4 * m);
      } else if (c < -0.05) {
        // Rifts that never opened stay low and collect sediment, rivers and gulfs.
        h -= both * smoothstep(-c, 0.05, 0.6) * 380 * bell(d, 0, wide(190));
      }
    }

    // Ranges are bundles of ridges, not single swells.
    uplift[i] = up > 0 ? up * (0.7 + 1.25 * nRidge.ridged(px * 9, py * 9, pz * 9, 3)) : up;
    relief[i] = h;
    seismic[i] = clamp01(quake);
    volcanic[i] = clamp01(magma);
  }

  const hotspots = raisePlumes(grid, bp, rng, plate, relief, volcanic);
  raiseIslands(grid, new Noise3(rng.fork('isles')), nLow, relief, uplift, crust, landFraction);
  return { plate, crust, relief, uplift, seismic, volcanic, arc, collision, rift, old, hotspots };
}

/** Drowned hills: where the sea is shallow over continental crust, the higher ground stands out of it as islands. */
function raiseIslands(
  grid: GeoGrid,
  hills: Noise3,
  low: Noise3,
  relief: Float64Array,
  uplift: Float64Array,
  crust: Float32Array,
  landFraction: number,
): void {
  const { x, y, z, count } = grid;
  const h = new Float64Array(count);
  for (let i = 0; i < count; i++) h[i] = relief[i]! + 0.75 * uplift[i]!;
  const sea = seaLevel(grid, h, landFraction);
  for (let i = 0; i < count; i++) {
    const depth = sea - h[i]!;
    if (depth < 10 || depth > 900 || crust[i]! < 0.4) continue;
    const broken = smoothstep(low.fbm(x[i]! * 1.6 + 50, y[i]! * 1.6, z[i]! * 1.6, 2), -0.3, 0.45);
    const peak = hills.fbm(x[i]! * 12, y[i]! * 12, z[i]! * 12, 3, 2.2, 0.6);
    const rise = (peak - 0.36 + 0.2 * broken) * 1300 - 0.25 * Math.max(0, depth - 350);
    if (rise > 0) relief[i] = relief[i]! + Math.min(depth, 500) * Math.min(1, rise / 60) + Math.min(420, rise);
  }
}

/** Volcanoes that a plate has carried over a plume: the youngest stands on it, older ones trail off and sink. */
function raisePlumes(
  grid: GeoGrid,
  bp: Blueprint,
  rng: Rng,
  plate: Uint8Array,
  relief: Float64Array,
  volcanic: Float32Array,
): Tectonics['hotspots'] {
  const step = spacingKm(grid);
  const found: Tectonics['hotspots'] = [];
  bp.plumes.forEach((plume, n) => {
    const r = rng.fork('trail', n);
    let px = plume.x;
    let py = plume.y;
    let pz = plume.z;
    const first = cellAt(grid, px, py, pz);
    const p = plate[first]!;
    const links = r.between(4, 9);
    for (let k = 0; k < links; k++) {
      const age = k / links;
      const c = cellAt(grid, px, py, pz);
      if (plate[c] !== p) break;
      const high = plume.strength * (1 - 0.75 * age) * r.range(0.7, 1.15);
      const width = r.range(70, 120);
      // Under water a volcano builds up from the floor until it breaks the surface; on land it is one mountain more.
      const peak = relief[c]! < -900 ? lerp(-900, 1900, high) - relief[c]! : 1500 * high;
      for (const i of within(grid, c, 330)) {
        const d = distanceKm(grid, i, c);
        relief[i] = relief[i]! + peak * bell(d, 0, Math.max(width, 0.75 * step));
        volcanic[i] = Math.max(volcanic[i]!, clamp01(high * bell(d, 0, 130) * (1 - age)));
      }
      if (age < 0.5) found.push({ cell: c, strength: high * (1 - age) });
      // The trail points where the plate is going.
      const wx = bp.spin[p * 3]!;
      const wy = bp.spin[p * 3 + 1]!;
      const wz = bp.spin[p * 3 + 2]!;
      const vx = wy * pz - wz * py;
      const vy = wz * px - wx * pz;
      const vz = wx * py - wy * px;
      const l = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (l < 0.05) break;
      const hop = r.range(170, 290) / grid.radiusKm / l;
      px += vx * hop;
      py += vy * hop;
      pz += vz * hop;
      const q = Math.sqrt(px * px + py * py + pz * pz);
      px /= q;
      py /= q;
      pz /= q;
    }
  });
  return found.sort((a, b) => b.strength - a.strength || a.cell - b.cell);
}
