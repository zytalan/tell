/**
 * Landmarks: the things people would give a name to, and what a first visitor would say about them.
 *
 * Every trait is read off the simulated ground, water or weather. Nothing here is decoration.
 */
import { DEG, clamp01, type Rng } from '../kernel/index.ts';
import type { Climate } from './climate.ts';
import { B, type Country } from './country.ts';
import { distanceKm, spacingKm, spread, within } from './grid.ts';
import type { RiverSystem } from './rivers.ts';
import type { Tectonics } from './tectonics.ts';
import type { CellId, GeoGrid, Landmark, LandmarkKind } from './types.ts';
import type { Drainage } from './water.ts';

export interface FeatureInput {
  grid: GeoGrid;
  height: ArrayLike<number>;
  land: Uint8Array;
  rugged: Float32Array;
  climate: Climate;
  country: Country;
  water: Drainage;
  system: RiverSystem;
  tect: Tectonics;
  rng: Rng;
}

/** Groups of touching cells for which `member` holds, largest first. */
export function patches(grid: GeoGrid, member: (i: CellId) => boolean): CellId[][] {
  const { adj, adjStart, count } = grid;
  const seen = new Uint8Array(count);
  const out: CellId[][] = [];
  for (let s = 0; s < count; s++) {
    if (seen[s] || !member(s)) continue;
    const cells = [s];
    seen[s] = 1;
    for (let head = 0; head < cells.length; head++) {
      const c = cells[head]!;
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
        const n = adj[k]!;
        if (seen[n] || !member(n)) continue;
        seen[n] = 1;
        cells.push(n);
      }
    }
    out.push(cells);
  }
  return out.sort((a, b) => b.length - a.length || a[0]! - b[0]!);
}

interface Basin {
  cells: CellId[];
  top: CellId;
}
interface Narrow {
  at: CellId;
  a: number;
  b: number;
  value: number;
}

/**
 * Splits a region along the low places of `value`, the way a chain of hills falls apart into hills at its saddles. Two parts
 * stay together when `merge` says that the saddle between them is not much of a divide.
 */
function split(
  grid: GeoGrid,
  cells: CellId[],
  value: ArrayLike<number>,
  merge: (saddle: number, topA: number, topB: number, sizeA: number, sizeB: number) => boolean,
): { basins: Basin[]; narrows: Narrow[] } {
  const { adj, adjStart, count } = grid;
  const part = new Int32Array(count).fill(-1);
  const parent: number[] = [];
  const tops: CellId[] = [];
  const sizes: number[] = [];
  const find = (p: number): number => {
    while (parent[p] !== p) p = parent[p]!;
    return p;
  };
  const meet = new Map<number, { at: CellId; value: number; a: number; b: number }>();
  const order = cells.slice().sort((a, b) => value[b]! - value[a]! || a - b);
  for (const c of order) {
    const around: number[] = [];
    for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
      const p = part[adj[k]!]!;
      if (p < 0) continue;
      const r = find(p);
      if (!around.includes(r)) around.push(r);
    }
    if (around.length === 0) {
      part[c] = parent.length;
      parent.push(parent.length);
      tops.push(c);
      sizes.push(1);
      continue;
    }
    around.sort((a, b) => value[tops[b]!]! - value[tops[a]!]! || a - b);
    const main = around[0]!;
    part[c] = main;
    sizes[main] = sizes[main]! + 1;
    for (let k = 1; k < around.length; k++) {
      const m = find(main);
      const o = around[k]!;
      if (merge(value[c]!, value[tops[m]!]!, value[tops[o]!]!, sizes[m]!, sizes[o]!)) {
        parent[o] = m;
        sizes[m] = sizes[m]! + sizes[o]!;
      } else {
        const key = Math.min(m, o) * 65536 + Math.max(m, o);
        if (!meet.has(key)) meet.set(key, { at: c, value: value[c]!, a: m, b: o });
      }
    }
  }
  const index = new Map<number, number>();
  const basins: Basin[] = [];
  for (const c of cells) {
    const r = find(part[c]!);
    let b = index.get(r);
    if (b === undefined) {
      b = basins.length;
      index.set(r, b);
      basins.push({ cells: [], top: tops[r]! });
    }
    basins[b]!.cells.push(c);
  }
  const narrows: Narrow[] = [];
  for (const m of meet.values()) {
    const a = index.get(find(m.a))!;
    const b = index.get(find(m.b))!;
    if (a !== b && !narrows.some((n) => (n.a === a && n.b === b) || (n.a === b && n.b === a))) narrows.push({ at: m.at, a, b, value: m.value });
  }
  return { basins, narrows };
}

