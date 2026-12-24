/**
 * A finished planet in numbers: what the command prints, and what the tests hold a planet to.
 */
import { DEG } from '../kernel/index.ts';
import { distanceKm, patches, spacingKm, spread, within } from './grid.ts';
import { clusters } from './minerals.ts';
import { BIOMES, type Biome, type CellId, type Mineral, type Planet } from './types.ts';

/** What people colour walls, clay and signs with. */
export const COLOURS: readonly Mineral[] = ['malachite', 'lapis', 'cinnabar', 'orpiment', 'turquoise', 'ochre'];

export function landShare(p: Planet): number {
  let land = 0;
  let all = 0;
  for (let i = 0; i < p.grid.count; i++) {
    all += p.grid.areaKm2[i]!;
    if (p.land[i]) land += p.grid.areaKm2[i]!;
  }
  return land / all;
}

/** Share of the land under each biome that occurs, largest first. */
export function biomeShares(p: Planet): { biome: Biome; share: number }[] {
  const area = new Float64Array(BIOMES.length);
  let land = 0;
  for (let i = 0; i < p.grid.count; i++) {
    if (!p.land[i]) continue;
    area[p.biome[i]!] = area[p.biome[i]!]! + p.grid.areaKm2[i]!;
    land += p.grid.areaKm2[i]!;
  }
  return BIOMES.map((biome, b) => ({ biome, share: area[b]! / land }))
    .filter((s) => s.share > 0)
    .sort((a, b) => b.share - a.share);
}

/** Heights below which the given shares of the land lie, m. */
export function hypsometry(p: Planet, shares: readonly number[]): number[] {
  const { count, areaKm2 } = p.grid;
  const cells: CellId[] = [];
  let land = 0;
  for (let i = 0; i < count; i++) {
    if (!p.land[i]) continue;
    cells.push(i);
    land += areaKm2[i]!;
  }
  cells.sort((a, b) => p.elevation[a]! - p.elevation[b]! || a - b);
  return shares.map((share) => {
    let below = 0;
    for (const c of cells) {
      below += areaKm2[c]!;
      if (below >= share * land) return p.elevation[c]!;
    }
    return cells.length > 0 ? p.elevation[cells[cells.length - 1]!]! : 0;
  });
}

/** Areas of the land masses that make up more than a twentieth of all land, km^2, largest first. */
export function continents(p: Planet): number[] {
  const areas = patches(p.grid, (i) => p.land[i] === 1).map((m) => m.reduce((s, c) => s + p.grid.areaKm2[c]!, 0));
  const all = areas.reduce((s, a) => s + a, 0);
  return areas.filter((a) => a > 0.05 * all).sort((a, b) => b - a);
}

/** Lengths in km of the reaches on which much water runs through country that has little of its own, longest first. */
export function desertRivers(p: Planet): number[] {
  const { grid, land, rain, temp, discharge, biome } = p;
  const step = spacingKm(grid);
  return patches(grid, (i) => land[i] === 1 && BIOMES[biome[i]!] !== 'lake' && discharge[i]! > 700 && rain[i]! < 480 && temp[i]! > 9)
    .map((cells) => cells.length * step)
    .filter((km) => km > 300);
}

export interface Band {
  /** Middle of the band, degrees. */
  lat: number;
  /** Mean rain over its land and over its sea, mm per year; NaN where there is none. */
  land: number;
  sea: number;
  landKm2: number;
}

export function rainBands(p: Planet, degrees: number): Band[] {
  const { count, areaKm2, lat } = p.grid;
  const n = Math.round(180 / degrees);
  const sums = Array.from({ length: n }, () => ({ land: 0, sea: 0, landKm2: 0, seaKm2: 0 }));
  for (let i = 0; i < count; i++) {
    const s = sums[Math.min(n - 1, Math.floor((lat[i]! / DEG + 90) / degrees))]!;
    const a = areaKm2[i]!;
    if (p.land[i]) {
      s.land += p.rain[i]! * a;
      s.landKm2 += a;
    } else {
      s.sea += p.rain[i]! * a;
      s.seaKm2 += a;
    }
  }
  return sums.map((s, k) => ({
    lat: -90 + (k + 0.5) * degrees,
    land: s.landKm2 > 0 ? s.land / s.landKm2 : NaN,
    sea: s.seaKm2 > 0 ? s.sea / s.seaKm2 : NaN,
    landKm2: s.landKm2,
  }));
}

/**
 * Where the deserts are: share of their area between 15 and 35 degrees, and share that is either there or has high ground
 * near it that can take the rain out of the wind.
 */
