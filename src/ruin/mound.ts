/**
 * How the mound grew and what became of it. Strata are laid down one after the other on the squares of the plan, each by its
 * cause: people living, a town burning, a river in flood. Then nobody lives there any more, and rain, wind and the river
 * have two thousand years.
 *
 * Strata are numbered from the top, as an excavator meets them, so growing means going from the last index to the first.
 */
import { clamp, clamp01, dexp, ramp, Rng } from '../kernel/index.ts';
import type { Chronicle } from '../history/query.ts';
import type { EventId, HEvent, Settlement } from '../history/types.ts';
import { countryOf, type Country } from './country.ts';
import { drawPlan, groundOf, jitter, outward, placesOf, roadsOf, squaresFor, SQUARE_HA, type Ground, type Place } from './plan.ts';
import type { Cause, Cut, Fabric, QuarterKind, Site, Square, Stratum } from './types.ts';
import type { Potters } from './wares.ts';

/** Metres that a century of dense life adds; metres of debris when a house comes down; years between two rebuildings of a town. */
const RATE: Record<Fabric, number> = { brick: 0.82, daub: 0.45, stone: 0.36, timber: 0.13 };
const DEBRIS: Record<Fabric, number> = { brick: 0.95, daub: 0.4, stone: 0.6, timber: 0.12 };
const LEVEL: Record<Fabric, number> = { brick: 105, daub: 120, stone: 140, timber: 150 };
/** The steepest step from one square to the next that stands for two thousand years, in metres on 20. */
const STEEP: Record<Fabric, number> = { brick: 7.5, daub: 7, stone: 9, timber: 5 };
/** How far one digs into the untouched ground before one believes it, in metres. It lies under every square. */
export const VIRGIN = 0.4;
/** How gladly a house burns when nobody helps. */
const TINDER: Record<Fabric, number> = { brick: 0.35, daub: 0.9, stone: 0.3, timber: 1 };

/** Something that left a mark of its own between two stretches of life. */
interface Blow {
  year: number;
  cause: Cause;
  event?: EventId;
  /** 0..1. */
  force: number;
  burned: boolean;
}

export interface Mound {
  site: Site;
  town: Settlement;
  country: Country;
  ground: Ground;
  places: Place[];
  /** Share of each layer that was lost again after the end, strata x squares. */
  gone: Float32Array;
  /** Squares the river has taken. */
  bitten: Uint8Array;
  /** Most squares the town ever had. */
  most: number;
  peopleIn(year: number): number;
  /** The stratum in which something lost in a year came to lie; `event` asks for the layer of that event. */
  stratumOf(year: number, event?: EventId): number;
  /** Squares of a kind in a stratum, those of the middle first. */
  squaresOf(stratum: number, ...kinds: QuarterKind[]): Square[];
  cuts(q: Square): Cut[];
  /** The square where a family lives, the same for as long as houses stand there. */
  homeOf(family: string, stratum: number): Square | undefined;
  /** Chance that hangs on the town and on who or what is asked about. */
  rngOf(...key: (string | number)[]): Rng;
}

