/**
 * Peoples on the move: raids out of the steppe and the hills, whole tribes that ride down into the farmland and end up
 * ruling it, and wanderers whom drought or war sends to a far country, where their language makes no sense to anybody.
 */
import { maxBy, ramp, type Rng } from '../kernel/index.ts';
import { capacity, takeCell } from './demography.ts';
import { LandSearch } from './geo.ts';
import { newcomer } from './persons.ts';
import type { Sim } from './sim.ts';
import { States } from './states.ts';
import type { EventId } from './types.ts';
import { note, TECH, type Folk, type Town, type World } from './world.ts';

export class Hordes {
  private readonly s: Sim;
  private readonly w: World;
  private readonly search: LandSearch;
  /** Year of the last great ride of each people, so that nobody comes twice in a lifetime. */
  private readonly rode = new Map<number, number>();

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
    this.search = new LandSearch(s.w.geo);
  }

  yearly(): void {
    const { w } = this;
    if (w.liveTowns.length < 4) return;
    for (const f of w.liveFolks.slice()) {
      if (!f.alive || f.core < 0) continue;
      const herder = f.way === 'herder';
      const mounted = herder && (f.tech[TECH.horse]! >= 0 || f.tech[TECH.camel]! >= 0);
      const hillmen = !herder && f.rough > 2.6 && f.way !== 'forager' && this.free(f) > 0.6;
      if (!herder && !hillmen) continue;
      const want = f.shock >= 0 && w.year - w.events[f.shock]!.year < 15 ? 1 : 0;
      const rng = w.rng.fork('ride', f.id, w.year);
      if (mounted && f.pop > 9000 && w.year - (this.rode.get(f.id) ?? -1000) > 300 && this.free(f) > 0.5 && rng.chance(0.0005 * (1 + 2.5 * want))) {
        if (this.ride(f, rng)) continue;
      }
      if (rng.chance((herder ? (mounted ? 0.007 : 0.003) : 0.003) * (1 + 1.5 * want) * ramp(f.pop, 1500, 25_000))) this.raid(f, rng, want ? f.shock : -1);
    }
  }

  /** Share of a people that obeys no foreign state. */
  private free(f: Folk): number {
    let ruled = 0;
    for (const [r, p] of f.under) if (this.w.realm(r).people !== f.id) ruled += p;
    return 1 - ruled / Math.max(1, f.pop);
  }

  /** Towns within reach of a people's own country, with the days it takes to get there. */
  private prey(f: Folk, limit: number): { t: Town; days: number }[] {
    const { w, s } = this;
    const { geo } = w;
    const edge: number[] = [];
    for (const i of s.peoples.cellsOf(f.id)) {
      if (w.comm[i] !== f.id) continue;
      for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++)
        if (w.comm[geo.adj[k]!] !== f.id) {
          edge.push(geo.cell[i]!);
          break;
        }
    }
    if (edge.length === 0) return [];
    w.paths.flood(edge, limit, 2);
    const out: { t: Town; days: number }[] = [];
    for (const t of w.liveTowns) {
      if (t.people === f.id) continue;
      const days = w.paths.cost(t.cell);
      if (days < Infinity) out.push({ t, days });
    }
    return out;
  }

  /** In and out before anybody can saddle a horse. */
  private raid(f: Folk, rng: Rng, cause: EventId): void {
    const { w, s } = this;
    const prey = this.prey(f, f.way === 'herder' ? 9 : 5);
    if (prey.length === 0) return;
    const target = rng.pickWeighted(prey, ({ t, days }) => ((t.pop + 200) * (1 - 0.7 * t.wall)) / (1 + days))!.t;
    const riders = 0.03 * f.pop * (f.way === 'herder' ? 1.6 : 1);
    const guard = States.garrison(w, target) + (target.realm >= 0 ? 0.25 * s.states.power(w.realm(target.realm), 5) : 0);
    if (riders < 0.35 * guard * rng.range(0.6, 1.6)) return;
    s.wars.sack(target, undefined, -1, 0.15 + 0.25 * rng.float(), [cause], rng, f.id);
    target.sieges++;
    if (target.realm < 0) return;
    const r = w.realm(target.realm);
    // Strangers at the gate make brothers of quarrelling towns.
    r.spirit = Math.min(0.97, r.spirit + 0.02);
    r.shock = target.shock.event;
    r.shockYear = w.year;
  }

  /** A great leader, a dry decade, and a rich country with a weak king: a people rides. */
  private ride(f: Folk, rng: Rng): boolean {
    const { w, s } = this;
    const prey = this.prey(f, 24);
    if (prey.length === 0) return false;
    const mean = (t: Town): number => States.garrison(w, t) + (t.realm >= 0 ? s.states.power(w.realm(t.realm), 3) * (w.realm(t.realm).capital === t.id ? 1 : 0.6) : 0);
    const host = 0.12 * f.pop * (1 + (f.tech[TECH.bronze]! >= 0 ? 0.2 : 0) + (f.tech[TECH.iron]! >= 0 ? 0.25 : 0));
    const goal = maxBy(prey, ({ t, days }) => ((t.pop + 0.2 * t.fields) * ramp(host / Math.max(1, mean(t)), 0.5, 1.6) * (0.6 + 0.8 * w.roll('goal', t.id, w.year))) / (1 + days / 10));
    if (!goal || host < 0.6 * mean(goal.t) || goal.t.pop < 400) return false;
    this.rode.set(f.id, w.year);
    return this.descend(f, goal.t, rng, w.year - (w.events[f.shock]?.year ?? -100) < 25 ? 'drought' : 'pressure');
  }

  /** Part of a people leaves its country, breaks into another and sets itself up there as master. */
  descend(f: Folk, t: Town, rng: Rng, why: 'drought' | 'pressure' | 'war' | 'land'): boolean {
    const { w, s } = this;
    const { geo } = w;
    const start = geo.cell[f.core]!;
    const mine = s.peoples.cellsOf(f.id).filter((i) => w.comm[i] === f.id);
    if (mine.length < 2) return false;
    const old = t.realm >= 0 ? w.realm(t.realm) : undefined;
    const folk = Math.round(rng.range(0.18, 0.34) * f.pop);
    const causes = [f.shock];
    const event = w.log({ t: 'migration', comm: f.id, from: start, to: t.cell, people: folk, why }, 0.3 + 0.3 * ramp(folk, 3000, 60_000), causes);

    // They take the country around the town: pasture first, and the fields nearest to the gate.
    for (const i of mine) w.pop[i] = w.pop[i]! * (1 - folk / Math.max(1, f.pop));
    const taken: number[] = [];
    w.paths.flood([t.cell], 3.2, 6);
    const cap = Math.max(3, Math.min(14, Math.round(folk / 3500)));
    const wild: { i: number; v: number }[] = [];
    for (const c of w.paths.settled) {
      const i = geo.at[c]!;
      if (i < 0 || (i !== t.li && w.town0(i))) continue;
      wild.push({ i, v: (i === t.li ? 9 : 0) + geo.herd[i]! / geo.grid.areaKm2[c]! - 0.25 * w.paths.cost(c) });
    }
    wild.sort((a, b) => b.v - a.v || a.i - b.i);
    for (const { i } of wild.slice(0, cap)) taken.push(i);
    if (!taken.includes(t.li)) return false;
    for (const i of taken) {
      takeCell(w, s.weather, i, f.id, i);
      w.pop[i] = w.pop[i]! + folk / taken.length;
    }
    const g = s.peoples.branch(w, f, taken, f.way, [event]);
    g.shock = event;
    this.rode.set(g.id, w.year);

    const fury = 0.3 + 0.5 * rng.float();
    const sack = s.wars.sack(t, undefined, -1, fury, [event], rng, g.id);
    if (!t.alive) return true;
    t.people = g.id;
    note(t.rec.people, { from: w.year, comm: g.id });
    const chief = newcomer(w, g.id, 'm', rng.between(28, 45), -1, { martial: 0.95, vain: 0.6 });
    const wasSeat = old?.capital === t.id;
    s.states.take(t, undefined);
    const r = s.states.found({ town: t, people: g.id, kind: 'confederation', ruler: chief, spirit: 0.92, causes: [event, sack] });
    if (t.pop < 500) t.pop = Math.min(700, t.pop + 0.05 * folk);
    if (old?.alive) {
      s.states.hold(old, r.id, 0.8, sack);
      if (wasSeat) s.states.regroup(old, 'conquest', r.id, [sack]);
      if (old.alive) s.wars.declare(r, old, 'land', [event]);
    }
    return true;
  }

  /** Every 25 years: some who cannot live where they are go where they have never been. */
  epoch(): void {
    const { w } = this;
    if (w.year < 600) return;
    for (const f of w.liveFolks.slice()) {
      if (!f.alive || f.core < 0 || f.pop < 6000 || f.way === 'forager') continue;
      const e = f.shock >= 0 ? w.events[f.shock]! : undefined;
      const hard = e !== undefined && w.year - e.year <= 50 ? 1 : 0;
      const p = 0.0009 * (0.3 + 2.2 * hard) * (f.way === 'herder' ? 1.7 : 1);
      if (w.chance(p, 'wander', f.id, w.year)) this.wander(f, w.rng.fork('wander', f.id, w.year), hard ? f.shock : -1);
    }
  }

  /** Families, wagons and gods, over the mountains, to wherever there is room or nobody strong enough to refuse it. */
  private wander(f: Folk, rng: Rng, cause: EventId): void {
    const { w, s } = this;
    const { geo } = w;
    const spacing = geo.spacing / 50;
    this.search.flood([f.core], (_i, j, km) => (0.35 + geo.rough[j]!) * spacing + (km > 0 ? 3 + km / 30 : 0));
    let best = -1;
    let most = 0;
    const own = new Set(s.peoples.cellsOf(f.id));
    for (const j of this.search.settled) {
      const days = this.search.cost(j);
      if (days < 11 || days > 60 || own.has(j)) continue;
      const d = w.comm[j]!;
      if (d >= 0 && w.kinship(d, f.id) > 0.35) continue;
      if (w.serves[j]! >= 0 && w.servesDays[j]! < 1.2) continue;
      const cap = capacity(geo, f.uses, j) / geo.grid.areaKm2[geo.cell[j]!]!;
      const held = w.polity[j]! >= 0 ? 0.35 : 1;
      const dense = w.pop[j]! / Math.max(1, capacity(geo, f.uses, j));
      const v = cap * held * ramp(dense, 1.1, 0.3) * ramp(days, 60, 25) * (0.5 + w.roll('land', w.year, geo.cell[j]!));
      if (v > most) {
        most = v;
        best = j;
      }
    }
    if (best < 0) return;
    const folk = Math.round(rng.range(0.12, 0.28) * f.pop);
    const from = f.core;
    const cells = [best];
    for (let h = 0; h < cells.length && cells.length < 9; h++)
      for (let k = geo.start[cells[h]!]!; k < geo.start[cells[h]! + 1]! && cells.length < 9; k++) {
        const j = geo.adj[k]!;
        if (cells.includes(j) || (w.serves[j]! >= 0 && w.servesDays[j]! < 1.2) || own.has(j)) continue;
        if (capacity(geo, f.uses, j) > 0.5 * capacity(geo, f.uses, best)) cells.push(j);
      }
    if (cells.length < 3) return;
    const why = cause < 0 ? 'land' : (() => {
      const t = w.events[cause]!.t;
      return t === 'famine' || t === 'eruption' ? 'drought' : t === 'plague' ? 'plague' : 'war';
    })();
    const event = w.log({ t: 'migration', comm: f.id, from: geo.cell[from]!, to: geo.cell[best]!, people: folk, why }, 0.25 + 0.3 * ramp(folk, 2000, 60_000), [cause]);
    for (const i of own) if (w.comm[i] === f.id) w.pop[i] = w.pop[i]! * (1 - folk / Math.max(1, f.pop));
    for (const i of cells) {
      takeCell(w, s.weather, i, f.id, i);
      w.pop[i] = w.pop[i]! + folk / cells.length;
      w.room[i] = Math.max(w.room[i]!, capacity(geo, f.uses, i));
    }
    const g = s.peoples.branch(w, f, cells, f.way, [event]);
    g.shock = event;
  }

}
