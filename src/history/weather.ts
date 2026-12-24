/**
 * Sky and earth against people: the slow swing of the world's climate, eruptions that chill it, regional droughts,
 * locusts, floods and wandering rivers, earthquakes.
 */
import { Noise3, clamp, clamp01, dcos, dexp, dpow, ramp, type Rng } from '../kernel/index.ts';
import type { CellId, Planet } from '../planet/types.ts';
import { EPOCH_YEARS, type EventId, type SettlementId } from './types.ts';
import type { ShockKind, Town, World } from './world.ts';

export interface Eruption {
  year: number;
  cell: CellId;
  /** 0..1; above 0.5 the whole world feels it. */
  size: number;
}

/** A dry spell over a region. */
interface Drought {
  event: EventId;
  x: number;
  y: number;
  z: number;
  /** Squared chord on the unit sphere. */
  reach: number;
  from: number;
  to: number;
  severity: number;
  why: 'drought' | 'locusts';
}

export class Weather {
  private readonly regions: Noise3;
  private readonly eruptions: Map<number, Eruption[]>;
  private droughts: Drought[] = [];
  /** The last great eruption, whose veil may still cost the world a summer. */
  private veil: { event: EventId; year: number } | undefined;
  private readonly quakes: { cells: number[]; weights: number[]; total: number };

  constructor(w: World) {
    const rng = w.rng.fork('weather');
    this.regions = new Noise3(rng.fork('regions'));
    this.eruptions = planEruptions(w, rng.fork('eruptions'));
    fillClimate(w, rng, this.eruptions);
    const cells: number[] = [];
    const weights: number[] = [];
    let total = 0;
    for (let i = 0; i < w.geo.n; i++) {
      const s = w.planet.seismic[w.geo.cell[i]!]!;
      if (s < 0.3) continue;
      cells.push(i);
      weights.push(s * s);
      total += s * s;
    }
    this.quakes = { cells, weights, total };
  }

  /** Slow regional departure from the world's climate, about -1..1. */
  regional(w: World, cell: CellId, year: number): number {
    const { x, y, z } = w.geo.grid;
    const t = year / 420;
    return clamp(1.5 * this.regions.at(x[cell]! * 1.7 + t * 0.31, y[cell]! * 1.7 - t * 0.27, z[cell]! * 1.7 + t * 0.22), -1, 1);
  }

  /** What the average weather of the coming epoch does to the capacity of a cell: a factor around 1. */
  factor(w: World, i: number): number {
    const c = w.geo.cell[i]!;
    let mean = 0;
    for (let k = 0; k < EPOCH_YEARS; k += 5) mean += w.climate[Math.min(w.options.endYear, w.year + k)]!;
    mean /= EPOCH_YEARS / 5;
    const dry = w.geo.dry[i]!;
    const cold = ramp(w.planet.temp[c]!, 11, 3);
    const local = this.regional(w, c, w.year);
    const f = 1 + dry * (0.26 * mean + 0.24 * local) + cold * 0.3 * mean + 0.05 * mean;
    return clamp(f, 0.35, 1.4) * (1 - 0.55 * clamp01(w.stress[i]!));
  }

  /** One year of weather: sets every town's harvest and records what went wrong. */
  yearly(w: World): void {
    const climate = w.climate[w.year]!;
    for (const t of w.liveTowns) {
      const i = t.li;
      t.harvest = 1 + 0.1 * climate - 0.35 * Math.max(0, -climate - 0.35) + 0.12 * (w.roll('harvest', w.year, t.id) - 0.5);
      t.harvest *= 1 - 0.3 * t.salt;
      t.harvest = Math.max(0.1, t.harvest * (0.85 + 0.15 * (1 - w.geo.dry[i]!)));
    }
    this.eruptionsOf(w);
    this.darkSummer(w);
    this.droughtsOf(w);
    this.quakesOf(w);
    this.floodsOf(w);
  }