export function makeMound(ch: Chronicle, potters: Potters, id: number, rng: Rng): Mound {
  const t = ch.town(id);
  const { endYear, presentYear } = ch.history.options;
  // Where people outlived the old world the place emptied within a few generations.
  const left = t.abandoned >= 0 ? t.abandoned : endYear + rng.fork('last').between(15, 140);
  const peopleIn = (year: number): number => {
    if (year < t.founded || year >= left) return 0;
    if (t.abandoned >= 0 || year <= endYear) return ch.populationOf(id, Math.min(year, endYear));
    return (ch.populationOf(id, endYear) * (left - year)) / Math.max(1, left - endYear);
  };
  const bricks = ch.history.techs.some((x) => x.tech === 'brick' && x.year < left && t.people.some((p) => p.comm === x.comm));
  const country = countryOf(ch.planet, t, bricks, presentYear - left);
  const { fabric } = country;
  const mostPeople = t.population.reduce((a, b) => Math.max(a, b), 60);
  const ground = groundOf(t, country, mostPeople, rng);
  const { w, h, rank } = ground;
  const n = w * h;
  const most = squaresFor(fabric, mostPeople);

  const blows = blowsOf(ch, t, fabric, peopleIn, left, rng);
  const strata = strataOf(ch, t, fabric, blows, peopleIn, left, presentYear, country, rng);
  let S = strata.length;
  const roads = roadsOf(ch, t);
  const places = placesOf(t, country, ground, peopleIn, left, rng);
  const plan = drawPlan(t, country, ground, places, strata.map((s) => ({ from: s.from, to: s.to, built: s.kind === 'occupation' || s.kind === 'destruction' || s.kind === 'flood' || s.kind === 'ashfall' ? s.from < left : s.kind === 'abandonment' })), peopleIn, left, roads, rng);

  let thickness = new Float32Array(S * n);
  let ash = new Float32Array(S * n);
  const z = Float32Array.from(ground.height);
  const quarterAt = (s: number, q: Square): QuarterKind | undefined => {
    const k = plan.squares[s * n + q]!;
    return k < 0 ? undefined : plan.quarters[k]!.kind;
  };

  for (let s = S - 1; s >= 0; s--) {
    const x = strata[s]!;
    const base = s * n;
    const r = rng.fork('stratum', x.from, x.to, x.cause);
    const seed = 40 + x.from * 0.37 + (x.event ?? 0) * 0.011;
    switch (x.kind) {
      case 'natural':
        break;
      case 'occupation': {
        const years = x.to - x.from;
        const counts: number[] = [];
        for (let y = x.from; y <= x.to; y += Math.max(5, Math.floor(years / 8))) counts.push(squaresFor(fabric, peopleIn(y)));
        const lo = Math.min(...counts);
        const hi = Math.max(...counts);
        const fresh = new Map<Square, number>();
        for (const p of places) for (const span of p.spans) if (span.from >= x.from && span.from < x.to && (p.kind === 'temple' || p.kind === 'palace')) for (const q of p.squares) fresh.set(q, (p.kind === 'temple' ? 0.9 : 0.7) * (fabric === 'brick' ? 1.1 : fabric === 'timber' ? 0.35 : 0.6));
        for (let q = 0; q < n; q++) {
          const kind = quarterAt(s, q);
          if (!kind) continue;
          const share = rank[q]! < lo ? 1 : rank[q]! >= hi ? 0 : (hi - rank[q]!) / Math.max(1, hi - lo);
          const uneven = 0.75 + 0.45 * jitter(ground, q, seed);
          let rate = RATE[fabric] * (1.12 - 0.5 * outward(ground, q, most));
          switch (kind) {
            case 'dump':
              rate = 0.35 + 0.35 * RATE[fabric];
              break;
            case 'cemetery':
              rate = 0.06;
              break;
            case 'wall':
            case 'gate':
              rate *= 0.8;
              break;
            case 'street':
            case 'open':
            case 'market':
              rate *= share * 0.85;
              break;
            case 'harbour':
              rate *= 0.6;
              break;
            default:
              rate *= Math.max(share, kind === 'houses' ? 0 : 0.7);
          }
          thickness[base + q] = (rate * years * uneven) / 100 + (fresh.get(q) ?? 0) * (0.8 + 0.4 * jitter(ground, q, seed + 3));
        }
        level(s, years);
        break;
      }
      case 'destruction':
        blow(x, s, r, seed);
        break;
      case 'flood': {
        if (x.from >= left) break;
        const force = blows.find((b) => b.event === x.event)!.force;
        const level = 0.7 + force * (1.6 + 2.6 * country.river);
        for (let q = 0; q < n; q++) {
          if (ground.water[q] || ground.bank[q]! < 0) continue;
          const under = level - z[q]!;
          if (under > 0) thickness[base + q] = Math.min(0.9, 0.06 + 0.24 * under * (0.8 + 0.5 * jitter(ground, q, seed)));
        }
        break;
      }
      case 'ashfall': {
        const force = blows.find((b) => b.event === x.event)!.force;
        for (let q = 0; q < n; q++) if (!ground.water[q] && ground.bank[q]! >= 0) thickness[base + q] = force * (0.8 + 0.3 * jitter(ground, q, seed));
        break;
      }
      default:
        break;
    }
    for (let q = 0; q < n; q++) z[q] = z[q]! + thickness[base + q]!;
  }

  /** What falls from high houses raises the lanes below them, and whoever builds in a hollow fills it first. */
  function level(s: number, years: number): void {
    const base = s * n;
    const share = clamp(years / 160, 0.15, 0.6);
    const up = new Float32Array(n);
    for (let q = 0; q < n; q++) up[q] = z[q]! + thickness[base + q]!;
    for (let q = 0; q < n; q++) {
      const d = thickness[base + q]!;
      const kind = quarterAt(s, q);
      if (d <= 0 || kind === 'cemetery' || kind === 'dump') continue;
      const x = q % w;
      const y = Math.floor(q / w);
      let sum = 0;
      let count = 0;
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const p = (y + j) * w + x + k;
          if (x + k < 0 || x + k >= w || y + j < 0 || y + j >= h || thickness[base + p]! <= 0) continue;
          sum += up[p]!;
          count++;
        }
      thickness[base + q] = clamp(d + share * (sum / count - up[q]!), 0.35 * d, d + 1.5);
    }
  }

  /** The work of an hour or a night. */
  function blow(x: Stratum, s: number, r: Rng, seed: number): void {
    const base = s * n;
    const b = blows.find((y) => y.year === x.from && y.cause === x.cause && y.event === x.event)!;
    const hit = new Map<Square, 'burned' | 'fallen' | 'robbed' | 'spared'>();
    for (const p of places) {
      const what = p.work?.history.filter((y) => y.year === x.from).map((y) => y.what);
      if (!p.spans.some((y) => y.from < x.from && x.from <= y.to)) continue;
      for (const q of p.squares) hit.set(q, what?.includes('burned') ? 'burned' : what?.includes('demolished') || what?.includes('collapsed') ? 'fallen' : what?.includes('robbed') ? 'robbed' : 'spared');
    }
    const debris = DEBRIS[fabric];
    if (x.cause === 'fire') {
      // One roof caught and the wind did the rest.
      const houses: Square[] = [];
      for (let q = 0; q < n; q++) if (quarterAt(s, q) === 'houses' || quarterAt(s, q) === 'workshops') houses.push(q);
      if (houses.length === 0) return;
      const start = houses[r.int(houses.length)]!;
      const reach = 0.9 + 2.4 * b.force;
      for (let q = 0; q < n; q++) {
        const kind = quarterAt(s, q);
        if (kind !== 'houses' && kind !== 'workshops' && kind !== 'merchants') continue;
        const dx = (q % w) - (start % w) - country.wind[0] * reach * 0.4;
        const dy = Math.floor(q / w) - Math.floor(start / w) - country.wind[1] * reach * 0.4;
        if (Math.sqrt(dx * dx + dy * dy) > reach * (1 + 0.35 * jitter(ground, q, seed, 1.6))) continue;
        thickness[base + q] = debris * (0.65 + 0.3 * jitter(ground, q, seed));
        ash[base + q] = 0.8 + 0.2 * jitter(ground, q, seed + 1);
      }
      return;
    }
    const share = x.cause === 'quake' ? 0.2 + 0.75 * b.force : b.burned ? (x.cause === 'raid' ? 0.12 + 0.35 * b.force : 0.45 + 0.5 * b.force) : 0.04 + 0.08 * b.force;
    const mid = 1 - 2 * share;
    for (let q = 0; q < n; q++) {
      const kind = quarterAt(s, q);
      if (!kind || kind === 'cemetery' || kind === 'dump') continue;
      const fate = hit.get(q);
      const field = jitter(ground, q, seed, 5.5) * 0.75 + jitter(ground, q, seed + 9, 1.8) * 0.25;
      const struck = fate ? fate === 'burned' || fate === 'fallen' : field * 1.6 > mid;
      if (x.cause === 'quake') {
        if (!struck) continue;
        thickness[base + q] = debris * (0.45 + 0.5 * b.force) * (0.85 + 0.35 * field) * (kind === 'street' || kind === 'open' || kind === 'market' ? 0.4 : 1);
        // Hearths under fallen roofs.
        if (r.fork('hearth', q).chance(0.07 * TINDER[fabric])) ash[base + q] = 0.35 + 0.3 * r.fork('hearth', q, 1).float();
        continue;
      }
      if (b.burned && struck && kind !== 'open') {
        const open = kind === 'street' || kind === 'market' || kind === 'harbour';
        thickness[base + q] = debris * (open ? 0.3 : 0.9 + 0.35 * field);
        ash[base + q] = open ? 0.35 : clamp(0.75 + 0.35 * field, 0.3, 1);
      } else if (fate === 'fallen' || (kind === 'gate' && x.cause === 'sack')) thickness[base + q] = debris * 0.45 * (0.9 + 0.3 * field);
      else if (fate === 'robbed') thickness[base + q] = debris * 0.12;
      else if (!b.burned && struck) thickness[base + q] = debris * 0.18;
      if (kind === 'gate' && b.burned) ash[base + q] = Math.max(ash[base + q]!, 0.6);
    }
  }

  // ---- After the end ----
  let gone = new Float32Array(S * n);
  const bitten = new Uint8Array(n);
  const find = (kind: Stratum['kind'], cause?: Cause): number => strata.findIndex((s) => s.kind === kind && (!cause || s.cause === cause) && s.from >= left);
  const decay = find('abandonment');
  const lastLife = strata.findIndex((s) => s.kind === 'occupation');
  for (let q = 0; q < n; q++) {
    const kind = lastLife >= 0 ? quarterAt(lastLife, q) : undefined;
    if (!kind || kind === 'cemetery' || kind === 'dump' || kind === 'open' || kind === 'street') continue;
    const t0 = DEBRIS[fabric] * (kind === 'wall' || kind === 'palace' || kind === 'temple' ? 1.1 : 0.65) * (0.8 + 0.5 * jitter(ground, q, 71));
    thickness[decay * n + q] = t0;
    z[q] = z[q]! + t0;
  }
  const wash = find('drift');
  weatherAway();
  bite();
  cover();
  const site = finish();

  /** Rain and wind take from what stands out and lay it at its foot. */
  function weatherAway(): void {
    // A cliff of earth does not stand: it slumps until the slope holds.
    const slump = new Float32Array(n);
    const now = Float32Array.from(z);
    for (let turn = 0; turn < 14; turn++) {
      let moved = false;
      for (let q = 0; q < n; q++) {
        if (now[q]! - ground.height[q]! < 1) continue;
        const x = q % w;
        const y = Math.floor(q / w);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
          const p = (y + dy) * w + x + dx;
          const over = Math.min(now[q]! - now[p]! - STEEP[fabric], now[q]! - ground.height[q]! - 0.5);
          if (over <= 0.1) continue;
          now[q] = now[q]! - over * 0.5;
          now[p] = now[p]! + over * 0.4;
          slump[q] = slump[q]! + over * 0.5;
          moved = true;
        }
      }
      if (!moved) break;
    }
    const soft: Record<Fabric, number> = { brick: 1, daub: 0.85, stone: 0.22, timber: 0.5 };
    const lost = new Float32Array(n);
    for (let q = 0; q < n; q++) {
      let sum = 0;
      for (let s = 0; s < S; s++) sum += thickness[s * n + q]!;
      if (sum <= 0.02) continue;
      const x = q % w;
      const y = Math.floor(q / w);
      let drop = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const p = (y + dy) * w + x + dx;
        if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
        drop = Math.max(drop, z[q]! - z[p]!);
      }
      const want = country.erosion * soft[fabric] * clamp(0.3 + 0.55 * drop + 0.35 * jitter(ground, q, 83), 0.05, 2.2);
      let take = Math.min(want + slump[q]!, 0.9 * sum);
      lost[q] = take;
      for (let s = decay; s < S && take > 0; s++) {
        const k = s * n + q;
        const d = Math.min(take, thickness[k]!);
        if (d <= 0) continue;
        gone[k] = d / thickness[k]!;
        thickness[k] = thickness[k]! - d;
        take -= d;
      }
    }
    // Half of it has gone with the rivers and the wind, the rest lies at the foot of the slope.
    for (let q = 0; q < n; q++) {
      if (ground.water[q] || ground.bank[q]! < 0) continue;
      const x = q % w;
      const y = Math.floor(q / w);
      let sum = 0;
      for (let j = -2; j <= 2; j++)
        for (let k = -2; k <= 2; k++) {
          if (x + k < 0 || x + k >= w || y + j < 0 || y + j >= h) continue;
          const p = (y + j) * w + x + k;
          if (z[p]! > z[q]! + 0.4) sum += lost[p]!;
        }
      if (sum > 0.05) thickness[wash * n + q] = Math.min(1.8, sum * 0.09);
    }
  }

  /** The river moves its bed, and where the town stood in its way the town went. */
  function bite(): void {
    if (country.water !== 'river') return;
    const r = rng.fork('river');
    if (!r.chance(0.15 + 0.5 * country.river)) return;
    const deep = r.range(1.2, 2.5 + 0.17 * Math.sqrt(most) * (0.4 + country.river));
    for (let q = 0; q < n; q++) {
      const s = ground.bank[q]!;
      if (ground.water[q] || s < 0 || s > deep * (1 + 0.45 * jitter(ground, q, 91, 6))) continue;
      bitten[q] = 1;
      for (let k = 0; k < S; k++) {
        if (thickness[k * n + q]! > 0) gone[k * n + q] = 1;
        thickness[k * n + q] = 0;
      }
    }
  }

  /** Silt from the river over the low ground, dunes, and the turf on top. */
  function cover(): void {
    const mud = find('flood', 'river');
    const top = new Float32Array(n);
    for (let q = 0; q < n; q++) {
      let sum = ground.height[q]!;
      for (let s = 0; s < S; s++) sum += thickness[s * n + q]!;
      top[q] = sum;
    }
    for (let q = 0; q < n; q++) {
      if (ground.water[q] || ground.bank[q]! < 0) continue;
      if (mud >= 0) {
        const under = country.silt + 0.5 - top[q]!;
        if (under > 0) thickness[mud * n + q] = under;
      }
      if (country.sand > 0) {
        // Dunes lie in the lee and fill what is low first.
        const lee = ((q % w) - w / 2) * country.wind[0] + (Math.floor(q / w) - h / 2) * country.wind[1];
        thickness[wash * n + q] = thickness[wash * n + q]! + country.sand * clamp(0.75 + 0.7 * jitter(ground, q, 97, 7) + lee / w - 0.12 * (top[q]! - 1.5), 0, 2.4);
      }
      thickness[q] = (country.forest ? 0.32 : country.biome === 'desert' ? 0.04 : 0.2) * (0.8 + 0.4 * jitter(ground, q, 101));
    }
  }

  /** A stratum of which the river or the rain has left nothing at all is unknown to everybody. */
  function forget(): void {
    const stay = strata.flatMap((x, s) => {
      if (x.kind === 'natural') return [s];
      for (let q = 0; q < n; q++) if (thickness[s * n + q]! >= 0.01) return [s];
      return [];
    });
    if (stay.length === S) return;
    const pack = <A extends Float32Array | Int16Array>(from: A, to: A): A => {
      stay.forEach((s, k) => to.set(from.subarray(s * n, (s + 1) * n), k * n));
      return to;
    };
    thickness = pack(thickness, new Float32Array(stay.length * n));
    ash = pack(ash, new Float32Array(stay.length * n));
    gone = pack(gone, new Float32Array(stay.length * n));
    plan.squares = pack(plan.squares, new Int16Array(stay.length * n));
    strata.splice(0, S, ...stay.map((s) => strata[s]!));
    S = stay.length;
  }

  function finish(): Site {
    const cultural = (s: Stratum): boolean => s.kind === 'occupation' || s.kind === 'destruction' || s.kind === 'abandonment';
    let height = 0;
    let area = 0;
    let buried = 0;
    let drowned = 0;
    let taken = 0;
    let inside = 0;
    const rise = country.water === 'sea' ? seaRise(ch, country, t) : -99;
    const mud = find('flood', 'river');
    for (let q = 0; q < n; q++) {
      let own = 0;
      let all = 0;
      let once = 0;
      for (let s = 0; s < S; s++) {
        const d = thickness[s * n + q]!;
        all += d;
        if (cultural(strata[s]!)) {
          own += d;
          if (d > 0 || gone[s * n + q]! > 0) once = 1;
        }
      }
      if (once && rank[q]! < most * 1.05) {
        inside++;
        if (bitten[q]) taken++;
      }
      if (own < 0.08) continue;
      area += SQUARE_HA;
      height = Math.max(height, all);
      if ((country.sand > 0 && thickness[wash * n + q]! > 0.7) || (mud >= 0 && thickness[mud * n + q]! > 0.3)) buried++;
      if (country.water === 'sea' && ground.height[q]! + 1.2 < rise) drowned++;
    }
    const squares = Math.max(1, area / SQUARE_HA);
    forget();
    const last = ch.history.communities[ch.history.last]!;
    const state: Site['state'] =
      drowned > 0.6 * squares
        ? 'under-sea'
        : last.origin === t.cell && most > 20
          ? 'under-town'
          : taken > 0.45 * Math.max(1, inside)
            ? 'eroded'
            : buried > 0.75 * squares
              ? country.sand > 0
                ? 'under-sand'
                : 'under-silt'
              : country.forest
                ? 'in-forest'
                : height >= 2.4
                  ? 'mound'
                  : 'ruins';
    const list: Stratum[] = strata.map((s, k) => {
      if (s.kind === 'natural') return { ...s, index: k, thickness: VIRGIN, squares: n, ash: 0 };
      let sum = 0;
      let count = 0;
      let burnt = 0;
      for (let q = 0; q < n; q++) {
        const d = thickness[k * n + q]!;
        if (d < 0.01) continue;
        sum += d;
        count++;
        if (ash[k * n + q]! > 0.25) burnt++;
      }
      return { ...s, index: k, thickness: count ? sum / count : 0, squares: count, ash: count ? burnt / count : 0 };
    });
    pottery(potters, t, list);
    const site: Site = { id, settlement: id, cell: t.cell, state, height, area, fabric, left, strata: list, plan, thickness, ash, ground: ground.height, surface: { periods: [], wares: [], glyphs: false } };
    survey(site, rng);
    return site;
  }

  const lists = new Map<string, Square[]>();
  const holes = new Map<Square, Cut[]>();
  const homes = new Map<string, Square | undefined>();
  const squaresOf = (stratum: number, ...kinds: QuarterKind[]): Square[] => {
    const key = `${stratum}/${kinds.join()}`;
    let out = lists.get(key);
    if (!out) {
      out = [];
      for (let q = 0; q < n; q++) {
        const k = quarterAt(stratum, q);
        if (k && kinds.includes(k)) out.push(q);
      }
      out.sort((a, b) => rank[a]! - rank[b]!);
      lists.set(key, out);
    }
    return out;
  };
  return {
    site,
    town: t,
    country,
    ground,
    places,
    gone,
    bitten,
    most,
    peopleIn,
    stratumOf(year, event) {
      if (event !== undefined) {
        const k = strata.findIndex((s) => s.event === event && s.kind !== 'natural');
        if (k >= 0) return k;
      }
      let best = -1;
      for (let k = 0; k < S; k++) if (strata[k]!.kind === 'occupation' && strata[k]!.from <= year && (best < 0 || strata[k]!.from > strata[best]!.from)) best = k;
      return best < 0 ? strata.findLastIndex((s) => s.kind === 'occupation') : best;
    },
    squaresOf,
    homeOf(family, stratum) {
      const key = `${stratum}/${family}`;
      if (homes.has(key)) return homes.get(key);
      // Every square has a claim on the family that does not change when others come and go. Who can write lives near the middle.
      const seed = rng.fork('home', family).u32();
      const list = squaresOf(stratum, 'houses');
      let best: Square | undefined;
      let most = -1;
      list.forEach((q, i) => {
        const claim = mix(seed, q) * (1.25 - (0.7 * i) / list.length);
        if (claim > most) [best, most] = [q, claim];
      });
      homes.set(key, best);
      return best;
    },
    rngOf: (...key) => rng.fork(...key),
    cuts(q) {
      let out = holes.get(q);
      if (!out) holes.set(q, (out = bitten[q] ? [] : cutsOf(site, gone, q, country, rng)));
      return out;
    },
  };
}

