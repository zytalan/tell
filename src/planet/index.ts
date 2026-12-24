/**
 * The planet stage: `makePlanet(seed, options) -> Planet`. See docs/spec/planet.md.
 */
import { Rng, silent, type Report } from '../kernel/index.ts';
import { shape } from './body.ts';
import { findLandmarks } from './features.ts';
import { placeDeposits } from './minerals.ts';
import { traceRivers } from './rivers.ts';
import { choose } from './scout.ts';
import { makeSky, planSky, type SkyPlan } from './sky.ts';
import { drawBlueprints } from './tectonics.ts';
import type { Planet, PlanetOptions } from './types.ts';

export * from './grid.ts';
export type * from './types.ts';
export { BIOMES, MINERALS } from './types.ts';

export const PLANET_DEFAULTS: PlanetOptions = { freq: 64, radiusKm: 2900, landFraction: 0.38 };

/** Plans that are tried out on a coarse grid before one is built. */
const TRIALS = 4;

export function makePlanet(seed: string, options: Partial<PlanetOptions> = {}, report: Report = silent): Planet {
  const o: PlanetOptions = { ...PLANET_DEFAULTS, ...options };
  const rng = Rng.of(seed, 'planet');
  const tell = (frac: number, note: string, height?: Float64Array): void =>
    report({ stage: 'planet', frac, note, ...(height ? { payload: { freq: o.freq, elevation: Float32Array.from(height) } } : {}) });

  const plan = planSky(rng.fork('sky'));
  const body = { ...o, tilt: plan.axialTilt, warmth: rng.fork('warmth').range(-1.2, 1.2) };
  tell(0, 'plans');
  const bp = choose(drawBlueprints(rng.fork('plan'), o.landFraction, TRIALS), rng.fork('body'), body);
  const b = shape(bp, rng.fork('body'), body, (f, note, height) => tell(0.15 + 0.7 * f, note, height));
  const { grid, height, land, climate, water, country, tect } = b;

  const system = traceRivers(grid, land, water);
  tell(0.88, 'landmarks');
  const landmarks = findLandmarks({ ...b, system, rng: rng.fork('landmarks') });
  const deposits = placeDeposits({ ...b, landmarks, rng: rng.fork('minerals') });
  tell(1, 'done');

  const planet: Planet = {
    seed,
    options: o,
    grid,
    elevation: Float32Array.from(height),
    land,
    plate: tect.plate,
    seismic: tect.seismic,
    temp: climate.temp,
    tempSwing: climate.tempSwing,
    rain: climate.rain,
    rainSeason: climate.rainSeason,
    biome: country.biome,
    downstream: water.downstream,
    discharge: water.discharge,
    riverAt: system.riverAt,
    rivers: system.rivers,
    landmarks,
    deposits,
    fertility: country.fertility,
    clay: country.clay,
    roughness: country.roughness,
    coastal: country.coastal,
    sky: makeSky(grid, plan),
  };
  plans.set(planet, plan);
  return planet;
}

/** The numbers behind each sky, which the contract's methods hide. */
const plans = new WeakMap<Planet, SkyPlan>();

type Dry = Omit<Planet, 'sky'> & { sky: SkyPlan };

/** Everything needed to rebuild the planet elsewhere, as plain data that can be cloned, posted to a worker or stored. */
export function dehydratePlanet(p: Planet): unknown {
  const plan = plans.get(p);
  if (!plan) throw new Error('This planet was not made by makePlanet or hydratePlanet');
  return { ...p, sky: plan } satisfies Dry;
}

/** The inverse of `dehydratePlanet`: gives the sky its methods back. */
export function hydratePlanet(x: unknown): Planet {
  const dry = x as Dry;
  const planet: Planet = { ...dry, sky: makeSky(dry.grid, dry.sky) };
  plans.set(planet, dry.sky);
  return planet;
}
