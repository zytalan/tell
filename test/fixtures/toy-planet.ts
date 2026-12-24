/**
 * A crude planet for testing what is built on top of planets: a few continents from noise, ranges, rivers that reach
 * the sea, bands of climate, ores, and a sky with eclipses. Nothing about it is physically careful, but everything the
 * contract promises is there, and a small one takes a few milliseconds.
 */
import { MinHeap, Noise3, Rng, clamp01, dcos, dexp, dsin, quantile, ramp } from '../../src/kernel/index.ts';
import { cellAt, makeGrid } from '../../src/planet/grid.ts';
import {
  BIOMES,
  type Biome,
  type CellId,
  type Deposit,
  type Eclipse,
  type GeoGrid,
  type Landmark,
  type LandmarkKind,
  type Mineral,
  type Planet,
  type River,
  type Sky,
} from '../../src/planet/types.ts';

const B = (b: Biome): number => BIOMES.indexOf(b);

export function makeToyPlanet(seed: string, freq = 20, landFraction = 0.38): Planet {
  const rng = Rng.of(seed, 'toy');
  const radiusKm = 2900;
  const grid = makeGrid(freq, radiusKm);
  const n = grid.count;
  const { x, y, z, adj, adjStart } = grid;

  // Relief: broad continents, ranges along the ridges of a second noise.
  const shape = new Noise3(rng.fork('shape'));
  const folds = new Noise3(rng.fork('folds'));
  const wet = new Noise3(rng.fork('wet'));
  const raw = new Float64Array(n);
  const ridge = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const c = shape.fbm(x[i]! * 1.4, y[i]! * 1.4, z[i]! * 1.4, 5);
    ridge[i] = ramp(folds.ridged(x[i]! * 1.7, y[i]! * 1.7, z[i]! * 1.7, 2), 0.55, 0.85);
    raw[i] = c + 0.12 * ridge[i]!;
  }
  const level = quantile(raw, 1 - landFraction);
  const elevation = new Float32Array(n);
  const land = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const h = raw[i]! - level;
    land[i] = h > 0 ? 1 : 0;
    elevation[i] = h > 0 ? 30 + h * 1500 + ridge[i]! * ridge[i]! * 3200 * ramp(h, 0, 0.12) : h * 5000;
  }

  // Drainage: flood inland from the sea, always climbing the lowest open cell, so every cell knows its way down.
  const downstream = new Int32Array(n).fill(-1);
  const order: CellId[] = [];
  const seen = new Uint8Array(n);
  const heap = new MinHeap();
  const coastal = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (land[i]) continue;
    seen[i] = 1;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const j = adj[k]!;
      if (!land[j]) continue;
      coastal[j] = 1;
      if (!seen[j]) {
        seen[j] = 1;
        downstream[j] = i;
        heap.push(j, elevation[j]!);
      }
    }
  }
  while (heap.size > 0) {
    const c = heap.pop();
    order.push(c);
    for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
      const j = adj[k]!;
      if (seen[j]) continue;
      seen[j] = 1;
      downstream[j] = c;
      if (elevation[j]! < elevation[c]!) elevation[j] = elevation[c]! + 0.5;
      heap.push(j, elevation[j]!);
    }
  }

  const temp = new Float32Array(n);
  const tempSwing = new Float32Array(n);
  const rain = new Float32Array(n);
  const rainSeason = new Float32Array(n);
  const biome = new Uint8Array(n);
  const discharge = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const lat = (Math.abs(grid.lat[i]!) * 180) / 3.141592653589793;
    const s = dsin(grid.lat[i]!);
    temp[i] = 28 - 40 * s * s - 0.0055 * Math.max(0, elevation[i]!);
    tempSwing[i] = 2 + lat * 0.25;
    const band = 1900 * dexp(-(lat * lat) / 170) + 900 * dexp(-((lat - 48) * (lat - 48)) / 170) + 90;
    rain[i] = band * (1 + 0.55 * wet.fbm(x[i]! * 3, y[i]! * 3, z[i]! * 3, 3)) * (coastal[i] ? 1.25 : 0.9);
    rainSeason[i] = lat < 24 ? 0.7 : lat < 43 ? -0.6 : 0.1;
  }
  for (let k = order.length - 1; k >= 0; k--) {
    const c = order[k]!;
    discharge[c] = discharge[c]! + (rain[c]! * grid.areaKm2[c]! * 0.3) / 31536;
    const d = downstream[c]!;
    if (d >= 0 && land[d]) discharge[d] = discharge[d]! + discharge[c]!;
  }

  // Rivers: from every mouth up the strongest branch; side branches become rivers of their own.
  const riverAt = new Int32Array(n).fill(-1);
  const rivers: River[] = [];
  const least = 260;
  const ups = new Map<CellId, CellId[]>();
  for (const c of order) {
    const d = downstream[c]!;
    if (d >= 0 && land[d]) (ups.get(d) ?? ups.set(d, []).get(d)!).push(c);
  }
  const trace = (mouth: CellId, joins: number): void => {
    const id = rivers.length;
    const cells = [mouth];
    const river: River = { id, cells, discharge: discharge[mouth]!, lengthKm: 0, endsIn: joins >= 0 ? 'river' : 'sea', joins };
    rivers.push(river);
    let c = mouth;
    for (;;) {
      riverAt[c] = id;
      const up = (ups.get(c) ?? []).filter((u) => discharge[u]! >= least).sort((a, b) => discharge[b]! - discharge[a]! || a - b);
      if (up.length === 0) break;
      for (const side of up.slice(1)) trace(side, id);
      c = up[0]!;
      cells.push(c);
    }
    cells.reverse();
    river.lengthKm = cells.length * 50 * (64 / freq);
  };
  for (const c of order) if (discharge[c]! >= least && !land[downstream[c]!]) trace(c, -1);

  const fertility = new Float32Array(n);
  const clay = new Float32Array(n);
  const roughness = new Float32Array(n);
  const seismic = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = temp[i]!;
    const r = rain[i]!;
    let b: Biome;
    if (!land[i]) b = elevation[i]! > -200 ? 'shelf' : 'ocean';
    else if (t < -8) b = 'ice';
    else if (elevation[i]! > 2600) b = 'alpine';
    else if (t < 0) b = 'tundra';
    else if (t < 5) b = r > 350 ? 'taiga' : 'cold-desert';
    else if (t < 17) b = r > 1500 ? 'temperate-rainforest' : r > 480 ? (rainSeason[i]! < -0.4 ? 'mediterranean' : 'temperate-forest') : r > 230 ? 'steppe' : 'cold-desert';
    else b = r > 1700 ? 'rainforest' : r > 1000 ? 'dry-forest' : r > 420 ? (rainSeason[i]! < 0 ? 'mediterranean' : 'savanna') : r > 280 ? 'steppe' : 'desert';
    if (land[i] && riverAt[i]! >= 0 && discharge[i]! > 6 * least && elevation[i]! < 120 && t > 4) b = 'wetland';
    biome[i] = B(b);
    const stream = riverAt[i]! >= 0 ? ramp(discharge[i]!, least, 8 * least) : 0;
    fertility[i] = land[i] ? clamp01(ramp(t, 3, 12) * (0.15 + 0.6 * ramp(r, 200, 700) - 0.35 * ramp(r, 1500, 2400) + 0.35 * stream) * (1 - ramp(elevation[i]!, 900, 2600))) : 0;
    clay[i] = land[i] ? clamp01(0.2 + 0.7 * stream) : 0;
    seismic[i] = ridge[i]!;
    const forest = b === 'rainforest' || b === 'temperate-rainforest' ? 2.4 : b === 'temperate-forest' || b === 'taiga' ? 1.7 : b === 'desert' ? 2 : 1.05;
    roughness[i] = !land[i] ? (elevation[i]! > -200 ? 0.35 : 0.6) : b === 'ice' ? 10 : forest + 6 * ramp(elevation[i]!, 700, 2800);
  }

  const planet: Planet = {
    seed,
    options: { freq, radiusKm, landFraction },
    grid,
    elevation,
    land,
    plate: new Uint8Array(n),
    seismic,
    temp,
    tempSwing,
    rain,
    rainSeason,
    biome,
    downstream,
    discharge,
    riverAt,
    rivers,
    landmarks: landmarks(grid, rng, land, elevation, biome, rivers, seismic),
    deposits: deposits(grid, rng, land, elevation, coastal, biome),
    fertility,
    clay,
    roughness,
    coastal,
    sky: toySky(rng.fork('sky'), grid),
  };
  return planet;
}