  private eruptionsOf(w: World): void {
    for (const e of this.eruptions.get(w.year) ?? []) {
      const near: SettlementId[] = [];
      const buried: Town[] = [];
      for (const t of w.liveTowns) {
        const km = arcKm(w, e.cell, t.cell);
        if (km < 60 + 260 * e.size) near.push(t.id);
        if (km < 85 * e.size && e.size > 0.45) buried.push(t);
        else if (km < 60 + 260 * e.size) {
          t.harvest *= 0.5;
          t.pop *= 1 - 0.3 * e.size;
        }
      }
      if (near.length === 0 && e.size < 0.5) continue;
      const witnesses = near.reduce((n, id) => n + w.town(id).pop, 0);
      const event = w.log({ t: 'eruption', cell: e.cell, settlements: near, severity: round2(e.size) }, 0.1 + 0.25 * e.size + 0.45 * e.size * ramp(witnesses, 200, 20_000) + (e.size > 0.5 ? 0.2 * ramp(w.liveTowns.length, 5, 60) : 0));
      for (const id of near) strike(w, w.town(id), event, 'eruption', e.size);
      for (const t of buried) {
        t.pop *= 0.04;
        for (const work of t.rec.works) work.history.push({ year: w.year, what: 'collapsed' });
      }
      if (e.size > 0.5) this.veil = { event, year: w.year };
      const i = w.geo.at[e.cell]!;
      if (i >= 0) {
        w.pop[i] = w.pop[i]! * (1 - 0.8 * e.size);
        for (let k = w.geo.start[i]!; k < w.geo.start[i + 1]!; k++) w.stress[w.geo.adj[k]!] = clamp01(w.stress[w.geo.adj[k]!]! + 0.6 * e.size);
      }
    }
  }

  /** A mountain on the far side of the world can empty the granaries here, first where it is cold or dry anyway. */
  private darkSummer(w: World): void {
    const { veil } = this;
    const cool = ramp(-w.climate[w.year]!, 0.4, 1);
    if (!veil || cool <= 0) return;
    this.veil = undefined;
    if (w.year - veil.year > 3) return;
    const { geo } = w;
    const bites = (i: number): number => 0.65 * cool * Math.max(ramp(w.planet.temp[geo.cell[i]!]!, 13, 4), 0.6 * geo.dry[i]!);
    const cells: CellId[] = [];
    let people = 0;
    let hungry = 0;
    for (let i = 0; i < geo.n; i++) {
      const hit = bites(i);
      if (w.pop[i]! < 1 || hit < 0.05) continue;
      w.stress[i] = clamp01(w.stress[i]! + 0.3 * hit);
      people += w.pop[i]!;
      hungry += w.pop[i]! * hit;
      if (hit > 0.2) cells.push(geo.cell[i]!);
    }
    if (hungry < 35_000 || cells.length === 0) return;
    const event = w.log({ t: 'famine', cells: sample(cells, cells[cells.length >> 1]!), severity: round2(hungry / people), because: 'eruption' }, 0.2 + 0.45 * ramp(hungry, 35_000, 2_500_000), [veil.event]);
    for (const t of w.liveTowns) {
      const hit = bites(t.li);
      t.harvest *= 1 - hit;
      if (hit > 0.2) strike(w, t, event, 'famine', hit);
    }
    for (const f of w.liveFolks) if (f.core >= 0 && bites(f.core) > 0.25) f.shock = event;
  }

  private droughtsOf(w: World): void {
    const { geo } = w;
    const { grid } = geo;
    const climate = w.climate[w.year]!;
    const rng = w.rng.fork('drought', w.year);
    const size = geo.n / 15500;
    const count = rng.poisson((0.12 + 0.45 * Math.max(0, -climate)) * Math.min(1, 0.25 + 0.75 * size));
    for (let k = 0; k < count; k++) {
      // The centre falls on land that depends on uncertain rain; wet country does not notice a dry year.
      let i = -1;
      for (let tries = 0; tries < 12 && i < 0; tries++) {
        const j = rng.int(geo.n);
        if (geo.dry[j]! > rng.float() * 0.9) i = j;
      }
      if (i < 0) continue;
      const c = geo.cell[i]!;
      const locusts = w.planet.temp[c]! > 14 && rng.chance(0.16);
      const years = locusts ? rng.between(1, 2) : Math.min(28, 2 + Math.floor(rng.exponential(3 + 7 * Math.max(0, -climate))));
      const km = rng.range(320, 850) + (years > 6 ? 350 : 0);
      const a = km / grid.radiusKm;
      const drought: Drought = {
        event: -1,
        x: grid.x[c]!,
        y: grid.y[c]!,
        z: grid.z[c]!,
        reach: 2 - 2 * dcos(Math.min(3, a)),
        from: w.year,
        to: w.year + years,
        severity: clamp01(rng.range(0.3, 0.75) + 0.3 * Math.max(0, -climate) + (locusts ? 0.1 : 0)),
        why: locusts ? 'locusts' : 'drought',
      };
      this.begin(w, drought, c);
      this.droughts.push(drought);
    }
    this.droughts = this.droughts.filter((d) => d.to >= w.year);
    for (const d of this.droughts)
      for (const t of w.liveTowns) {
        const hit = d.severity * bite(w, d, t.cell, geo.dry[t.li]!);
        if (hit <= 0.02) continue;
        t.harvest *= 1 - hit;
        if (hit > 0.15) strike(w, t, d.event, 'famine', hit);
      }
  }

