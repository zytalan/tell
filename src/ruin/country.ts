/**
 * What the place does to a town while people live there and after they have gone: what they build with, how wet and how sour
 * the ground is, which way the river, the sea and the wind lie. Everything here follows from the planet.
 */
import { clamp01, dcos, dsin, ramp, smoothstep } from '../kernel/index.ts';
import type { Settlement } from '../history/types.ts';
import { BIOMES, type Biome, type CellId, type Planet } from '../planet/types.ts';
import type { Fabric } from './types.ts';

export interface Country {
  biome: Biome;
  fabric: Fabric;
  /** 0 desert .. 1 drenched: what rain leaves in the ground. */
  damp: number;
  /** 0..1 sour ground, which eats bone and limestone. */
  sour: number;
  /** 0..1 airless mud, in which wood and leaves last. */
  mud: number;
  /** Salts that rise and burst the surface of clay and stone. */
  salt: number;
  forest: boolean;
  /** Unit vectors on the plan (x east, y south): along the river downstream, towards the water, with the wind. */
  flow?: readonly [number, number];
  shore?: readonly [number, number];
  wind: readonly [number, number];
  water: 'none' | 'river' | 'sea';
  /** 0..1 how much the river can do. */
  river: number;
  /** Metres lost from an earthen slope between the end and the present, and metres of sand and silt laid over the low ground. */
  erosion: number;
  sand: number;
  silt: number;
}

const FORESTS: ReadonlySet<Biome> = new Set(['temperate-forest', 'temperate-rainforest', 'rainforest', 'taiga', 'dry-forest']);

/** Direction from one cell to another as seen on a plan with north above. */
export function bearing(planet: Planet, from: CellId, to: CellId): readonly [number, number] {
  const { x, y, z, lat, lon } = planet.grid;
  const dx = x[to]! - x[from]!;
  const dy = y[to]! - y[from]!;
  const dz = z[to]! - z[from]!;
  const sl = dsin(lon[from]!);
  const cl = dcos(lon[from]!);
  const sp = dsin(lat[from]!);
  const cp = dcos(lat[from]!);
  const east = -sl * dx + cl * dy;
  const north = -sp * cl * dx - sp * sl * dy + cp * dz;
  const l = Math.sqrt(east * east + north * north);
  return l < 1e-12 ? [1, 0] : [east / l, -north / l];
}

export function countryOf(planet: Planet, town: Settlement, bricks: boolean, years: number): Country {
  const c = town.cell;
  const biome = BIOMES[planet.biome[c]!]!;
  const temp = planet.temp[c]!;
  const rain = planet.rain[c]!;
  // Rain against what the sun could take away again.
  const wet = rain / (300 + 55 * Math.max(0, temp));
  const damp = smoothstep(wet, 0.08, 1.05);
  const forest = FORESTS.has(biome);
  const sour = ramp(wet, 0.7, 1.7) * (forest ? 1 : 0.5);
  const height = planet.elevation[c]!;
  const rough = clamp01((planet.roughness[c]! - 1) / 2);

  const score: Record<Fabric, number> = {
    brick: 0.35 + 0.7 * planet.clay[c]! - 1.1 * damp + (bricks ? 0.35 : 0),
    stone: 0.1 + 0.45 * ramp(height, 250, 1300) + 0.35 * rough + (biome === 'mediterranean' ? 0.35 : 0) - (forest ? 0.1 : 0),
    timber: (forest ? 0.35 + 0.45 * damp : 0) + 0.25 * ramp(temp, 9, 1),
    daub: 0.42 + (biome === 'wetland' ? 0.2 : 0) + (biome === 'savanna' ? 0.1 : 0),
  };
  const fabric = (Object.keys(score) as Fabric[]).reduce((a, b) => (score[b] > score[a] ? b : a));

  const discharge = planet.riverAt[c]! >= 0 ? planet.discharge[c]! : 0;
  const river = ramp(discharge, 30, 2500);
  const { adj, adjStart, lat } = planet.grid;
  let water: Country['water'] = 'none';
  let shore: Country['shore'];
  let flow: Country['flow'];
  const harbour = town.works.some((w) => w.kind === 'harbour');
  // A port in the mouth of a big river is a river town.
  if (planet.coastal[c] && discharge < 200 && (harbour || discharge < 60)) {
    let sx = 0;
    let sy = 0;
    for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
      if (planet.land[adj[k]!]) continue;
      const b = bearing(planet, c, adj[k]!);
      sx += b[0];
      sy += b[1];
    }
    const l = Math.sqrt(sx * sx + sy * sy);
    water = 'sea';
    shore = l < 1e-6 ? [1, 0] : [sx / l, sy / l];
  } else if (discharge >= 30) {
    const down = planet.downstream[c]!;
    flow = down >= 0 ? bearing(planet, c, down) : [1, 0];
    // The town takes the inside of the bend, which is the bank away from the next reach upstream.
    let ux = 0;
    let uy = 0;
    for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
      if (planet.downstream[adj[k]!] !== c) continue;
      const b = bearing(planet, c, adj[k]!);
      ux += b[0] * planet.discharge[adj[k]!]!;
      uy += b[1] * planet.discharge[adj[k]!]!;
    }
    const side = flow[0] * uy - flow[1] * ux > 0 ? 1 : -1;
    water = 'river';
    shore = [-flow[1] * side, flow[0] * side];
  }

  // Trade winds below thirty degrees, westerlies above them, polar easterlies beyond sixty.
  const phi = Math.abs(lat[c]!);
  const wind: readonly [number, number] = phi < 0.52 || phi > 1.05 ? [-1, 0] : [1, 0];

  const age = years / 2000;
  const bare = biome === 'desert' || biome === 'cold-desert' ? 1 : biome === 'steppe' || biome === 'mediterranean' || biome === 'savanna' ? 0.75 : forest ? 0.12 : 0.35;
  return {
    biome,
    fabric,
    damp,
    sour,
    mud: clamp01((biome === 'wetland' ? 0.75 : 0) + (water === 'river' ? 0.3 * damp : 0)),
    salt: clamp01((1 - damp) * (water === 'none' ? 0.35 : 0.8)),
    forest,
    ...(flow ? { flow } : {}),
    ...(shore ? { shore } : {}),
    wind,
    water,
    river,
    // Cloudbursts on bare earth do most; grass holds a slope, a forest hardly lets anything go.
    erosion: age * (0.25 + 2.1 * bare * (0.45 + 0.55 * ramp(rain, 60, 700))),
    sand: biome === 'desert' ? age * 1.6 : biome === 'cold-desert' ? age * 0.8 : 0,
    silt: water === 'river' ? age * (0.35 + 1.9 * river) : 0,
  };
}
