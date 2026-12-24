/**
 * Trying out plans before building one: each is run through the whole machinery on a very coarse grid and judged by what a
 * history would find there. Nothing is adjusted afterwards; a seed simply gets the most eventful of its own planets.
 */
import { DEG, clamp01, type Rng } from '../kernel/index.ts';
import { shape, type Body, type BodyOptions } from './body.ts';
import { B } from './country.ts';
import { patches } from './features.ts';
import { spacingKm } from './grid.ts';
import type { Blueprint } from './tectonics.ts';

const SCOUT_FREQ = 18;

export function choose(plans: Blueprint[], rng: Rng, o: BodyOptions): Blueprint {
  let best = plans[0]!;
  let top = -Infinity;
  for (const p of plans) {
    const v = worth(shape(p, rng, { ...o, freq: Math.min(o.freq, SCOUT_FREQ) }, () => {}));
    if (v > top) {
      top = v;
      best = p;
    }
  }
  return best;
}

export function worth(b: Body): number {
  const { grid, land, climate, water, country } = b;
  const { count, areaKm2, lat, adj, adjStart } = grid;
  const step = spacingKm(grid);
  let total = 0;
  let cold = 0;
  const share = new Float64Array(32);
  for (let i = 0; i < count; i++) {
    if (!land[i]) continue;
    total += areaKm2[i]!;
    share[country.biome[i]!] = share[country.biome[i]!]! + areaKm2[i]! ;
    if (country.biome[i] === B.ice || country.biome[i] === B.tundra) cold += areaKm2[i]!;
  }
  const areaOf = (cells: number[]): number => cells.reduce((s, c) => s + areaKm2[c]!, 0);

  const masses = patches(grid, (i) => land[i] === 1).map(areaOf);
  const continents = masses.filter((a) => a > 0.05 * total).length;
  const largest = masses[0]! / total;

  // Seas that land nearly encloses: many shores within reach of each other.
  let enclosed = 0;
  for (let i = 0; i < count; i++) {
    if (land[i] || Math.abs(lat[i]!) > 58 * DEG) continue;
    let near = 0;
    let n = 0;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const j = adj[k]!;
      for (let q = adjStart[j]!; q < adjStart[j + 1]!; q++) {
        near += land[adj[q]!]!;
        n++;
      }
    }
    if (near / n > 0.42) enclosed += areaKm2[i]!;
  }

  // Great rivers through dry country: long reaches with much water where little of it falls.
  const dry = new Uint8Array(count);
  for (let i = 0; i < count; i++)
    if (land[i] && climate.temp[i]! > 9 && climate.rain[i]! < 480 && water.discharge[i]! > 700 && water.lakeAt[i]! < 0) dry[i] = 1;
  const reaches = patches(grid, (i) => dry[i] === 1).map((c) => c.length * step);
  const nurseries = reaches.reduce((s, km) => s + clamp01((km - 150) / 650), 0);

  let most = 0;
  for (let k = 0; k < share.length; k++) most = Math.max(most, share[k]! / total);
  const desert = (share[B.desert]! + share[B['cold-desert']]!) / total;

  return (
    2.2 * [0, 0, 0.8, 1, 1, 0.9, 0.5, 0.2][Math.min(7, continents)]! -
    5 * Math.max(0, largest - 0.52) -
    3 * Math.max(0, cold / total - 0.1) -
    8 * Math.max(0, most - 0.26) +
    1.6 * Math.min(1, nurseries / 2.2) +
    0.8 * clamp01(enclosed / 1200000) +
    0.8 * clamp01(desert / 0.1) -
    2 * Math.max(0, desert - 0.22)
  );
}
