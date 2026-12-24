import { BIOMES, cellAtLatLon, distanceKm, locate, makePlanet, neighbours, type Biome, type Planet, type Spot } from '../../src/planet/index.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { Raster, type Colour } from '../raster.ts';

type Rgb = [number, number, number];

export const BIOME_TINT: Record<Biome, Rgb> = {
  ocean: [92, 122, 148],
  shelf: [142, 172, 188],
  lake: [120, 158, 184],
  ice: [240, 244, 247],
  tundra: [190, 194, 178],
  taiga: [118, 143, 120],
  steppe: [206, 200, 146],
  'temperate-forest': [132, 163, 104],
  'temperate-rainforest': [92, 140, 104],
  mediterranean: [184, 178, 108],
  desert: [231, 211, 164],
  'cold-desert': [212, 203, 184],
  savanna: [205, 187, 112],
  'dry-forest': [160, 165, 92],
  rainforest: [78, 128, 78],
  alpine: [192, 188, 182],
  wetland: [118, 158, 146],
};

/** A regional view: centre in degrees and width of the picture in km. Without it the whole planet is shown. */
export interface Region {
  lat: number;
  lon: number;
  km: number;
  /** Height over width. */
  aspect?: number;
}

/**
 * A picture of a planet, either the whole of it (equirectangular) or a region (seen from straight above its centre). Finds the
 * cells behind every pixel once; the layers then only mix colours.
 */
export class MapView {
  readonly w: number;
  readonly h: number;
  /** Pixels per km at the centre. */
  readonly scale: number;
  private readonly cells: Uint32Array;
  private readonly weights: Float32Array;
  /** Centre, east and north unit vectors of a regional view. */
  private readonly frame?: { c: number[]; e: number[]; n: number[] };
  /** Positive on land. Heights are squeezed so that a lone island cell in deep water keeps its size. */
  private readonly shore: Float32Array;

