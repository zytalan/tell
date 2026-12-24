/** Towns: where they appear, whom they feed on, how they grow, what they build, and when nobody is left. */
import { clamp01, dlog10, ramp } from '../kernel/index.ts';
import { choosePatron } from './faith.ts';
import { nameTown, type TownNaming } from './naming.ts';
import type { Roads } from './roads.ts';
import { EPOCH_YEARS, type CommId, type DeityId, type EventId, type PersonId, type PolityId, type Settlement, type SettlementId, type Work } from './types.ts';
import { TECH, type ShockKind, type Town, type World } from './world.ts';
import { standing } from './weather.ts';

/** Days within which the countryside brings its surplus to a town. */
const HINTERLAND = 4.5;
/** A place with fewer people is no longer counted as a town. */
export const HAMLET = 130;

export interface Founding {
  by: CommId;
  realm?: PolityId;
  founder?: PersonId;
  mother?: SettlementId;
  as?: TownNaming['as'];
  people: number;
  causes?: EventId[];
  weight?: number;
}

export class Towns {
  readonly most: number;
  private readonly roads: Roads;

  constructor(w: World, roads: Roads) {
    this.roads = roads;
    this.most = Math.min(230, Math.round(14 + w.geo.n / 40));
  }

  found(w: World, li: number, o: Founding): Town {
    const id = w.towns.length;
    const rng = w.rng.fork('town', id);
    const patron = choosePatron(w, o.by, li, rng.fork('patron'));
    const rec: Settlement = {
      id,
      cell: w.geo.cell[li]!,
      founded: w.year,
      abandoned: -1,
      founder: o.by,
      name: nameTown(w, { by: o.by, li, patron, ...(o.founder !== undefined ? { founder: o.founder } : {}), ...(o.mother !== undefined ? { mother: o.mother } : {}), ...(o.as ? { as: o.as } : {}) }, rng.fork('name')),
      people: [{ from: w.year, comm: o.by }],
      rule: [{ from: w.year, polity: o.realm ?? -1 }],
      population: [Math.round(o.people)],
      works: [],
      patron,
      quarters: [],
    };
    const t: Town = {
      id,
      rec,
      cell: rec.cell,
      li,
      pop: o.people,
      people: o.by,
      realm: o.realm ?? -1,
      since: w.year,
      room: o.people * 1.5,
      fields: 0,
      trade: 0,
      order: 0,
      loyalty: 0.8,
      wall: 0,
      harvest: 1,
      hunger: 0,
      salt: 0,
      onRiver: w.geo.river[li]! > 0.05,
      shock: { event: -1, kind: 'decline', year: -1000 },
      links: [],
      makes: [],
      has: new Set(),
      sieges: 0,
      immune: 0,
      best: 0,
      alive: true,
    };
    w.settlements.push(rec);
    w.towns.push(t);
    this.roads.join(w, t);
    // Newcomers bring the habits of the place they come from, or learn them from the neighbours.
    for (const l of t.links) t.order = Math.max(t.order, w.town(l.to).order * (l.days < 5 ? 0.85 : 0.6));
    if (o.mother !== undefined && o.mother >= 0) t.order = Math.max(t.order, 0.95 * w.town(o.mother).order);
    w.liveTowns.push(t);
    w.mapVersion++;
    if (w.comm[li] !== o.by) w.comm[li] = o.by;
    w.log({ t: 'founding', settlement: id, by: o.by, person: o.founder ?? -1, mother: o.mother ?? -1 }, o.weight ?? 0.12, o.causes ?? []);
    return t;
  }

  /** Every 25 years: divide the countryside, work out what each town can feed, and let new ones form. */
  epoch(w: World): void {
    this.assign(w);
    for (const t of w.liveTowns) this.provide(w, t);
    this.settle(w);
    for (const t of w.liveTowns) this.improve(w, t);
  }