export function desertBelts(p: Planet): { belt: number; explained: number; km2: number } {
  const { grid, elevation, biome, land } = p;
  const step = spacingKm(grid);
  const reach = 700;
  let km2 = 0;
  let belt = 0;
  let explained = 0;
  for (let i = 0; i < grid.count; i++) {
    const b = BIOMES[biome[i]!];
    if (!land[i] || (b !== 'desert' && b !== 'cold-desert')) continue;
    const a = grid.areaKm2[i]!;
    const lat = Math.abs(grid.lat[i]! / DEG);
    km2 += a;
    if (lat >= 15 && lat <= 35) {
      belt += a;
      explained += a;
    } else if (within(grid, i, Math.max(reach, 1.1 * step)).some((c) => elevation[c]! > Math.max(0, elevation[i]!) + 900)) explained += a;
  }
  return { belt: km2 > 0 ? belt / km2 : 1, explained: km2 > 0 ? explained / km2 : 1, km2 };
}

/** Land cells whose water would have to climb, and those whose water never reaches the sea, a lake or a dry pan. */
export function drainageFaults(p: Planet): { uphill: CellId[]; lost: CellId[] } {
  const { grid, land, elevation, downstream, biome } = p;
  const uphill: CellId[] = [];
  const lost: CellId[] = [];
  const isLake = (c: CellId): boolean => BIOMES[biome[c]!] === 'lake';
  const ends = new Set(p.rivers.filter((r) => r.endsIn === 'sink').map((r) => r.cells[r.cells.length - 1]!));
  /** 0 unknown, 1 on the path being walked, 2 arrives, 3 does not. */
  const fate = new Uint8Array(grid.count);
  for (let i = 0; i < grid.count; i++) {
    if (!land[i]) continue;
    const d = downstream[i]!;
    if (d >= 0 && land[d] && elevation[d]! > elevation[i]!) uphill.push(i);
    if (fate[i]) continue;
    const path: CellId[] = [];
    let c = i;
    let end = 0;
    while (end === 0) {
      if (!land[c] || isLake(c)) end = 2;
      else if (fate[c]) end = fate[c] === 1 ? 3 : fate[c]!;
      else {
        fate[c] = 1;
        path.push(c);
        const next = downstream[c]!;
        // Water stands still in the lowest cell of a closed basin, and nowhere else.
        if (next < 0) end = ends.has(c) || isHollow(p, c) ? 2 : 3;
        else c = next;
      }
    }
    for (const q of path) fate[q] = end;
  }
  for (let i = 0; i < grid.count; i++) if (land[i] && fate[i] === 3) lost.push(i);
  return { uphill, lost };
}

function isHollow(p: Planet, c: CellId): boolean {
  const { adj, adjStart } = p.grid;
  for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) if (!p.land[adj[k]!] || p.elevation[adj[k]!]! < p.elevation[c]!) return false;
  return true;
}

/** The districts of a mineral, richest first, as cells. */
export function districts(p: Planet, mineral: Mineral, km = 400): CellId[][] {
  const finds = p.deposits.filter((d) => d.mineral === mineral);
  return clusters(p.grid, finds, km).map((g) => g.map((d) => d.cell));
}

/** Good places for a town, far apart: the most fertile cells first, each at least `apartKm` from the others. */
export function goodSites(p: Planet, n: number, apartKm = 1500): CellId[] {
  const cells: CellId[] = [];
  for (let i = 0; i < p.grid.count; i++) if (p.land[i] && p.fertility[i]! > 0.2) cells.push(i);
  cells.sort((a, b) => p.fertility[b]! - p.fertility[a]! || a - b);
  const out: CellId[] = [];
  for (const c of cells) {
    if (out.length >= n) break;
    if (out.every((o) => distanceKm(p.grid, o, c) >= apartKm)) out.push(c);
  }
  return out;
}

/** The farthest that anybody who farms lives from something to colour with, km as the crow flies over land and sea. */
export function farthestFromColour(p: Planet): number {
  const { grid } = p;
  const sources = p.deposits.filter((d) => COLOURS.includes(d.mineral)).map((d) => d.cell);
  const reach = spread(grid, sources, (a, b) => distanceKm(grid, a, b));
  let worst = 0;
  for (let i = 0; i < grid.count; i++) if (p.land[i] && p.fertility[i]! > 0.2) worst = Math.max(worst, reach.cost[i]!);
  return worst;
}

export interface EclipseRates {
  /** Mean number of years between two events seen from the place. */
  total: number;
  /** At least two fifths of the sun covered. */
  partial: number;
  /** At least a third of the moon darkened. */
  lunar: number;
}

export function eclipseRates(p: Planet, places: readonly CellId[], fromYear: number, toYear: number): EclipseRates[] {
  const seen = places.map(() => ({ total: 0, partial: 0, lunar: 0 }));
  for (let y = fromYear; y <= toYear; y += 10)
    for (const e of p.sky.eclipses(y, Math.min(toYear, y + 9))) {
      places.forEach((c, k) => {
        const s = seen[k]!;
        const v = e.seenFrom(c);
        if (e.kind === 'lunar') s.lunar += v >= 1 / 3 ? 1 : 0;
        else {
          s.total += v >= 1 ? 1 : 0;
          s.partial += v >= 0.4 ? 1 : 0;
        }
      });
    }
  const years = toYear - fromYear + 1;
  return seen.map((s) => ({ total: years / s.total, partial: years / s.partial, lunar: years / s.lunar }));
}