  constructor(readonly planet: Planet, width: number, region?: Region) {
    this.shore = Float32Array.from(planet.elevation, (h) => Math.max(-1, Math.min(1, h / 90 + (h >= 0 ? 0.08 : -0.08))));
    this.w = width;
    this.h = Math.round(region ? width * (region.aspect ?? 0.66) : width / 2);
    this.scale = region ? width / region.km : width / (2 * Math.PI * planet.grid.radiusKm);
    this.cells = new Uint32Array(this.w * this.h * 3);
    this.weights = new Float32Array(this.w * this.h * 3);
    if (region) {
      const la = (region.lat * Math.PI) / 180;
      const lo = (region.lon * Math.PI) / 180;
      this.frame = {
        c: [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)],
        e: [-Math.sin(lo), Math.cos(lo), 0],
        n: [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)],
      };
    }
    const spot: Spot = { a: 0, b: 0, c: 0, wa: 1, wb: 0, wc: 0 };
    let hint = 0;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const v = this.unproject(x + 0.5, y + 0.5);
        locate(planet.grid, v[0], v[1], v[2], hint, spot);
        hint = spot.a;
        const p = (y * this.w + x) * 3;
        this.cells[p] = spot.a;
        this.cells[p + 1] = spot.b;
        this.cells[p + 2] = spot.c;
        this.weights[p] = spot.wa;
        this.weights[p + 1] = spot.wb;
        this.weights[p + 2] = spot.wc;
      }
  }

  private unproject(x: number, y: number): [number, number, number] {
    const f = this.frame;
    if (!f) {
      const lat = Math.PI * (0.5 - y / this.h);
      const lon = 2 * Math.PI * (x / this.w - 0.5);
      return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
    }
    // Lambert's azimuthal equal-area projection.
    const k = 1 / (this.scale * this.planet.grid.radiusKm);
    const u = (x - this.w / 2) * k;
    const v = (this.h / 2 - y) * k;
    const r2 = u * u + v * v;
    const s = Math.sqrt(Math.max(0, 1 - r2 / 4));
    const m = 1 - r2 / 2;
    return [0, 1, 2].map((i) => m * f.c[i]! + s * (u * f.e[i]! + v * f.n[i]!)) as [number, number, number];
  }

  /** Pixel of a cell centre; undefined when it is out of the picture. */
  pixel(cell: number): [number, number] | undefined {
    const { grid } = this.planet;
    const f = this.frame;
    if (!f) return [(grid.lon[cell]! / (2 * Math.PI) + 0.5) * this.w, (0.5 - grid.lat[cell]! / Math.PI) * this.h];
    const p = [grid.x[cell]!, grid.y[cell]!, grid.z[cell]!];
    const dot = (a: number[]): number => a[0]! * p[0]! + a[1]! * p[1]! + a[2]! * p[2]!;
    const m = dot(f.c);
    if (m < 0) return undefined;
    const k = Math.sqrt(2 / (1 + m)) * this.scale * grid.radiusKm;
    const q: [number, number] = [this.w / 2 + dot(f.e) * k, this.h / 2 - dot(f.n) * k];
    const slack = 60 * this.scale + 40;
    return q[0] < -slack || q[1] < -slack || q[0] > this.w + slack || q[1] > this.h + slack ? undefined : q;
  }

  private each(paint: (p: number, value: (f: ArrayLike<number>) => number, mix: (c: (cell: number) => Rgb) => Rgb, nearest: number) => Rgb): Raster {
    const r = new Raster(this.w, this.h);
    const { cells, weights } = this;
    for (let p = 0; p < this.w * this.h; p++) {
      const q = p * 3;
      const a = cells[q]!;
      const b = cells[q + 1]!;
      const c = cells[q + 2]!;
      const wa = weights[q]!;
      const wb = weights[q + 1]!;
      const wc = weights[q + 2]!;
      const col = paint(
        p,
        (f) => f[a]! * wa + f[b]! * wb + f[c]! * wc,
        (f) => {
          const x = f(a);
          const y = f(b);
          const z = f(c);
          return [x[0] * wa + y[0] * wb + z[0] * wc, x[1] * wa + y[1] * wb + z[1] * wc, x[2] * wa + y[2] * wb + z[2] * wc];
        },
        a,
      );
      r.data[p * 4] = col[0];
      r.data[p * 4 + 1] = col[1];
      r.data[p * 4 + 2] = col[2];
    }
    return r;
  }

  /** Biome tints, sea depth, hillshade and rivers. */
  terrain(tint?: (cell: number) => Rgb): Raster {
    const { planet } = this;
    const { grid, elevation, biome, land } = planet;
    const { ge, gn } = shading(planet);
    const lake = Float32Array.from(biome, (b) => (BIOMES[b] === 'lake' ? 1 : 0));
    const colour = tint ?? ((i: number): Rgb => BIOME_TINT[BIOMES[land[i] && BIOMES[biome[i]!] !== 'lake' ? biome[i]! : biome[landNear(planet, i)]!]!]);
    const tints: Rgb[] = [];
    for (let i = 0; i < grid.count; i++) tints.push(colour(i));
    const r = this.each((_p, value, mix) => {
      const h = value(elevation);
      if (value(this.shore) < 0) {
        const ice = value(Float32Array_ice(planet));
        const t = Math.min(1, Math.sqrt(Math.max(0, -h) / 5200));
        const sea: Rgb = [168 - 88 * t, 192 - 84 * t, 203 - 62 * t];
        return ice > 0.5 ? [232, 238, 243] : sea;
      }
      if (value(lake) > 0.5) return BIOME_TINT.lake;
      const e = value(ge);
      const n = value(gn);
      // Light from the north-west.
      const s = 1 + clampTo((-e * 0.7 + n * 0.7) * -0.028, -0.34, 0.3);
      const c = mix((i) => tints[i]!);
      const high = Math.min(1, Math.max(0, (h - 1800) / 3200)) * 0.45;
      return [0, 1, 2].map((k) => clampTo((c[k]! * (1 - high) + 236 * high) * s, 0, 255)) as Rgb;
    });
    this.rivers(r);
    return r;
  }

  rivers(r: Raster, colour: Colour = [58, 96, 140]): void {
    const { rivers, discharge, downstream } = this.planet;
    const k = Math.sqrt(this.scale * 9.1);
    for (const river of rivers) {
      const cells = river.cells.slice();
      const end = downstream[cells[cells.length - 1]!]!;
      if (end >= 0) cells.push(end);
      const pts = cells.map((c) => this.pixel(c));
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const m = pts[i + 1];
        if (!a || !b) continue;
        if (Math.abs(a[0] - b[0]) > this.w / 2 || (m && Math.abs(m[0] - b[0]) > this.w / 2)) continue;
        const width = clampTo(0.35 + Math.sqrt(discharge[cells[i - 1]!]!) / 34, 0.5, 5) * k;
        // Through the middles of the steps, rounding each bend.
        const s: [number, number] = i === 1 ? a : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const e: [number, number] = m ? [(b[0] + m[0]) / 2, (b[1] + m[1]) / 2] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        let px = s[0];
        let py = s[1];
        for (let t = 1; t <= 6; t++) {
          const u = t / 6;
          const x = (1 - u) * (1 - u) * s[0] + 2 * u * (1 - u) * b[0] + u * u * e[0];
          const y = (1 - u) * (1 - u) * s[1] + 2 * u * (1 - u) * b[1] + u * u * e[1];
          if (m || i === 1) r.line(px, py, x, y, colour, width);
          px = x;
          py = y;
        }
      }
    }
  }

  /** Any per-cell field through a colour ramp; the sea stays pale unless `sea` is set. */
  field(f: ArrayLike<number>, ramp: (v: number) => Rgb, sea = false): Raster {
    return this.each((_p, value) => {
      const c = ramp(value(f));
      if (sea || value(this.shore) >= 0) return c;
      return [228 + (c[0] - 228) * 0.3, 232 + (c[1] - 232) * 0.3, 235 + (c[2] - 235) * 0.3];
    });
  }

  coast(r: Raster, colour: Colour = [40, 50, 60]): void {
    const { shore, cells, weights } = this;
    const at = (x: number, y: number): boolean => {
      const q = (y * this.w + x) * 3;
      return shore[cells[q]!]! * weights[q]! + shore[cells[q + 1]!]! * weights[q + 1]! + shore[cells[q + 2]!]! * weights[q + 2]! >= 0;
    };
    for (let y = 1; y < this.h; y++)
      for (let x = 1; x < this.w; x++) if (at(x, y) !== at(x - 1, y) || at(x, y) !== at(x, y - 1)) r.dot(x, y, colour, 0.8);
  }
}

