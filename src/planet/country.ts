/**
 * What the land is like to live on: vegetation, soil, clay, and how hard it is to cross.
 */
import { Noise3, clamp, clamp01, dexp, ramp, smoothstep, type Rng } from '../kernel/index.ts';
import type { Climate, Compass } from './climate.ts';
import { spacingKm } from './grid.ts';
import type { Tectonics } from './tectonics.ts';
import { BIOMES, type Biome, type GeoGrid } from './types.ts';
import type { Drainage } from './water.ts';

export const B = Object.fromEntries(BIOMES.map((b, i) => [b, i])) as Record<Biome, number>;

/** Metres of height difference to be expected within a day's walk of the cell centre. */
export function ruggedness(grid: GeoGrid, compass: Compass, height: ArrayLike<number>, land: Uint8Array): Float32Array {
  const { adj, adjStart, count } = grid;
  const out = new Float32Array(count);
  const scale = 50 / spacingKm(grid);
  for (let i = 0; i < count; i++) {
    if (!land[i]) continue;
    let s = 0;
    let n = 0;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const j = adj[k]!;
      const d = Math.abs(height[i]! - Math.max(0, height[j]!)) * scale;
      s += d * d;
      n++;
    }
    out[i] = Math.sqrt(s / n);
  }
  return out;
}

export interface Country {
  biome: Uint8Array;
  fertility: Float32Array;
  clay: Float32Array;
  roughness: Float32Array;
  coastal: Uint8Array;
}