  /** Lay the hardship on the countryside and write the famine into the chronicle if enough people live there. */
  private begin(w: World, d: Drought, centre: CellId): void {
    const { geo } = w;
    const cells: CellId[] = [];
    let people = 0;
    let hungry = 0;
    const share = Math.min(1, (d.to - d.from + 1) / EPOCH_YEARS + 0.12);
    for (let i = 0; i < geo.n; i++) {
      if (w.pop[i]! < 1) continue;
      const hit = d.severity * bite(w, d, geo.cell[i]!, geo.dry[i]!);
      if (hit <= 0.05) continue;
      w.stress[i] = clamp01(w.stress[i]! + hit * share);
      people += w.pop[i]!;
      hungry += w.pop[i]! * hit;
      if (hit > 0.2) cells.push(geo.cell[i]!);
    }
    if (hungry < 35_000 || cells.length === 0) return;
    const weight = 0.12 + 0.4 * ramp(hungry, 35_000, 1_500_000) + 0.25 * ramp(d.to - d.from, 3, 15);
    d.event = w.log({ t: 'famine', cells: sample(cells, centre), severity: round2(hungry / Math.max(1, people)), because: d.why }, weight);
    for (const f of w.liveFolks) if (f.core >= 0 && bite(w, d, geo.cell[f.core]!, 1) > 0.3) f.shock = d.event;
  }

  private quakesOf(w: World): void {
    const { quakes } = this;
    const rng = w.rng.fork('quake', w.year);
    if (quakes.cells.length === 0 || !rng.chance(Math.min(0.5, 0.35 * (quakes.total / 900)))) return;
    const i = quakes.cells[rng.weighted(quakes.weights)]!;
    const c = w.geo.cell[i]!;
    const size = dpow(rng.float(), 1.6);
    const hit: Town[] = [];
    for (const t of w.liveTowns) if (arcKm(w, c, t.cell) < 40 + 160 * size) hit.push(t);
    if (hit.length === 0 || size < 0.15) return;
    const event = w.log({ t: 'quake', cell: c, settlements: hit.map((t) => t.id), severity: round2(size) }, 0.08 + 0.3 * size + 0.5 * size * ramp(hit.reduce((n, t) => n + t.pop, 0), 500, 30_000));
    for (const t of hit) {
      t.pop *= 1 - 0.16 * size;
      t.wall *= 1 - 0.7 * size;
      strike(w, t, event, 'quake', size);
      for (const work of t.rec.works)
        if (standing(work) && w.chance(0.65 * size, 'fall', w.year, work.id)) work.history.push({ year: w.year, what: 'collapsed' });
    }
  }

  private floodsOf(w: World): void {
    const byRiver = new Map<number, Town[]>();
    for (const t of w.liveTowns) {
      const r = w.planet.riverAt[t.cell]!;
      if (r < 0 || !t.onRiver || w.geo.river[t.li]! < 0.12) continue;
      const l = byRiver.get(r);
      if (l) l.push(t);
      else byRiver.set(r, [t]);
    }
    const silting = w.doom.kind === 'silting' ? w.dusk : 0;
    for (const r of [...byRiver.keys()].sort((a, b) => a - b)) {
      const rng = w.rng.fork('flood', w.year, r);
      if (!rng.chance(0.0035 + 0.015 * silting)) continue;
      const towns = byRiver.get(r)!;
      const size = clamp01(0.25 + 0.75 * dpow(rng.float(), 1.5) + 0.2 * silting);
      const top = rng.int(towns.length);
      const hit = towns.filter((t) => w.planet.discharge[t.cell]! >= w.planet.discharge[towns[top]!.cell]!);
      const drowned = hit.reduce((n, t) => n + t.pop, 0);
      if (size < 0.4 || drowned < 800) continue;
      const event = w.log({ t: 'flood', river: r, settlements: hit.map((t) => t.id), severity: round2(size) }, 0.05 + 0.25 * size + 0.35 * size * ramp(drowned, 2000, 60_000));
      for (const t of hit) {
        t.harvest *= 1 - 0.5 * size;
        t.pop *= 1 - 0.06 * size;
        strike(w, t, event, 'flood', size);
      }
      // After a great flood a river may not come back to its bed, and the town that lived by it is left on a dry bank.
      if (size > 0.55 && rng.chance(0.14 + 0.4 * silting)) {
        const t = hit[rng.int(hit.length)]!;
        t.onRiver = false;
        t.shock = { event, kind: 'silt', year: w.year };
      }
    }
  }
}

/** Put a blow on record as the last thing that hurt the town. Greater, older blows are not masked by small new ones. */
export function strike(w: World, t: Town, event: EventId, kind: ShockKind, size: number): void {
  if (event < 0) return;
  const old = t.shock;
  if (size < 0.2 && w.year - old.year < 8 && old.event >= 0) return;
  t.shock = { event, kind, year: w.year };
}