function regions(grid: GeoGrid, inside: (c: CellId) => boolean): CellId[][] {
  const seen = new Uint8Array(grid.count);
  const out: CellId[][] = [];
  for (let i = 0; i < grid.count; i++) {
    if (seen[i] || !inside(i)) continue;
    const cells = [i];
    seen[i] = 1;
    for (let h = 0; h < cells.length; h++) {
      const c = cells[h]!;
      for (let k = grid.adjStart[c]!; k < grid.adjStart[c + 1]!; k++) {
        const j = grid.adj[k]!;
        if (seen[j] || !inside(j)) continue;
        seen[j] = 1;
        cells.push(j);
      }
    }
    out.push(cells);
  }
  return out;
}

function landmarks(
  grid: GeoGrid,
  rng: Rng,
  land: Uint8Array,
  elevation: Float32Array,
  biome: Uint8Array,
  rivers: River[],
  seismic: Float32Array,
): Landmark[] {
  const out: Landmark[] = [];
  const water = ['white', 'black', 'red', 'green', 'blue', 'cold', 'swift', 'slow', 'fish', 'reed'];
  const add = (kind: LandmarkKind, cells: CellId[], traits: string[], river?: number): void => {
    const id = out.length;
    const centre = cells[cells.length >> 1]!;
    out.push({ id, kind, cells, centre, prominence: clamp01(cells.length / 30), traits, ...(river === undefined ? {} : { river }) });
  };
  for (const r of rivers)
    if (r.cells.length >= 2) add('river', r.cells, rng.fork('river', r.id).sample(water, 2).concat(r.cells.length > 8 ? ['long'] : []), r.id);
  for (const cells of regions(grid, (c) => land[c] === 1 && elevation[c]! > 1500)) {
    add('range', cells, rng.fork('range', cells[0]!).sample(['snow', 'high', 'dark', 'white', 'horn', 'tooth', 'back'], 2));
    let top = cells[0]!;
    for (const c of cells) if (elevation[c]! > elevation[top]!) top = c;
    const burning = seismic[top]! > 0.5 && rng.fork('fire', top).chance(0.5);
    add(burning ? 'volcano' : 'peak', [top], burning ? ['smoke', 'fire'] : ['snow', 'tooth']);
  }
  const named: [Biome[], LandmarkKind, string[]][] = [
    [['desert', 'cold-desert'], 'desert', ['sand', 'red']],
    [['steppe', 'savanna'], 'plain', ['broad', 'green']],
    [['temperate-forest', 'taiga', 'rainforest'], 'forest', ['dark', 'wolf']],
    [['wetland'], 'marsh', ['reed', 'mud']],
  ];
  for (const [kinds, kind, traits] of named)
    for (const cells of regions(grid, (c) => land[c] === 1 && kinds.includes(BIOMES[biome[c]!]!))) if (cells.length >= 6) add(kind, cells, traits);
  for (const cells of regions(grid, (c) => land[c] === 1)) if (cells.length < 40) add('island', cells, [cells.length < 6 ? 'small' : 'big']);
  for (const cells of regions(grid, (c) => land[c] === 0)) add('sea', cells, ['salt', 'big']);
  return out;
}