/** A number in [0, 1) that belongs to two integers. */
function mix(a: number, b: number): number {
  let x = Math.imul(a ^ Math.imul(b + 1, 0x9e3779b1), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

/** How far the sea stands above where it stood when the last towns were given up: the sea of the whole world, and here the land that sank. */
function seaRise(ch: Chronicle, country: Country, t: Settlement): number {
  const world = Rng.of(ch.planet.seed, 'ruin', 'sea').range(-1.2, 2.8);
  // Coasts that quake go down by jerks.
  const shaken = ch.planet.seismic[t.cell]! * Rng.of(ch.planet.seed, 'ruin', 'sinking', t.cell).float() * 5;
  return world + (country.water === 'sea' ? shaken : 0);
}

function blowsOf(ch: Chronicle, t: Settlement, fabric: Fabric, peopleIn: (year: number) => number, left: number, rng: Rng): Blow[] {
  const out: Blow[] = [];
  const burnedIn = (year: number): boolean => t.works.some((x) => x.history.some((y) => y.year === year && y.what === 'burned'));
  const add = (e: HEvent, cause: Cause, force: number, burned = false): void => {
    if (e.year > t.founded && e.year <= left) out.push({ year: e.year, cause, event: e.id, force: clamp01(force), burned });
  };
  for (const e of ch.eventsOfTown(t.id)) {
    switch (e.t) {
      case 'sack':
        if (e.settlement === t.id) add(e, 'sack', 0.35 + (2.2 * e.dead) / Math.max(200, peopleIn(e.year - 1)), e.burned);
        break;
      case 'raid':
        // Raiders who burn nothing leave arrowheads and no layer.
        if (e.settlement === t.id && burnedIn(e.year)) add(e, 'raid', 0.3 + 0.5 * rng.fork('raid', e.id).float(), true);
        break;
      case 'quake':
        if (e.settlements.includes(t.id) && e.severity * near(ch, t, e.cell, 260) > 0.22) add(e, 'quake', e.severity * near(ch, t, e.cell, 260));
        break;
      case 'flood':
        if (e.settlements.includes(t.id) && e.severity > 0.25) add(e, 'river', e.severity);
        break;
      case 'eruption': {
        // Ash thins out with the distance, over the towns that history says it reached.
        const deep = 1.1 * e.severity * dexp(-ch.km(t.cell, e.cell) / 75);
        if (e.settlements.includes(t.id) && deep > 0.015) add(e, 'eruption', deep);
        break;
      }
      default:
        break;
    }
  }
  // Fires that nobody lit on purpose: the more roofs, the more often.
  const r = rng.fork('fires');
  for (let c = Math.ceil(t.founded / 100) * 100; c < left; c += 100) {
    const f = r.fork(c);
    const year = c + f.between(0, 99);
    if (!f.chance(0.42 * TINDER[fabric] * ramp(peopleIn(year), 250, 5000))) continue;
    if (year >= left - 3 || out.some((b) => Math.abs(b.year - year) < 12)) continue;
    out.push({ year, cause: 'fire', force: f.float(), burned: true });
  }
  return out.sort((a, b) => a.year - b.year || (a.event ?? -1) - (b.event ?? -1));
}

const near = (ch: Chronicle, t: Settlement, cell: number, km: number): number => clamp01(1.15 - ch.km(t.cell, cell) / (km * 1.6));

const LAYER_OF: Partial<Record<Cause, Stratum['kind']>> = { sack: 'destruction', raid: 'destruction', fire: 'destruction', quake: 'destruction', river: 'flood', eruption: 'ashfall' };

/** The strata of the whole site, top to bottom. */
function strataOf(ch: Chronicle, t: Settlement, fabric: Fabric, blows: readonly Blow[], peopleIn: (year: number) => number, left: number, now: number, country: Country, rng: Rng): Stratum[] {
  const make = (kind: Stratum['kind'], cause: Cause, from: number, to: number, event?: EventId): Stratum => {
    const middle = from === to ? from - 1 : Math.floor((from + to) / 2);
    const lived = middle < left;
    return { index: 0, kind, cause, from, to, thickness: 0, squares: 0, people: lived ? ch.peopleOf(t.id, middle) : -1, polity: lived ? ch.stateOf(t.id, middle) : -1, ash: 0, wares: [], ...(event !== undefined ? { event } : {}) };
  };
  const up: Stratum[] = [make('natural', 'ground', t.founded, t.founded)];
  up[0]!.people = -1;
  up[0]!.polity = -1;
  const changes = new Set(t.people.slice(1).map((p) => p.from));
  const live = (from: number, to: number): void => {
    // Levels: every few generations the houses were due, and a new people builds in its own way.
    let at = from;
    const stops = [...changes].filter((y) => y > from + 15 && y < to - 15).sort((a, b) => a - b);
    for (const stop of [...stops, to]) {
      const span = stop - at;
      const small = peopleIn(Math.floor((at + stop) / 2)) < 700 ? 1.5 : 1;
      const levels = Math.max(1, Math.round(span / (LEVEL[fabric] * small)));
      const r = rng.fork('levels', at);
      for (let i = 0; i < levels; i++) {
        const end = i === levels - 1 ? stop : Math.round(at + (stop - at) * (1 / (levels - i)) * r.range(0.82, 1.18));
        up.push(make('occupation', 'life', at, end));
        at = end;
      }
      at = stop;
    }
  };
  let at = t.founded;
  for (const b of blows) {
    if (b.year - at >= 8) {
      live(at, b.year);
      at = b.year;
    }
    up.push(make(LAYER_OF[b.cause]!, b.cause, b.year, b.year, b.event));
    at = Math.max(at, b.year);
  }
  if (left - at >= 4 || !up.some((s) => s.kind === 'occupation')) live(at, Math.max(left, at + 1));
  const fallen = Math.min(now - 300, left + rng.fork('fall').between(50, 140));
  up.push(make('abandonment', 'decay', left, fallen));
  if (country.silt > 0) up.push(make('flood', 'river', fallen, now - 200));
  up.push(make('drift', country.sand > 0 ? 'wind' : 'rain', fallen, now - 200));
  up.push(make('topsoil', 'rain', now - 200, now));
  return up.reverse();
}

/** What the potsherds of each stratum are. A few always come from below, dug up, and from above, trodden in. */
function pottery(potters: Potters, t: Settlement, strata: Stratum[]): void {
  const pure = strata.map((s) => {
    if (s.kind !== 'occupation' && s.kind !== 'destruction') return undefined;
    const sum = new Map<number, number>();
    const years = s.from === s.to ? [s.from - 1] : [s.from + 2, Math.floor((2 * s.from + s.to) / 3), Math.floor((s.from + 2 * s.to) / 3), s.to - 1];
    for (const y of years) for (const [k, v] of potters.inUse(t.id, y)) sum.set(k, (sum.get(k) ?? 0) + v / years.length);
    return sum;
  });
  strata.forEach((s, k) => {
    const own = pure[k];
    const below = pure.slice(k + 1).find((x) => x);
    const above = pure.slice(0, k).findLast((x) => x);
    const mix = new Map<number, number>();
    const add = (from: Map<number, number> | undefined, share: number): void => {
      if (from) for (const [w, v] of from) mix.set(w, (mix.get(w) ?? 0) + v * share);
    };
    if (own) {
      add(own, 0.92);
      add(below, 0.065);
      add(above, 0.015);
    } else if (s.kind === 'abandonment' || s.kind === 'drift' || s.kind === 'topsoil') {
      // Nobody makes pots here any more; what lies about is washed out of the last levels.
      let share = 0.6;
      for (const x of pure) {
        if (!x) continue;
        add(x, share);
        share *= 0.4;
        if (share < 0.02) break;
      }
    } else return;
    const sum = [...mix.values()].reduce((a, b) => a + b, 0);
    if (sum > 0) s.wares = [...mix].map(([ware, v]) => ({ ware, share: v / sum })).filter((x) => x.share > 0.004).sort((a, b) => b.share - a.share || a.ware - b.ware);
  });
}

/** A week of walking over it: what lies within a spade's depth of the surface, and what the slopes let out. */
function survey(site: Site, rng: Rng): void {
  const { w, h } = site.plan;
  const n = w * h;
  const S = site.strata.length;
  const seen = new Float64Array(S);
  for (let q = 0; q < n; q++) {
    let depth = 0;
    for (let s = 0; s < S && depth < 1.4; s++) {
      const d = site.thickness[s * n + q]!;
      if (d <= 0) continue;
      const kind = site.strata[s]!.kind;
      if (kind === 'occupation' || kind === 'destruction') seen[s] = seen[s]! + Math.min(d, 0.5) * dexp(-depth / 0.25);
      depth += d;
    }
  }
  const wares = new Map<number, number>();
  for (let s = 0; s < S; s++) {
    const r = rng.fork('survey', site.strata[s]!.from, site.strata[s]!.cause);
    const count = r.poisson(Math.min(900, seen[s]! * 5));
    if (count === 0) continue;
    site.surface.periods.push({ stratum: s, sherds: count });
    for (const x of site.strata[s]!.wares) wares.set(x.ware, (wares.get(x.ware) ?? 0) + x.share * count);
  }
  site.surface.wares = [...wares].map(([ware, v]) => ({ ware, sherds: Math.round(v) })).filter((x) => x.sherds > 0).sort((a, b) => b.sherds - a.sherds || a.ware - b.ware);
}

/** The holes that were dug in one square, those of the last people first. */
function cutsOf(site: Site, gone: Float32Array, q: Square, country: Country, rng: Rng): Cut[] {
  const { plan, strata, thickness } = site;
  const n = plan.w * plan.h;
  const out: Cut[] = [];
  const dig = (kind: Cut['kind'], from: number, year: number, depth: number, share: number): void => {
    let to = from;
    let left = depth;
    for (let s = from; s < strata.length; s++) {
      const d = thickness[s * n + q]!;
      if (d <= 0) continue;
      to = s;
      left -= s === from ? d * 0.3 : d;
      if (left <= 0) break;
    }
    out.push({ kind, square: q, year, from, to, depth, share });
  };
  // Whoever looked for bricks and dressed stone after the end began where the biggest walls stood.
  const top = strata.findIndex((s) => s.kind === 'abandonment');
  const last = plan.squares[top * n + q]!;
  if (last >= 0 && thickness[top * n + q]! + thickness[(top + 1) * n + q]! > 0) {
    const kind = plan.quarters[last]!.kind;
    const r = rng.fork('robbers', q);
    const chance = kind === 'palace' || kind === 'temple' || kind === 'archive' ? 0.34 : kind === 'wall' || kind === 'gate' ? 0.2 : 0.03;
    if (r.chance(chance)) dig('robbers', top, strata[top]!.to + r.between(20, 1400), r.range(0.9, 3.2), r.range(0.08, 0.3));
    if (r.chance(country.forest ? 0.3 : 0.18)) dig('burrow', top, strata[top]!.to + r.between(200, 2000), r.range(0.4, 1.2), 0.03);
  }
  strata.forEach((s, k) => {
    const d = thickness[k * n + q]!;
    if (s.kind !== 'occupation' || d + gone[k * n + q]! <= 0) return;
    const quarter = plan.squares[k * n + q]!;
    if (quarter < 0) return;
    const { kind, from } = plan.quarters[quarter]!;
    const r = rng.fork('cut', q, s.from);
    const years = s.to - s.from;
    const year = r.between(s.from, Math.max(s.from, s.to - 1));
    if (kind === 'cemetery') {
      const graves = r.poisson(0.03 * years);
      for (let i = 0; i < Math.min(12, graves); i++) dig('grave', k, r.between(s.from, Math.max(s.from, s.to - 1)), r.range(0.7, 1.7), 0.02);
      return;
    }
    if ((kind === 'temple' || kind === 'palace' || kind === 'granary' || kind === 'archive') && from >= s.from && from < s.to) dig('foundation', k, from, r.range(0.7, 1.8), 0.3);
    if (kind !== 'houses' && kind !== 'merchants' && kind !== 'workshops' && kind !== 'open' && kind !== 'dump') return;
    if (r.chance(0.0016 * years)) dig('pit', k, year, r.range(0.6, 2.6), r.range(0.05, 0.16));
    if (r.chance(0.00022 * years)) dig('well', k, year, r.range(4, 11), 0.012);
  });
  return out;
}