export const standing = (work: { history: { what: string }[] }): boolean => {
  const last = work.history[work.history.length - 1];
  return !last || last.what === 'rebuilt' || last.what === 'robbed';
};

export const round2 = (x: number): number => Math.round(x * 100) / 100;

/** Great-circle distance, good enough for weather. */
export function arcKm(w: World, a: CellId, b: CellId): number {
  const { x, y, z, radiusKm } = w.geo.grid;
  const dx = x[a]! - x[b]!;
  const dy = y[a]! - y[b]!;
  const dz = z[a]! - z[b]!;
  const chord = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return radiusKm * chord * (1 + (chord * chord) / 24);
}

function bite(w: World, d: Drought, cell: CellId, dry: number): number {
  const { x, y, z } = w.geo.grid;
  const dx = x[cell]! - d.x;
  const dy = y[cell]! - d.y;
  const dz = z[cell]! - d.z;
  const q = (dx * dx + dy * dy + dz * dz) / d.reach;
  return q >= 1 ? 0 : (1 - q) * (d.why === 'locusts' ? 0.4 + 0.6 * dry : dry);
}

function planEruptions(w: World, rng: Rng): Map<number, Eruption[]> {
  const { planet, geo } = w;
  let vents = planet.landmarks.filter((m) => m.kind === 'volcano').map((m) => m.centre);
  if (vents.length === 0) {
    const hot = Array.from(geo.cell).filter((c) => planet.seismic[c]! > 0.5);
    vents = rng.fork('vents').sample(hot, Math.min(6, hot.length)).sort((a, b) => a - b);
  }
  const out = new Map<number, Eruption[]>();
  for (const cell of vents) {
    const r = rng.fork(cell);
    const rest = r.range(500, 2600);
    for (let year = Math.floor(r.exponential(rest)); year <= w.options.endYear; year += 40 + Math.floor(r.exponential(rest))) {
      const e: Eruption = { year, cell, size: 0.12 + 0.88 * dpow(r.float(), 2.6) };
      const l = out.get(year);
      if (l) l.push(e);
      else out.set(year, [e]);
    }
  }
  if (w.doom.kind === 'winter' && vents.length > 0) {
    // One mountain after the other: a single bad summer is survived, five in a row are not.
    const r = rng.fork('winter');
    const span = w.doom.to - w.doom.from;
    for (const [at, size] of [[0.1, 1], [0.13, 0.75], [0.34, 0.9], [0.62, 0.8]] as const) {
      const year = w.doom.from + Math.round(at * span) + r.between(0, 3);
      if (year <= w.options.endYear) out.set(year, [...(out.get(year) ?? []), { year, cell: r.pick(vents), size }]);
    }
  }
  return out;
}

function fillClimate(w: World, rng: Rng, eruptions: Map<number, Eruption[]>): void {
  const { climate } = w;
  const slow = new Noise3(rng.fork('slow'));
  const quick = rng.fork('quick');
  const end = w.options.endYear;
  const veil = new Float64Array(end + 8);
  // World-wide cold years come only from the very largest eruptions, one or two in a millennium.
  for (const [year, list] of eruptions)
    for (const e of list) if (e.size > 0.5) for (let k = 0; k < 6; k++) veil[year + k] = veil[year + k]! + 1.5 * (e.size - 0.45) * dexp(-k / 2);
  const { kind, from, to } = w.doom;
  for (let year = 0; year <= end; year++) {
    let v = 0.62 * slow.at(year / 1300, 0.5, 0.5) + 0.34 * slow.at(year / 310, 7.5, 0.5) + 0.2 * slow.at(year / 70, 3.5, 5.5) + quick.gauss(0, 0.09);
    v -= veil[year]!;
    if (year >= from) {
      const t = (year - from) / Math.max(1, to - from);
      if (kind === 'drought') v -= 0.75 * ramp(t, 0, 0.35);
      else if (kind === 'winter') v -= t < 0.12 ? 0 : 0.95 * dexp(-Math.abs(t - 0.35) * 2.2);
      else v -= 0.12 * t;
    }
    climate[year] = clamp(v, -1, 1);
  }
}

/** Some forty cells of a stricken country are enough for maps and memory; the centre comes first. */
function sample(cells: CellId[], centre: CellId): CellId[] {
  const step = Math.max(1, Math.ceil(cells.length / 40));
  const shown = [cells.includes(centre) ? centre : cells[0]!];
  for (let k = 0; k < cells.length; k += step) if (cells[k] !== shown[0]) shown.push(cells[k]!);
  return shown;
}

export function areaShare(planet: Planet): number {
  let km2 = 0;
  for (let c = 0; c < planet.grid.count; c++) if (planet.land[c]) km2 += planet.grid.areaKm2[c]!;
  return km2 / 40_000_000;
}
