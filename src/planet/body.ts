/**
 * From a blueprint to a physical planet: relief, erosion, climate, drainage. The same steps serve the full grid and the
 * coarse trial runs.
 */
import { type Rng } from '../kernel/index.ts';
import { compassOf, makeClimate, type Climate, type ClimateOptions, type Compass } from './climate.ts';
import { Coarse } from './coarse.ts';
import { describeCountry, ruggedness, type Country } from './country.ts';
import { blur, makeGrid, seaLevel } from './grid.ts';
import { buildRelief, type Blueprint, type Tectonics } from './tectonics.ts';
import type { GeoGrid } from './types.ts';
import { Flood, drain, erode, landlocked, scour, type Drainage } from './water.ts';

export interface Body {
  grid: GeoGrid;
  tect: Tectonics;
  /** Metres above the sea. */
  height: Float64Array;
  land: Uint8Array;
  climate: Climate;
  water: Drainage;
  rugged: Float32Array;
  country: Country;
}

export interface BodyOptions extends ClimateOptions {
  freq: number;
  radiusKm: number;
  landFraction: number;
}

/** Rounds of cutting and filling. More make longer valleys, and take longer. */
const STEPS = 32;
/** Share of a range that already stands when the rivers start on it; the rest rises under them. */
const STANDING = 0.4;

export function shape(bp: Blueprint, rng: Rng, o: BodyOptions, tell: (frac: number, note: string, height?: Float64Array) => void): Body {
  const grid = makeGrid(o.freq, o.radiusKm);
  const compass: Compass = compassOf(grid);
  const coarse = new Coarse(grid, Math.max(5, Math.round(o.freq / 2)));
  const { count } = grid;

  tell(0.05, 'plates');
  const tect = buildRelief(grid, bp, rng.fork('relief'), o.landFraction, (f, km) => coarse.blur(f, km));
  const height = new Float64Array(count);
  const uplift = new Float64Array(count);
  for (let i = 0; i < count; i++) height[i] = tect.relief[i]! + 0.75 * tect.uplift[i]!;
  let sea = seaLevel(grid, height, o.landFraction);
  for (let i = 0; i < count; i++) height[i] = height[i]! - sea;

  // The weather that carves the land need not be known in detail.
  tell(0.25, 'first rain', height);
  const early = makeClimate(coarse.grid, compassOf(coarse.grid), coarse.down(height), o, (f, km) => blur(coarse.grid, f, km));
  const deficit = new Float64Array(coarse.grid.count);
  for (let i = 0; i < deficit.length; i++) deficit[i] = early.thirst[i]! - early.rain[i]!;

  for (let i = 0; i < count; i++) {
    const rest = tect.uplift[i]! * (1 - STANDING);
    uplift[i] = rest;
    height[i] = tect.relief[i]! + STANDING * tect.uplift[i]! - sea;
    // What will rise out of the sea is land from the start, or no river would ever run on it.
    if (height[i]! < 0 && height[i]! + 0.8 * rest > 0) height[i] = 1;
  }
  tell(0.35, 'rivers');
  const flood = new Flood(grid, compass, rng);
  erode(grid, flood, coarse, { height, uplift, runoff: coarse.up(early.runoff), deficit: coarse.up(deficit), steps: STEPS }, (step) => {
    if (step % 8 === 7) tell(0.35 + (0.3 * (step + 1)) / STEPS, 'rivers', height);
  });
  sea = seaLevel(grid, height, o.landFraction);
  for (let i = 0; i < count; i++) height[i] = height[i]! - sea;
  scour(grid, height, coarse.up(early.temp), rng);

  const hollow = landlocked(grid, height);
  for (let i = 0; i < count; i++) if (hollow[i]) height[i] = 0.5;

  tell(0.68, 'climate', height);
  const land = new Uint8Array(count);
  const isSea = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    land[i] = height[i]! >= 0 ? 1 : 0;
    isSea[i] = 1 - land[i]!;
  }
  const climate = makeClimate(grid, compass, height, o, (f, km) => coarse.blur(f, km));
  const thirsty = new Float32Array(count);
  for (let i = 0; i < count; i++) thirsty[i] = climate.thirst[i]! - climate.rain[i]!;
  const water = drain(grid, flood, height, isSea, climate.runoff, thirsty);
  const rugged = ruggedness(grid, compass, height, land);
  const country = describeCountry(grid, height, land, rugged, climate, water, tect, rng);
  return { grid, tect, height, land, climate, water, rugged, country };
}
