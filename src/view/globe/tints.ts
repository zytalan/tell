/**
 * Which colour lies where in which year. Washes are what a colourist would mix from a dozen pigments: neighbours differ,
 * a family of languages keeps its pigment for six thousand years, its daughters are shades of it.
 */
import type { FilmModel } from '../../worker/queries/atlas.ts';
import type { Terrain } from './terrain.ts';

export type Layer = 'languages' | 'families' | 'states' | 'writing' | 'faiths' | 'population' | 'trade' | 'nothing';

const ROW = 256;
const ROWS = 8;

/** Lightness, strength and hue of the pigments in OKLCH. The last two are earths, for when the others are used up. */
const PIGMENTS: readonly (readonly [number, number, number])[] = [
  [0.6, 0.135, 14], [0.68, 0.13, 52], [0.74, 0.125, 84], [0.63, 0.1, 118], [0.58, 0.1, 152], [0.6, 0.085, 188],
  [0.6, 0.1, 228], [0.54, 0.12, 262], [0.55, 0.12, 298], [0.58, 0.13, 340], [0.55, 0.05, 65], [0.55, 0.035, 240],
];

function srgb(l: number, c: number, hue: number): [number, number, number] {
  const a = c * Math.cos((hue * Math.PI) / 180);
  const b = c * Math.sin((hue * Math.PI) / 180);
  const p = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const q = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const r = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * p - 3.3077115913 * q + 0.2309699292 * r, -1.2684380046 * p + 2.6097574011 * q - 0.3413193965 * r, -0.0041960863 * p - 0.7034186147 * q + 1.707614701 * r];
  return lin.map((x) => Math.round(255 * Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)))) as [number, number, number];
}

/** The entry of a dated list that holds in a year. */
export function at<T extends { from: number }>(list: readonly T[], year: number): T | undefined {
  let out: T | undefined;
  for (const x of list) {
    if (x.from > year) break;
    out = x;
  }
  return out ?? list[0];
}

export class Tints {
  /** The world they were mixed for. */
  readonly film: FilmModel;
  private readonly terrain: Terrain;
  private night = false;
  private readonly familyPigment: Map<number, number>;
  private statePigment: Map<number, number> | undefined;
  /** Place of each language among those of its family, for its shade. */
  private readonly shade: number[] = [];

  constructor(film: FilmModel, terrain: Terrain) {
    this.film = film;
    this.terrain = terrain;
    const family = film.peoples.map((p) => p.family[0]!.id);
    this.familyPigment = this.spread((k, i) => {
      const c = film.comm[k * film.land.length + i]!;
      return c < 0 ? -1 : family[c]!;
    });
    const seen = new Map<number, number>();
    film.peoples.forEach((p, i) => {
      const f = p.family[0]!.id;
      const n = seen.get(f) ?? 0;
      seen.set(f, n + 1);
      this.shade[i] = n;
    });
  }

  setNight(on: boolean): void {
    this.night = on;
  }

  /** The picture that shows a year. After the last one nothing moves any more, but languages fall silent one by one. */
  picture(year: number): number {
    const { film } = this;
    const last = film.comm.length / film.land.length - 1;
    return Math.max(0, Math.min(last, Math.floor(year / film.step)));
  }

  /** Give pigments to labels so that those who are ever neighbours differ: who has most ground chooses first. */
  private spread(label: (picture: number, land: number) => number): Map<number, number> {
    const { film, terrain } = this;
    const { adj, adjStart } = terrain.ground;
    const n = film.land.length;
    const index = new Int32Array(terrain.count).fill(-1);
    film.land.forEach((c, i) => (index[c] = i));
    const size = new Map<number, number>();
    const near = new Map<number, Map<number, number>>();
    const pictures = film.comm.length / n;
    for (let k = 0; k < pictures; k += 5)
      for (let i = 0; i < n; i++) {
        const a = label(k, i);
        if (a < 0) continue;
        size.set(a, (size.get(a) ?? 0) + 1);
        const c = film.land[i]!;
        for (let q = adjStart[c]!; q < adjStart[c + 1]!; q++) {
          const j = index[adj[q]!]!;
          if (j < 0) continue;
          const b = label(k, j);
          if (b < 0 || b === a) continue;
          let m = near.get(a);
          if (!m) near.set(a, (m = new Map()));
          m.set(b, (m.get(b) ?? 0) + 1);
        }
      }
    const out = new Map<number, number>();
    const used = new Array<number>(PIGMENTS.length).fill(0);
    for (const [a] of [...size].sort((p, q) => q[1] - p[1] || p[0] - q[0])) {
      const cost = PIGMENTS.map((x, h) => {
        // Earths are for the few; a pigment in use is taken again only far away.
        let sum = used[h]! * 0.5 + (x[1] < 0.06 ? 14 : 0);
        for (const [b, m] of near.get(a) ?? []) {
          const other = out.get(b);
          if (other === undefined) continue;
          const apart = Math.abs(PIGMENTS[other]![2] - x[2]);
          const d = Math.min(apart, 360 - apart);
          if (other === h) sum += 40 * m;
          else if (d < 40) sum += 3 * m;
        }
        return sum;
      });
      const h = cost.indexOf(Math.min(...cost));
      out.set(a, h);
      used[h]!++;
    }
    return out;
  }

  private states(): Map<number, number> {
    const { film } = this;
    return (this.statePigment ??= this.spread((k, i) => film.polity[k * film.land.length + i]!));
  }

  private mix(pigment: number, dl = 0, dh = 0): [number, number, number] {
    const [l, c, h] = PIGMENTS[pigment % PIGMENTS.length]!;
    return this.night ? srgb(l + 0.06 + dl, c * 0.9, h + dh) : srgb(l + dl, c, h + dh);
  }