export function findLandmarks(input: FeatureInput): Landmark[] {
  const { grid, height, land, rugged, climate, country, water, system, tect, rng } = input;
  const { count, areaKm2, adj, adjStart, lat } = grid;
  const { biome } = country;
  const { temp, tempSwing, rain } = climate;
  const step = spacingKm(grid);
  /** Cells in a patch of so many square kilometres, at least one. */
  const cellsIn = (km2: number): number => Math.max(1, Math.round(km2 / (step * step * 0.866)));
  const out: Landmark[] = [];

  const add = (kind: LandmarkKind, cells: CellId[], centre: CellId, prominence: number, traits: string[], river?: number): Landmark => {
    const l: Landmark = { id: out.length, kind, cells, centre, prominence: clamp01(prominence), traits: [...new Set(traits)] };
    if (river !== undefined) l.river = river;
    out.push(l);
    return l;
  };
  const mean = (cells: CellId[], f: ArrayLike<number>): number => {
    let s = 0;
    for (const c of cells) s += f[c]!;
    return s / cells.length;
  };
  const areaOf = (cells: CellId[]): number => {
    let s = 0;
    for (const c of cells) s += areaKm2[c]!;
    return s;
  };
  const share = (cells: CellId[], is: (c: CellId) => boolean): number => cells.filter(is).length / cells.length;
  const longest = (cells: CellId[], from: CellId): number => cells.reduce((m, c) => Math.max(m, distanceKm(grid, from, c)), 0);
  /** Distance from the edge of the marked cells, km. */
  const depthOf = (marked: Uint8Array): Float64Array => {
    const rim: CellId[] = [];
    for (let i = 0; i < count; i++) {
      if (!marked[i]) continue;
      for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++)
        if (!marked[adj[k]!]) {
          rim.push(i);
          break;
        }
    }
    const s = spread(grid, rim, (_a, b) => (marked[b] ? step : Infinity));
    return s.cost;
  };
  /** The cell deepest inside the patch, or nearest to its middle where several are equally deep. */
  const heart = (cells: CellId[], depth: ArrayLike<number>): CellId => {
    let mx = 0;
    let my = 0;
    let mz = 0;
    for (const c of cells) {
      mx += grid.x[c]!;
      my += grid.y[c]!;
      mz += grid.z[c]!;
    }
    let best = cells[0]!;
    let bs = -Infinity;
    const l = Math.sqrt(mx * mx + my * my + mz * mz) || 1;
    for (const c of cells) {
      const toMiddle = 1 - (grid.x[c]! * mx + grid.y[c]! * my + grid.z[c]! * mz) / l;
      const s = Math.min(2000, depth[c]!) / 1000 - toMiddle;
      if (s > bs) {
        bs = s;
        best = c;
      }
    }
    return best;
  };
  const beasts = (cells: CellId[]): string[] => {
    const t = mean(cells, temp);
    const forest = share(cells, (c) => biome[c] === B.taiga || biome[c] === B['temperate-forest'] || biome[c] === B['temperate-rainforest']);
    if (forest > 0.4 && t < 7) return ['bear', 'wolf'];
    if (forest > 0.4) return ['wolf'];
    return [];
  };

  // ---- rivers ----------------------------------------------------------------------------------------------------------
  const biggest = Math.max(1, ...system.rivers.map((r) => r.discharge));
  for (const r of system.rivers) {
    const c = r.cells;
    const source = c[0]!;
    const mouth = c[c.length - 1]!;
    const drop = height[source]! - height[mouth]!;
    const slope = drop / Math.max(step, r.lengthKm);
    const traits: string[] = [];
    if (r.discharge > 9000 || r.discharge > 0.45 * biggest) traits.push('big');
    if (r.lengthKm > 1800) traits.push('long');
    // Colour of the water: what the rock and the plants upstream put into it.
    const swampy = share(c, (i) => biome[i] === B.rainforest || biome[i] === B.wetland || biome[i] === B.taiga);
    const icy = height[source]! > 2400 && temp[source]! < 1;
    const dry = share(c, (i) => biome[i] === B.desert || biome[i] === B.savanna || biome[i] === B['cold-desert']);
    const ash = mean(c, tect.volcanic);
    if (icy) traits.push('white', 'cold');
    else if (swampy > 0.55 && slope < 0.5) traits.push('black');
    else if (dry > 0.5) traits.push('red', 'mud');
    else if (ash > 0.35) traits.push('black');
    else if (slope > 1.2) traits.push('blue');
    else if (water.lakeAt[nextUp(source)]! >= 0) traits.push('green');
    if (slope > 2) traits.push('swift');
    else if (slope < 0.25 && r.lengthKm > 300) traits.push('slow');
    if (slope > 3) traits.push('stone');
    if (mean(c, temp) < 2) traits.push('cold');
    if (share(c.slice(-8), (i) => biome[i] === B.wetland) > 0.2) traits.push('reed');
    if (r.discharge > 2500 && r.endsIn === 'sea') traits.push('broad', 'mouth');
    if (r.discharge > 800 && mean(c, temp) < 14) traits.push('fish');
    if (r.endsIn === 'sink') traits.push('salt', 'sand');
    if (r.discharge < 260 && !traits.includes('small')) traits.push('small');
    if (dry > 0.7 && r.discharge > 600) traits.push('sweet');
    add('river', c, c[Math.floor(c.length * 0.6)]!, 0.15 + 0.85 * Math.sqrt(r.discharge / biggest), traits, r.id);
  }
  function nextUp(source: CellId): CellId {
    for (let k = adjStart[source]!; k < adjStart[source + 1]!; k++) if (water.lakeAt[adj[k]!]! >= 0) return adj[k]!;
    return source;
  }

  // ---- lakes -----------------------------------------------------------------------------------------------------------
  const lakeSize = Math.max(1, ...water.lakes.map((l) => l.cells.length));
  for (const l of water.lakes) {
    const traits: string[] = [];
    const big = areaOf(l.cells) > 40000;
    if (l.salt) traits.push('salt', 'white');
    else traits.push('sweet');
    if (big) traits.push('big');
    else if (l.cells.length <= 2) traits.push('small');
    if (mean(l.cells, tect.rift) > 0.25) traits.push('deep', 'long');
    const t = mean(l.cells, temp);
    if (t < 2) traits.push('cold');
    if (!l.salt) traits.push(t > 12 ? 'reed' : 'blue', 'fish');
    add('lake', l.cells, l.cells[Math.floor(l.cells.length / 2)]!, 0.2 + 0.8 * Math.sqrt(l.cells.length / lakeSize), traits);
  }

  // ---- volcanoes ---------------------------------------------------------------------------------------------------------
  const vents: { cell: CellId; score: number }[] = [];
  const vr = rng.fork('vents');
  for (let i = 0; i < count; i++) {
    const v = tect.volcanic[i]!;
    const toss = vr.float();
    if (!land[i] || water.lakeAt[i]! >= 0 || v < 0.3) continue;
    vents.push({ cell: i, score: v * (0.45 + 0.55 * toss) + Math.min(0.2, height[i]! / 20000) });
  }
  vents.sort((a, b) => b.score - a.score || a.cell - b.cell);
  const volcanoes: CellId[] = [];
  const smoking = new Set<CellId>();
  for (const v of vents) {
    if (volcanoes.length >= 34 || v.score < 0.32) break;
    if (volcanoes.some((o) => distanceKm(grid, o, v.cell) < 240)) continue;
    volcanoes.push(v.cell);
    const active = v.score > 0.45;
    if (active) smoking.add(v.cell);
    const high = height[v.cell]!;
    const traits = active ? ['smoke', 'fire'] : ['old', 'horn'];
    if (high > 3000 && temp[v.cell]! < 4) traits.push('snow', 'white');
    else traits.push('black');
    if (high > 2500) traits.push('high');
    add('volcano', [v.cell], v.cell, v.score, traits);
  }

  // ---- ranges ------------------------------------------------------------------------------------------------------------
  const upland = new Uint8Array(count);
  for (let i = 0; i < count; i++)
    if (land[i] && water.lakeAt[i]! < 0 && (rugged[i]! > 300 || (rugged[i]! > 190 && height[i]! > 900))) upland[i] = 1;
  const maxRange = cellsIn(260000);
  const minRange = cellsIn(24000);
  const ranges: { basin: Basin; high: number }[] = [];
  for (const patch of patches(grid, (i) => upland[i] === 1)) {
    if (patch.length < minRange) break;
    const { basins } = split(grid, patch, height, (saddle, a, b, na, nb) =>
      Math.min(na, nb) < minRange || (na + nb < maxRange && saddle > 0.62 * Math.min(a, b)));
    for (const b of basins) if (b.cells.length >= minRange) ranges.push({ basin: b, high: height[b.top]! });
  }
  ranges.sort((a, b) => b.basin.cells.length * b.high - a.basin.cells.length * a.high || a.basin.top - b.basin.top);
  const greatest = ranges.length > 0 ? Math.sqrt(ranges[0]!.basin.cells.length * ranges[0]!.high) : 1;
  for (const { basin, high } of ranges.slice(0, 60)) {
    const c = basin.cells;
    const traits: string[] = [];
    if (high > 3200) traits.push('high');
    if (temp[basin.top]! < -1) traits.push('snow', 'white');
    if (c.some((i) => smoking.has(i))) traits.push('smoke');
    const wooded = share(c, (i) => isForest(biome[i]!));
    const bare = share(c, (i) => biome[i] === B.desert || biome[i] === B['cold-desert']);
    if (mean(c, tect.old) > 0.25 && high < 2400) traits.push('old', 'back');
    else if (mean(c, rugged) > 620) traits.push('tooth', 'stone');
    if (wooded > 0.6) traits.push(high < 2200 ? 'green' : 'dark', 'forest');
    if (bare > 0.5) traits.push('red', 'stone');
    if (longest(c, basin.top) > 700) traits.push('long');
    if (traits.length === 0) traits.push(mean(c, tect.volcanic) > 0.3 ? 'black' : 'stone');
    traits.push(...beasts(c));
    if (high > 2600) traits.push('eagle');
    add('range', c, basin.top, Math.sqrt(c.length * high) / greatest, traits);
  }

  // ---- peaks -------------------------------------------------------------------------------------------------------------
  const peaks: { cell: CellId; rise: number }[] = [];
  for (let i = 0; i < count; i++) {
    if (!land[i] || height[i]! < 1100 || volcanoes.includes(i)) continue;
    let top = true;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) if (height[adj[k]!]! > height[i]!) top = false;
    if (!top) continue;
    const near = within(grid, i, Math.max(260, 1.5 * step));
    if (near.some((n) => height[n]! > height[i]!)) continue;
    peaks.push({ cell: i, rise: height[i]! - mean(near, height.length ? Float64Array.from(height, (h) => Math.max(0, h)) : height) });
  }
  peaks.sort((a, b) => b.rise - a.rise || a.cell - b.cell);
  for (const p of peaks.slice(0, 40)) {
    const i = p.cell;
    const traits: string[] = [];
    if (height[i]! > 3500) traits.push('high');
    if (temp[i]! < 0) traits.push('snow', 'white');
    let rivals = 0;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) if (height[adj[k]!]! > 0.93 * height[i]!) rivals++;
    if (rivals === 1) traits.push('two', 'saddle');
    else if (rivals === 2) traits.push('three', 'tooth');
    else if (rivals === 0) traits.push('horn');
    else traits.push('back');
    if (tect.volcanic[i]! > 0.3) traits.push('black');
    if (biome[i] === B.desert) traits.push('red');
    traits.push('eagle');
    add('peak', [i], i, p.rise / Math.max(1, peaks[0]!.rise), traits);
  }

  // ---- wide country: deserts, forests, plains, plateaus, marshes -------------------------------------------------------------
  const wide = (
    kind: LandmarkKind,
    member: (i: CellId) => boolean,
    minKm2: number,
    maxKm2: number,
    limit: number,
    describe: (cells: CellId[], km2: number) => string[],
  ): void => {
    const mark = new Uint8Array(count);
    for (let i = 0; i < count; i++) if (land[i] && member(i)) mark[i] = 1;
    const depth = depthOf(mark);
    const parts: Basin[] = [];
    for (const patch of patches(grid, (i) => mark[i] === 1)) {
      if (patch.length < cellsIn(minKm2)) break;
      const { basins } = split(grid, patch, depth, (saddle, a, b, na, nb) =>
        Math.min(na, nb) < cellsIn(minKm2) || (na + nb < cellsIn(maxKm2) && saddle >= 0.6 * Math.min(a, b)));
      for (const b of basins) if (b.cells.length >= cellsIn(minKm2)) parts.push(b);
    }
    parts.sort((a, b) => b.cells.length - a.cells.length || a.top - b.top);
    const largest = parts[0]?.cells.length ?? 1;
    for (const p of parts.slice(0, limit)) {
      const km2 = areaOf(p.cells);
      add(kind, p.cells, heart(p.cells, depth), 0.1 + 0.9 * Math.sqrt(p.cells.length / largest), describe(p.cells, km2));
    }
  };

  wide('desert', (i) => biome[i] === B.desert || biome[i] === B['cold-desert'], 45000, 1600000, 24, (c, km2) => {
    const traits: string[] = [];
    const rough = mean(c, rugged);
    if (km2 > 700000) traits.push('big');
    traits.push(rough > 170 ? 'stone' : 'sand');
    if (c.some((i) => water.sinks.includes(i) || (water.lakeAt[i] ?? -1) >= 0)) traits.push('salt', 'white');
    else if (mean(c, temp) > 21) traits.push('red');
    else traits.push('bright');
    if (mean(c, temp) < 10) traits.push('cold');
    return traits;
  });
  wide('forest', (i) => isForest(biome[i]!), 70000, 1500000, 36, (c, km2) => {
    const traits: string[] = [];
    const t = mean(c, temp);
    const p = mean(c, rain);
    traits.push(p > 1500 || t < 4 ? 'dark' : 'green');
    if (km2 > 600000) traits.push('big');
    if (p > 1900) traits.push('deep');
    traits.push('tree', ...beasts(c));
    return traits;
  });
  wide('plain', (i) => rugged[i]! < 42 && height[i]! < 520 && !isForest(biome[i]!) && biome[i] !== B.desert && biome[i] !== B['cold-desert'] && biome[i] !== B.ice && biome[i] !== B.wetland && biome[i] !== B.lake, 45000, 900000, 28, (c, km2) => {
    const traits: string[] = ['broad', 'low'];
    const f = mean(c, country.fertility);
    if (f > 0.5) traits.push('black');
    traits.push(mean(c, rain) > 550 ? 'green' : 'bright');
    if (km2 > 400000) traits.push('big');
    if (mean(c, temp) < 6) traits.push('cold', 'wolf');
    return traits;
  });
  wide('plateau', (i) => rugged[i]! < 260 && height[i]! > 1300 && biome[i] !== B.ice, 40000, 1200000, 14, (c, km2) => {
    const traits: string[] = ['high', 'broad'];
    if (mean(c, temp) < 4) traits.push('cold');
    if (km2 > 400000) traits.push('big');
    traits.push(share(c, (i) => biome[i] === B.desert || biome[i] === B['cold-desert']) > 0.5 ? 'stone' : 'back');
    return traits;
  });
  wide('marsh', (i) => biome[i] === B.wetland, 7000, 200000, 24, (c, km2) => {
    const t = mean(c, temp);
    const traits: string[] = [t > 10 ? 'reed' : 'black', 'mud'];
    if (km2 > 60000) traits.push('big');
    if (t > 10) traits.push('green');
    traits.push('fish', 'slow');
    return traits;
  });

  // ---- seas, gulfs, straits ------------------------------------------------------------------------------------------------
  const sea = new Uint8Array(count);
  for (let i = 0; i < count; i++) sea[i] = land[i] ? 0 : 1;
  const offing = depthOf(sea);
  const landShare = (cells: CellId[]): number => {
    // How much of the shore-side horizon is land, seen from the middle of the water.
    let rim = 0;
    let shore = 0;
    const inside = new Set(cells);
    for (const c of cells)
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
        const n = adj[k]!;
        if (inside.has(n)) continue;
        rim++;
        if (land[n]) shore++;
      }
    return rim > 0 ? shore / rim : 0;
  };
  for (const body of patches(grid, (i) => sea[i] === 1)) {
    if (body.length < cellsIn(9000)) break;
    const { basins, narrows } = split(grid, body, offing, (saddle, a, b, na, nb) =>
      Math.min(na, nb) < cellsIn(22000) || saddle > 0.56 * Math.min(a, b) + 0.2 * step);
    const enclosed = basins.map((b) => landShare(b.cells));
    const large = Math.max(...basins.map((b) => b.cells.length));
    basins.forEach((b, n) => {
      const km2 = areaOf(b.cells);
      if (km2 < 16000) return;
      const gulf = km2 < 1100000 && enclosed[n]! > 0.55 && basins.length > 1;
      const traits: string[] = [];
      const t = mean(b.cells, temp);
      const deep = -mean(b.cells, height);
      if (km2 > 9000000) traits.push('big');
      if (t < 0) traits.push('cold', 'white');
      else if (t > 23 && enclosed[n]! > 0.6) traits.push('warm', 'red');
      if (deep > 3200) traits.push('deep', 'dark');
      else if (deep < 180) traits.push('green', 'fish');
      else traits.push('blue');
      if (enclosed[n]! > 0.75 && mean(b.cells, rain) < 500) traits.push('salt');
      if (gulf) traits.push('mouth');
      add(gulf ? 'gulf' : 'sea', b.cells, b.top, 0.1 + 0.9 * Math.sqrt(b.cells.length / large), traits);
    });
    for (const n of narrows) {
      if (n.value > Math.max(130, 1.1 * step)) continue;
      const a = basins[n.a]!;
      const b = basins[n.b]!;
      if (Math.min(a.cells.length, b.cells.length) < cellsIn(30000)) continue;
      const cells = [n.at];
      for (let k = adjStart[n.at]!; k < adjStart[n.at + 1]!; k++) if (sea[adj[k]!] && offing[adj[k]!]! <= n.value + 0.6 * step) cells.push(adj[k]!);
      const traits = ['swift', 'mouth'];
      if (n.value < 0.5 * step) traits.push('small');
      if (temp[n.at]! < 1) traits.push('cold');
      add('strait', cells, n.at, 0.25 + 0.75 * Math.min(1, Math.sqrt(Math.min(a.cells.length, b.cells.length) / cellsIn(900000))), traits);
    }
  }

  // ---- islands -------------------------------------------------------------------------------------------------------------
  const landDepth = depthOf(land);
  const masses = patches(grid, (i) => land[i] === 1);
  const islands = masses.filter((m) => areaOf(m) < 900000).slice(0, 70);
  for (const m of islands) {
    const km2 = areaOf(m);
    const traits: string[] = [];
    if (m.some((i) => smoking.has(i))) traits.push('smoke', 'fire');
    if (km2 > 150000) traits.push('big');
    else if (km2 < 12000) traits.push('small');
    const c = heart(m, landDepth);
    if (longest(m, c) > 2.4 * Math.sqrt(km2 / 3.14) && km2 > 20000) traits.push('long');
    const high = m.reduce((a, i) => Math.max(a, height[i]!), 0);
    traits.push(high > 900 ? 'high' : 'low');
    const b = biome[c]!;
    if (isForest(b)) traits.push('green', 'tree');
    else if (b === B.desert) traits.push('red', 'sand');
    else if (b === B.ice || b === B.tundra) traits.push('white', 'cold');
    else traits.push('stone');
    const kin = islands.filter((o) => o !== m && distanceKm(grid, o[0]!, m[0]!) < 320).length;
    if (kin === 1) traits.push('two');
    else if (kin === 2) traits.push('three');
    add('island', m, c, 0.08 + 0.92 * Math.sqrt(km2 / 900000), traits);
  }

  // ---- capes ---------------------------------------------------------------------------------------------------------------
  const capes: { cell: CellId; score: number }[] = [];
  const mainland = new Uint8Array(count);
  for (const m of masses) if (areaOf(m) > 250000) for (const i of m) mainland[i] = 1;
  const view = Math.max(230, 2.1 * step);
  for (let i = 0; i < count; i++) {
    if (!mainland[i] || !country.coastal[i]) continue;
    const around = within(grid, i, view);
    const open = share(around, (c) => !land[c]);
    if (open > 0.66) capes.push({ cell: i, score: open });
  }
  capes.sort((a, b) => b.score - a.score || a.cell - b.cell);
  const chosen: CellId[] = [];
  for (const c of capes) {
    if (chosen.length >= 34) break;
    if (chosen.some((o) => distanceKm(grid, o, c.cell) < 420)) continue;
    chosen.push(c.cell);
    const i = c.cell;
    const traits: string[] = [rugged[i]! > 200 ? 'stone' : 'sand', c.score > 0.78 ? 'horn' : 'head'];
    if (height[i]! > 350) traits.push('high');
    if (temp[i]! < 1) traits.push('cold', 'white');
    else if (biome[i] === B.desert) traits.push('red');
    else if (isForest(biome[i]!)) traits.push('green');
    if (c.score > 0.8) traits.push('long');
    add('cape', [i], i, (c.score - 0.6) / 0.4, traits);
  }

  // ---- valleys: river stretches with walls on both sides ---------------------------------------------------------------------
  const valleys: { cells: CellId[]; depth: number; river: number }[] = [];
  for (const r of system.rivers) {
    let run: CellId[] = [];
    let depth = 0;
    const close = (): void => {
      if (run.length * step >= 220 && run.length >= 3) valleys.push({ cells: run, depth: depth / run.length, river: r.id });
      run = [];
      depth = 0;
    };
    for (const i of r.cells) {
      const around = within(grid, i, Math.max(130, 2.05 * step));
      let wall = 0;
      for (const c of around) wall += Math.max(0, height[c]! - height[i]!);
      wall /= around.length;
      if (wall > 420 && rugged[i]! < 900) {
        run.push(i);
        depth += wall;
      } else close();
    }
    close();
  }
  valleys.sort((a, b) => b.depth * b.cells.length - a.depth * a.cells.length || a.river - b.river);
  const best = valleys[0] ? valleys[0].depth * valleys[0].cells.length : 1;
  for (const v of valleys.slice(0, 30)) {
    const traits: string[] = [];
    if (v.depth > 900) traits.push('deep');
    if (mean(v.cells, country.fertility) > 0.4) traits.push('green', 'sweet');
    if (v.cells.length * step > 600) traits.push('long');
    const t = mean(v.cells, temp);
    if (t > 18) traits.push('warm');
    else if (t < 3) traits.push('cold');
    if (traits.length === 0) traits.push('stone');
    add('valley', v.cells, v.cells[Math.floor(v.cells.length / 2)]!, Math.sqrt((v.depth * v.cells.length) / best), traits);
  }
  void lat;
  void DEG;
  void tempSwing;
  return out;
}

export function isForest(b: number): boolean {
  return b === B.taiga || b === B['temperate-forest'] || b === B['temperate-rainforest'] || b === B['dry-forest'] || b === B.rainforest;
}