  private assign(w: World): void {
    const { geo, serves, servesDays, pop } = w;
    serves.fill(-1);
    for (const t of w.liveTowns) t.fields = 0;
    if (w.liveTowns.length === 0) return;
    const cells = w.liveTowns.map((t) => t.cell);
    // Great towns draw on the country at the gates of small ones.
    const late = w.liveTowns.map((t) => 1.3 * (1 - ramp(dlog10(Math.max(10, t.pop)), 2.5, 5)));
    w.paths.flood(cells, HINTERLAND, 1.5, late);
    const byCell = new Map(w.liveTowns.map((t) => [t.cell, t]));
    for (const c of w.paths.settled) {
      const i = geo.at[c]!;
      if (i < 0) continue;
      const t = byCell.get(w.paths.source(c))!;
      serves[i] = t.id;
      servesDays[i] = w.paths.cost(c);
      t.fields += pop[i]! * (1 - (0.6 * servesDays[i]!) / HINTERLAND);
    }
  }

  /** How many townspeople the hinterland, the river, the market and the court can keep. */
  provide(w: World, t: Town): void {
    const f = w.folk(t.people);
    const k = (tech: keyof typeof TECH): number => (f.tech[TECH[tech]]! >= 0 ? 1 : 0);
    const { geo } = w;
    const watered = k('irrigation') * ramp(geo.flood[t.li]! / geo.grid.areaKm2[t.cell]!, 1, 14) * (t.onRiver ? 1 : 0);
    const share = 0.026 + 0.006 * k('pottery') + 0.01 * k('wheel') + 0.02 * watered + 0.01 * k('iron') + 0.006 * k('horse') + 0.01 * k('coinage') + 0.008 * k('brick');
    const place = geo.site[t.li]! * (t.onRiver || geo.river[t.li]! < 0.05 ? 1 : 0.45);
    let room = (120 + share * t.fields) * (0.45 + 0.75 * place) * (0.42 + 0.58 * t.order) + 0.9 * t.trade;
    if (t.realm >= 0) {
      const r = w.realm(t.realm);
      if (r.capital === t.id) room += r.people0 * 0.014 * (0.4 + 0.6 * r.calm);
    }
    if (k('aqueduct') === 0) room = Math.min(room, 45_000 + 0.35 * room);
    // At the end the countryside keeps what it grows. Out-of-the-way places lose the least, having had the least to lose.
    const night = ramp(w.dusk, 0.05, 0.8);
    t.room = room * (1 - 0.94 * night * night * (0.62 + 0.38 * (1 - geo.refuge[t.li]!)));
    t.salt = watered > 0 ? w.worn[t.li]! : 0;
    t.best = Math.max(t.best, t.pop);
    // The habit of being governed grows where people are many, and is learnt from those who have it.
    let taught = 0;
    for (const l of t.links) taught = Math.max(taught, w.town(l.to).order / (1 + l.days / 6));
    const crowd = ramp(t.fields, 8_000, 90_000);
    t.order = clamp01(t.order + EPOCH_YEARS * (0.0002 + 0.00042 * crowd) + 0.055 * Math.max(0, taught - t.order) - 0.02 * w.dusk);
  }