  /** The colour in which the name or the key of a label is shown: `shown` darker than its wash, so that it can be read. */
  swatch(layer: Layer, label: number): [number, number, number] {
    switch (layer) {
      case 'families':
        return this.mix(this.familyPigment.get(label) ?? 10);
      case 'languages':
        return this.tongue(label, this.film.peoples[label]?.family[0]?.id ?? -1);
      case 'states':
        return this.mix(this.states().get(label) ?? 10, ((label * 0.382) % 1) * 0.08 - 0.04);
      case 'writing':
        return this.mix([0, 7, 2, 4, 8, 5, 1, 9, 3, 6][label % 10]!);
      case 'faiths':
        return this.mix((label * 7) % PIGMENTS.length, ((label * 0.382) % 1) * 0.12 - 0.06);
      case 'population':
        return this.mix(0, 0.16 - 0.075 * label);
      default:
        return [0, 0, 0];
    }
  }

  /** The language of a people: the pigment of the family it belongs to, in the shade of the people that speaks it. */
  tongue(people: number, family: number): [number, number, number] {
    const n = this.shade[people] ?? 0;
    return this.mix(this.familyPigment.get(family) ?? 10, ((n * 0.382) % 1) * 0.15 - 0.075, ((n * 0.618) % 1) * 30 - 15);
  }

  /** Colours for all labels of a layer, and the groups inside which borders are fine. */
  table(layer: Layer, year: number): { rgba: Uint8Array; group: Int16Array } {
    const rgba = new Uint8Array(ROW * ROWS * 4);
    const group = new Int16Array(ROW * ROWS);
    const { film } = this;
    const count = layer === 'languages' || layer === 'families' ? film.peoples.length : layer === 'states' ? film.states.length : layer === 'faiths' ? film.gods.length : layer === 'writing' ? 64 : layer === 'population' ? 6 : 0;
    for (let i = 0; i < Math.min(count, group.length); i++) {
      const [r, g, b] = this.swatch(layer, i);
      rgba.set([r, g, b, layer === 'population' ? [0, 60, 105, 150, 195, 240][i]! : 255], i * 4);
      group[i] = layer === 'languages' ? at(film.peoples[i]!.family, year)!.id : i;
    }
    return { rgba, group };
  }

  /** For every cell the label it is coloured by and the state that rules it, -1 for none; in rows of 256 cells. */
  labels(layer: Layer, year: number, into?: Int16Array): Int16Array {
    const { film, terrain } = this;
    const rows = Math.ceil(terrain.count / ROW);
    const out = into ?? new Int16Array(ROW * rows * 2);
    out.fill(-1);
    const n = film.land.length;
    const k = this.picture(year) * n;
    const gone = year >= film.end;
    const of = this.labeller(layer, year);
    for (let i = 0; i < n; i++) {
      const c = film.land[i]! * 2;
      out[c] = of(film.comm[k + i]!, film.polity[k + i]!, film.pop[k + i]!);
      out[c + 1] = gone ? -1 : film.polity[k + i]!;
    }
    // The coast runs through the middle between land and water: what lies on this side of it belongs to the people inland.
    const { adj, adjStart } = terrain.ground;
    for (const w of this.shallows)
      for (const side of [0, 1]) {
        let best = -1;
        let most = 0;
        for (let a = adjStart[w]!; a < adjStart[w + 1]!; a++) {
          const l = out[adj[a]! * 2 + side]!;
          if (l < 0 || terrain.shore[adj[a]!]! <= 0) continue;
          let same = 0;
          for (let b = adjStart[w]!; b < adjStart[w + 1]!; b++) if (terrain.shore[adj[b]!]! > 0 && out[adj[b]! * 2 + side] === l) same++;
          if (same > most) [most, best] = [same, l];
        }
        out[w * 2 + side] = best;
      }
    return out;
  }

  /** Cells of water that touch land. */
  private get shallows(): number[] {
    if (!this.edge) {
      const { shore, count, ground } = this.terrain;
      this.edge = [];
      for (let c = 0; c < count; c++) {
        if (shore[c]! > 0) continue;
        for (let a = ground.adjStart[c]!; a < ground.adjStart[c + 1]!; a++)
          if (shore[ground.adj[a]!]! > 0) {
            this.edge.push(c);
            break;
          }
      }
    }
    return this.edge;
  }
  private edge: number[] | undefined;

  private labeller(layer: Layer, year: number): (comm: number, polity: number, pop: number) => number {
    const { film } = this;
    const speaks = film.peoples.map((p) => p.silent >= year);
    switch (layer) {
      case 'languages':
        return (c) => (c >= 0 && speaks[c] ? c : -1);
      case 'families': {
        const f = film.peoples.map((p) => at(p.family, year)!.id);
        return (c) => (c >= 0 && speaks[c] ? f[c]! : -1);
      }
      case 'states':
        return year >= film.end ? () => -1 : (_, p) => p;
      case 'writing': {
        const w = film.states.map((s) => s.writing.find((x) => x.from <= year && year < Math.max(x.to, x.from + 1))?.id ?? -1);
        return year >= film.end ? () => -1 : (_, p) => (p < 0 ? -1 : w[p]!);
      }
      case 'faiths': {
        const g = film.peoples.map((p) => at(p.faith, year)?.id ?? -1);
        return (c) => (c >= 0 && speaks[c] ? g[c]! : -1);
      }
      case 'population':
        // Classes of density: under 30, 100, 300, 1 000, 3 000 to a cell, and more. The film counts in tens.
        return (c, _, p) => (c < 0 || p === 0 || !speaks[c] ? -1 : p < 3 ? 0 : p < 10 ? 1 : p < 30 ? 2 : p < 100 ? 3 : p < 300 ? 4 : 5);
      default:
        return () => -1;
    }
  }
}