function deposits(grid: GeoGrid, rng: Rng, land: Uint8Array, elevation: Float32Array, coastal: Uint8Array, biome: Uint8Array): Deposit[] {
  const out: Deposit[] = [];
  const hills: CellId[] = [];
  const shore: CellId[] = [];
  const dry: CellId[] = [];
  const any: CellId[] = [];
  for (let i = 0; i < grid.count; i++) {
    if (!land[i]) continue;
    any.push(i);
    if (elevation[i]! > 700) hills.push(i);
    if (coastal[i]) shore.push(i);
    if (BIOMES[biome[i]!] === 'desert' || BIOMES[biome[i]!] === 'steppe') dry.push(i);
  }
  const scale = grid.count / 40962;
  const put = (mineral: Mineral, from: CellId[], count: number): void => {
    const r = rng.fork('ore', mineral);
    for (const cell of r.sample(from, Math.max(2, Math.round(count * scale)))) out.push({ mineral, cell, richness: r.range(0.3, 1) });
  };
  put('copper', hills, 40);
  put('tin', hills, 9);
  put('iron', any, 70);
  put('gold', hills, 16);
  put('silver', hills, 14);
  put('lead', hills, 14);
  put('salt', dry.concat(shore), 40);
  put('obsidian', hills, 8);
  put('flint', any, 40);
  put('lapis', hills, 2);
  put('turquoise', dry, 5);
  put('carnelian', dry, 8);
  put('marble', hills, 12);
  put('amber', shore, 8);
  put('ochre', any, 30);
  put('malachite', hills, 10);
  return out;
}