let iceOf: { p: Planet; f: Float32Array } | undefined;
function Float32Array_ice(p: Planet): Float32Array {
  if (iceOf?.p !== p) iceOf = { p, f: Float32Array.from(p.biome, (b) => (BIOMES[b] === 'ice' ? 1 : 0)) };
  return iceOf.f;
}

function landNear(p: Planet, i: number): number {
  let best = i;
  for (const n of neighbours(p.grid, i)) if (p.land[n] && BIOMES[p.biome[n]!] !== 'lake') best = n;
  return best;
}

const clampTo = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

/** Slope of each cell towards east and north, m per km. */
function shading(p: Planet): { ge: Float32Array; gn: Float32Array } {
  const { grid, elevation } = p;
  const ge = new Float32Array(grid.count);
  const gn = new Float32Array(grid.count);
  for (let i = 0; i < grid.count; i++) {
    const sl = Math.sin(grid.lon[i]!);
    const cl = Math.cos(grid.lon[i]!);
    const sp = Math.sin(grid.lat[i]!);
    const cp = Math.cos(grid.lat[i]!);
    const ns = neighbours(grid, i);
    for (const j of ns) {
      const dx = grid.x[j]! - grid.x[i]!;
      const dy = grid.y[j]! - grid.y[i]!;
      const dz = grid.z[j]! - grid.z[i]!;
      const e = dy * cl - dx * sl;
      const n = dz * cp - (dx * cl + dy * sl) * sp;
      const l = Math.sqrt(e * e + n * n);
      const s = (Math.max(0, elevation[j]!) - Math.max(0, elevation[i]!)) / (l * grid.radiusKm);
      ge[i] = ge[i]! + (2 * s * e) / l / ns.length;
      gn[i] = gn[i]! + (2 * s * n) / l / ns.length;
    }
  }
  return { ge, gn };
}

/** Piecewise linear colour ramp from stops [value, colour]. */
export function rampOf(stops: [number, Rgb][]): (v: number) => Rgb {
  return (v) => {
    if (v <= stops[0]![0]) return stops[0]![1];
    for (let i = 1; i < stops.length; i++) {
      const [hi, b] = stops[i]!;
      if (v > hi) continue;
      const [lo, a] = stops[i - 1]!;
      const t = (v - lo) / (hi - lo);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    return stops[stops.length - 1]![1];
  };
}

const RAIN = rampOf([
  [0, [246, 238, 214]],
  [150, [238, 220, 170]],
  [400, [214, 216, 150]],
  [800, [140, 190, 150]],
  [1500, [72, 146, 168]],
  [2500, [44, 92, 158]],
  [4000, [44, 44, 110]],
]);
const TEMP = rampOf([
  [-30, [120, 110, 170]],
  [-12, [130, 160, 210]],
  [0, [200, 222, 232]],
  [10, [226, 228, 170]],
  [20, [236, 176, 96]],
  [30, [190, 70, 50]],
]);
const SEASON = rampOf([
  [-1, [40, 80, 170]],
  [0, [240, 240, 240]],
  [1, [190, 90, 30]],
]);

function run(args: Args): void {
  const seed = str(args, 'seed', 'tell');
  const freq = num(args, 'freq', 64);
  const width = num(args, 'width', 2000);
  const t0 = performance.now();
  const marks: string[] = [];
  let last = t0;
  const p = makePlanet(seed, { freq }, (e) => {
    const t = performance.now();
    marks.push(`${(t - last).toFixed(0)}`);
    last = t;
    void e;
  });
  console.log(`planet ${seed}: ${(performance.now() - t0).toFixed(0)} ms (${marks.join(' ')})`);
  const out = str(args, 'out', 'out');
  const v = new MapView(p, width);
  v.terrain().save(`${out}/planet-${seed}.png`);
  if (args.climate !== 'false') {
    const w = new Raster(width, width);
    const rain = v.field(p.rain, RAIN, true);
    v.coast(rain);
    const temp = v.field(p.temp, TEMP, true);
    v.coast(temp);
    w.blit(rain, 0, 0);
    w.blit(temp, 0, width / 2);
    w.save(`${out}/planet-${seed}-climate.png`);
    void SEASON;
  }
  void cellAtLatLon;
  void distanceKm;
}

const command: Command = { name: 'planet', summary: 'make a planet, print its statistics and draw its maps', run };
export default command;