  /** New towns form by themselves where old farming country has grown thick and no market is near. */
  private settle(w: World): void {
    const { geo, comm, pop, tilled, serves, servesDays } = w;
    let peasants = 0;
    for (const f of w.liveFolks) if (f.way === 'farmer') peasants += f.pop;
    const wanted = Math.min(this.most, peasants / 150_000) * (1 - 0.95 * w.dusk);
    const open = wanted - w.liveTowns.length;
    if (open <= 0) return;
    const candidates: { i: number; s: number }[] = [];
    for (let i = 0; i < geo.n; i++) {
      const c = comm[i]!;
      if (c < 0 || tilled[i]! < 0 || w.year - tilled[i]! < 450 || geo.site[i]! < 0.35) continue;
      if (serves[i]! >= 0 && servesDays[i]! < 1.9) continue;
      let near = pop[i]!;
      let better = false;
      for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++) {
        const j = geo.adj[k]!;
        near += pop[j]!;
        if (serves[j]! >= 0 && w.town(serves[j]!).li === j) better = true;
      }
      if (better) continue;
      const crowd = ramp(near, 7_000, 60_000);
      if (crowd <= 0) continue;
      const age = ramp(w.year - tilled[i]!, 450, 1500);
      const s = geo.site[i]! * (0.25 + crowd) * (0.4 + 0.6 * age) * (serves[i]! < 0 ? 1.25 : ramp(servesDays[i]!, 1.5, 4)) * (0.8 + 0.4 * w.roll('spot', w.year, geo.cell[i]!));
      if (s > 0.22) candidates.push({ i, s });
    }
    candidates.sort((a, b) => b.s - a.s || a.i - b.i);
    const tries = Math.min(12, Math.ceil(open * 0.14));
    const taken: number[] = [];
    for (const { i } of candidates) {
      if (taken.length >= tries) break;
      if (taken.some((j) => near(w, i, j, 2.4 * geo.spacing))) continue;
      taken.push(i);
      if (!w.chance(0.75, 'found', w.year, geo.cell[i]!)) continue;
      const r = serves[i]! >= 0 && servesDays[i]! < 3 ? w.town(serves[i]!).realm : -1;
      this.found(w, i, { by: comm[i]!, realm: r, people: 220 + 0.012 * pop[i]! });
      if (r >= 0) w.realm(r).towns.push(w.towns.length - 1);
    }
  }

  /** Works that a town puts up for itself, without a king. */
  private improve(w: World, t: Town): void {
    const has = (kind: Work['kind']): boolean => t.rec.works.some((x) => x.kind === kind && standing(x));
    const f = w.folk(t.people);
    const roll = (kind: string, p: number): boolean => w.chance(p, 'improve', kind, t.id, w.year);
    if (t.pop > 900 && !has('temple') && roll('temple', 0.35)) this.build(w, t, 'temple', -1, t.rec.patron);
    if (t.pop > 1800 && t.trade > 400 && !has('market') && roll('market', 0.25)) this.build(w, t, 'market', -1);
    if (t.pop > 1500 && w.planet.coastal[t.cell] && f.tech[TECH.sail]! >= 0 && t.trade > 500 && !has('harbour') && roll('harbour', 0.3)) this.build(w, t, 'harbour', -1);
    if (t.pop > 1100 && t.wall < 0.3 && t.sieges > 0 && w.year - t.shock.year < 60 && t.shock.kind === 'war' && roll('wall', 0.4)) this.build(w, t, 'wall', -1);
    if (t.pop > 1500 && t.hunger > 0.3 && !has('granary') && roll('granary', 0.35)) this.build(w, t, 'granary', -1);
    if (t.onRiver && f.tech[TECH.irrigation]! >= 0 && w.geo.flood[t.li]! > 4 * w.geo.grid.areaKm2[t.cell]! && t.pop > 900 && !has('canal') && roll('canal', 0.3)) this.build(w, t, 'canal', -1);
    if (t.pop > 2500 && (t.makes.includes('bronze') || t.makes.includes('cloth') || t.makes.includes('glass') || t.makes.includes('pot')) && !has('workshop') && roll('workshop', 0.2)) this.build(w, t, 'workshop', -1);
  }

  /** Put up a work, or rebuild one of its kind that has fallen. */
  build(w: World, t: Town, kind: Work['kind'], by: PersonId, deity?: DeityId, causes: EventId[] = []): Work {
    // A town has one wall and one palace, however often they are renewed; tombs, stones and the houses of different gods add up.
    const single = kind !== 'tomb' && kind !== 'stela' && kind !== 'temple';
    const old = t.rec.works.find((x) => x.kind === kind && (single || (kind === 'temple' && !standing(x) && (deity === undefined || x.deity === deity))));
    let work: Work;
    if (old) {
      work = old;
      work.history.push({ year: w.year, what: 'rebuilt' });
    } else work = w.addWork(t, kind, by, deity);
    if (kind === 'wall') t.wall = Math.max(t.wall, 0.45 + 0.4 * ramp(t.pop, 1500, 15_000) + (w.folk(t.people).tech[TECH.brick]! >= 0 ? 0.1 : 0));
    const size = { temple: 0.2, palace: 0.25, wall: 0.2, canal: 0.2, archive: 0.15, granary: 0.08, harbour: 0.15, tomb: 0.18, market: 0.08, workshop: 0.06, stela: 0.12 }[kind];
    w.log({ t: 'building', settlement: t.id, work: work.id, what: kind, by, again: old !== undefined }, size * (0.6 + 0.8 * ramp(t.pop, 1000, 30_000)) + (by >= 0 ? 0.05 : 0), causes);
    return work;
  }

  /** One year in the life of every town. */
  yearly(w: World): void {
    const { dusk } = w;
    let died = false;
    for (const t of w.liveTowns) {
      const want = Math.max(0, 0.8 - t.harvest);
      const has = t.rec.works.length > 0 && t.hunger > 0.05 && t.rec.works.some((x) => x.kind === 'granary' && standing(x));
      t.hunger = clamp01(t.hunger * 0.62 + want * (has ? 0.6 : 0.95));
      const room = t.room * (1 - 0.55 * t.hunger);
      if (t.pop < room) t.pop += Math.min(0.045 * t.pop, 0.02 * (room - t.pop)) * Math.min(1, t.harvest) + 0.5;
      else t.pop += Math.max(-0.12 * t.pop, 0.035 * (room - t.pop));
      if (t.hunger > 0.25) t.pop *= 1 - 0.1 * (t.hunger - 0.25);
      t.wall *= 0.9985;
      // Small markets close when a better one opens down the road. At the end great towns are given up as well, once they are shells.
      const quits = t.pop < 4000 && w.year - t.rec.founded > 80 ? 0.005 * ramp(t.pop, 600, 200) + dusk * dusk * (0.03 * ramp(t.pop, 600, 100) + 0.065 * hollow(t) * ramp(t.pop, 4000, 800) * (1 - 0.6 * w.geo.refuge[t.li]!)) : 0;
      if ((quits > 0 && w.chance(quits, 'closed', t.id, w.year)) || (t.pop < HAMLET && w.year - t.rec.founded > 5)) {
        this.abandon(w, t);
        died = true;
        continue;
      }
      if ((w.year - t.rec.founded) % EPOCH_YEARS === 0 && w.year > t.rec.founded) t.rec.population.push(Math.round(t.pop));
    }
    if (died) w.liveTowns = w.liveTowns.filter((t) => t.alive);
  }

  abandon(w: World, t: Town, why?: ShockKind): void {
    if (!t.alive) return;
    t.alive = false;
    t.rec.abandoned = w.year;
    t.rec.population.push(0);
    const recent = w.year - t.shock.year < 60;
    w.log({ t: 'abandonment', settlement: t.id, why: why ?? (recent ? t.shock.kind : 'decline') }, 0.1 + 0.4 * ramp(Math.max(...t.rec.population), 1000, 40_000), recent ? [t.shock.event] : []);
    for (const q of t.rec.quarters) if (q.to < 0) q.to = w.year;
    this.roads.cut(w, t);
    w.mapVersion++;
    w.lost.push(t.id);
  }
}

/** 0..1, how far a town has shrunk inside its own walls. */
export function hollow(t: Town): number {
  return ramp(t.pop, 0.35 * t.best, 0.06 * t.best);
}

function near(w: World, i: number, j: number, km: number): boolean {
  const { x, y, z, radiusKm } = w.geo.grid;
  const a = w.geo.cell[i]!;
  const b = w.geo.cell[j]!;
  const dx = x[a]! - x[b]!;
  const dy = y[a]! - y[b]!;
  const dz = z[a]! - z[b]!;
  return (dx * dx + dy * dy + dz * dz) * radiusKm * radiusKm < km * km;
}