export function describeCountry(
  grid: GeoGrid,
  height: Float64Array,
  land: Uint8Array,
  rugged: Float32Array,
  climate: Climate,
  water: Drainage,
  tect: Tectonics,
  rng: Rng,
): Country {
  const { x, y, z, adj, adjStart, count } = grid;
  const { temp, tempSwing, rain, rainSeason, thirst } = climate;
  const biome = new Uint8Array(count);
  const fertility = new Float32Array(count);
  const clay = new Float32Array(count);
  const roughness = new Float32Array(count);
  const coastal = new Uint8Array(count);
  const grain = new Noise3(rng.fork('soil'));

  for (let i = 0; i < count; i++) {
    const warmest = temp[i]! + tempSwing[i]!;
    const coldest = temp[i]! - tempSwing[i]!;
    if (!land[i]) {
      // Wind and swell break the edge of the pack, so it does not follow a line of latitude.
      const drift = 8 * grain.fbm(x[i]! * 3.5, y[i]! * 3.5, z[i]! * 3.5, 4);
      biome[i] = temp[i]! + drift < -11 ? B.ice : height[i]! > -200 ? B.shelf : B.ocean;
      continue;
    }
    if (water.lakeAt[i]! >= 0) {
      biome[i] = B.lake;
      continue;
    }
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) if (!land[adj[k]!]) coastal[i] = 1;

    const p = rain[i]!;
    const wet = p / Math.max(120, thirst[i]!);
    const flat = 1 - smoothstep(rugged[i]!, 25, 160);
    const q = water.discharge[i]!;
    const alt = height[i]!;
    // Would trees grow here at sea level? Then what keeps them away is height, not latitude.
    const lowlandWarmest = warmest + 0.0058 * alt;
    let b: number;
    if (warmest < 1.5) b = B.ice;
    else if (warmest < 10) b = alt > 1100 && lowlandWarmest > 11 ? B.alpine : B.tundra;
    else if (wet < 0.2) b = temp[i]! > 10.5 ? B.desert : B['cold-desert'];
    else if (coldest > 16) {
      if (wet < 0.45) b = B.savanna;
      else if (p > 1750 && Math.abs(rainSeason[i]!) < 0.72 && wet > 1.05) b = B.rainforest;
      else if (wet > 0.72 || p > 1250) b = B['dry-forest'];
      else b = B.savanna;
    } else if (coldest > 0 && temp[i]! > 9.5) {
      if (rainSeason[i]! < -0.15 && wet > 0.27 && wet < 1.15) b = B.mediterranean;
      else if (wet < 0.42) b = B.steppe;
      else if (p > 1700) b = B['temperate-rainforest'];
      else if (wet < 0.62) b = temp[i]! > 17 ? B.savanna : B.steppe;
      else b = temp[i]! > 18.5 ? B['dry-forest'] : B['temperate-forest'];
    } else if (temp[i]! > 2.2) {
      if (wet < 0.5) b = B.steppe;
      else if (p > 1700) b = B['temperate-rainforest'];
      else b = B['temperate-forest'];
    } else if (wet < 0.24) b = B.steppe;
    else b = B.taiga;

    const forest = b === B.rainforest || b === B.taiga || b === B['temperate-forest'] || b === B['dry-forest'] || b === B['temperate-rainforest'];
    if (forest || b === B.savanna || b === B.steppe || b === B.desert || b === B.mediterranean) {
      const soaked = flat * (ramp(q, 300, 5000) * 0.75 + ramp(wet, 0.9, 2.2) * 0.62 + (coastal[i] ? 0.22 : 0)) * (alt < 260 ? 1 : 0.5);
      const v = 0.5 + 0.5 * grain.fbm(x[i]! * 14, y[i]! * 14, z[i]! * 14, 2);
      if (soaked * (0.55 + 0.9 * v) > 0.45) b = B.wetland;
    }
    biome[i] = b;
  }

  for (let i = 0; i < count; i++) {
    const b = biome[i]!;
    if (!land[i]) {
      let near = false;
      for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) if (land[adj[k]!]) near = true;
      roughness[i] = b === B.ice ? 10 : near ? 0.35 : height[i]! > -200 ? 0.45 : 0.6;
      continue;
    }
    if (b === B.lake) {
      roughness[i] = 0.45;
      continue;
    }
    const q = water.discharge[i]!;
    const r = rugged[i]!;
    const flat = 1 - smoothstep(r, 40, 330);
    const p = rain[i]!;
    const wet = p / Math.max(120, thirst[i]!);
    const arid = 1 - smoothstep(wet, 0.12, 0.62);
    const v = grain.fbm(x[i]! * 9, y[i]! * 9, z[i]! * 9, 3);

    // ---- soil ----------------------------------------------------------------------------------------------------------
    const growing = smoothstep(temp[i]! + 0.7 * tempSwing[i]!, 9, 19);
    const watered = smoothstep(wet, 0.14, 0.75);
    // Warm rain washes the goodness out of old ground.
    const leached = smoothstep(p, 1300, 2600) * smoothstep(temp[i]!, 17, 25) * 0.55;
    let soil = 0.36 + 0.1 * v - leached * 0.4;
    // Black earth: dust blown from the dry side, held by grass.
    soil += 0.34 * dexp(-((wet - 0.52) * (wet - 0.52)) / 0.035) * smoothstep(temp[i]!, 1, 6) * (1 - smoothstep(temp[i]!, 17, 23));
    // Young volcanic ash.
    soil += 0.42 * smoothstep(tect.volcanic[i]!, 0.12, 0.6);
    soil *= 0.25 + 0.75 * flat;
    const silt = flat * smoothstep(q, 60, 2200);
    const f = clamp01(soil * growing * watered * 1.25 + silt * growing * (0.38 + 0.3 * arid));
    fertility[i] = b === B.ice ? 0 : clamp01(b === B.wetland ? f * 0.85 : f);

    // ---- clay ----------------------------------------------------------------------------------------------------------
    clay[i] = clamp01(
      0.16 + 0.14 * v + 0.62 * flat * smoothstep(q, 30, 1500) + 0.16 * flat * smoothstep(p, 400, 1200) - 0.25 * smoothstep(r, 200, 700) + (b === B.wetland ? 0.12 : 0),
    );

    // ---- the going -----------------------------------------------------------------------------------------------------
    let go = 1;
    if (b === B.desert || b === B['cold-desert']) go = 2;
    else if (b === B.rainforest) go = 2.5;
    else if (b === B['temperate-rainforest']) go = 2.3;
    else if (b === B['temperate-forest'] || b === B.taiga) go = 1.8;
    else if (b === B['dry-forest']) go = 1.55;
    else if (b === B.mediterranean) go = 1.25;
    else if (b === B.savanna) go = 1.1;
    else if (b === B.wetland) go = 2.4;
    else if (b === B.tundra) go = 1.7;
    else if (b === B.alpine) go = 2;
    const steep = 5.2 * smoothstep(r, 110, 800) + 1.4 * smoothstep(height[i]!, 2600, 4800);
    const river = 0.5 * smoothstep(q, 500, 9000);
    roughness[i] = b === B.ice ? 10 : clamp(go + steep + river, 1, 8);
  }
  return { biome, fertility, clay, roughness, coastal };
}