function toySky(rng: Rng, grid: GeoGrid): Sky {
  const unit = (r: Rng): [number, number, number] => {
    const h = r.range(-1, 1);
    const a = r.range(0, 6.283185307179586);
    const s = Math.sqrt(1 - h * h);
    return [s * dcos(a), s * dsin(a), h];
  };
  const comets = [0, 1].map((id) => {
    const r = rng.fork('comet', id);
    return { id, firstYear: r.int(80), periodYears: r.between(55, 160), brightness: r.range(0.4, 1), look: r.pick(['broom', 'spear', 'hair']) };
  });
  return {
    yearDays: 364.4,
    monthDays: 29.7,
    axialTilt: 0.4,
    wanderers: [
      { id: 0, synodicDays: 584, colour: 'white', brightness: 1 },
      { id: 1, synodicDays: 780, colour: 'red', brightness: 0.7 },
    ],
    comets,
    newStars: [0, 1].map((k) => {
      const r = rng.fork('star', k);
      return { year: r.between(1000 + 3000 * k, 3800 + 3000 * k), day: r.int(364), duration: r.between(30, 400), declination: r.range(-1, 1), brightness: r.range(0.5, 1) };
    }),
    eclipses(from, to) {
      const out: Eclipse[] = [];
      for (let year = from; year <= to; year++) {
        const r = rng.fork('eclipse', year);
        const count = 1 + r.int(3);
        const days = Array.from({ length: count }, () => r.int(364)).sort((a, b) => a - b);
        for (const day of days) {
          const solar = r.chance(0.5);
          const m = unit(r);
          const t = unit(r);
          // The shadow's track is a great circle through m, perpendicular to t x m.
          const px = t[1] * m[2] - t[2] * m[1];
          const py = t[2] * m[0] - t[0] * m[2];
          const pz = t[0] * m[1] - t[1] * m[0];
          const l = Math.sqrt(px * px + py * py + pz * pz) || 1;
          const magnitude = r.chance(0.5) ? 1 : r.range(0.5, 0.95);
          out.push({
            kind: solar ? 'solar' : 'lunar',
            year,
            day,
            magnitude,
            seenFrom(cell) {
              const near = grid.x[cell]! * m[0] + grid.y[cell]! * m[1] + grid.z[cell]! * m[2];
              if (!solar) return near > 0 ? magnitude : 0;
              if (near < 0.4) return 0;
              const off = Math.abs(grid.x[cell]! * px + grid.y[cell]! * py + grid.z[cell]! * pz) / l;
              return Math.max(0, magnitude - 1.6 * Math.max(0, off - 0.02));
            },
          });
        }
      }
      return out;
    },
    apparitions(from, to) {
      const out: { comet: (typeof comets)[number]; year: number; day: number }[] = [];
      for (const comet of comets)
        for (let year = comet.firstYear; year <= to; year += comet.periodYears) if (year >= from) out.push({ comet, year, day: 100 });
      return out.sort((a, b) => a.year - b.year || a.comet.id - b.comet.id);
    },
  };
}

/** Nearest land cell to a direction, for tests that want a particular spot. */
export const landNear = (p: Planet, x: number, y: number, z: number): CellId => {
  let c = cellAt(p.grid, x, y, z);
  for (let i = 0; i < p.grid.count && !p.land[c]; i++) c = (c + 1) % p.grid.count;
  return c;
};
