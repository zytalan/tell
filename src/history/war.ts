/**
 * Wars: one campaign a year. Armies march along the links between towns, meet in the field or sit down before a wall. What
 * they do to the places they take is what later generations remember, and what the ground remembers.
 */
import { clamp, clamp01, dpow, ramp, type Rng } from '../kernel/index.ts';
import type { CellId } from '../planet/types.ts';
import { bringGod } from './faith.ts';
import { landmarkAt } from './naming.ts';
import { childrenOf, raise } from './persons.ts';
import { linkTo } from './roads.ts';
import type { Sim } from './sim.ts';
import { States } from './states.ts';
import type { EventId, Good, HEvent, PersonId, TreatyTerm, WarCause } from './types.ts';
import type { Realm, Town, War, World } from './world.ts';
import { HAMLET } from './towns.ts';
import { round2, standing, strike } from './weather.ts';

type Outcome = 'attacker' | 'defender' | 'draw';

interface Goal {
  town: Town;
  /** The last friendly or neutral town on the way. */
  from: Town | undefined;
  days: number;
}

/** What people send when they have to send something, dearest first. */
const PRECIOUS: Good[] = ['gold', 'silver', 'lapis', 'ivory', 'tin', 'copper', 'horse', 'incense', 'dye', 'cloth', 'wine', 'oil', 'salt', 'timber', 'wool', 'grain', 'fur', 'fish'];

/** How many towns a state of each kind can swallow whole; beyond that it takes tribute instead. */
const HOLD: Record<Realm['kind'], number> = { chiefdom: 3, 'city-state': 4, kingdom: 24, empire: 70, confederation: 14, league: 3 };

export class Wars {
  private readonly s: Sim;
  private readonly w: World;

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
  }

  at(a: Realm, b: Realm): War | undefined {
    for (const id of a.wars) {
      const x = this.w.wars[id]!;
      if (!x.over && (x.attacker === b.id || x.defender === b.id)) return x;
    }
    return undefined;
  }

  declare(a: Realm, b: Realm, why: WarCause, causes: EventId[], claimant: PersonId = -1): War | undefined {
    const { w, s } = this;
    if (a === b || !a.alive || !b.alive || this.at(a, b)) return undefined;
    const id = w.wars.length;
    const weight = 0.2 + 0.35 * Math.max(s.rulers.renown(a), s.rulers.renown(b));
    const event = w.log({ t: 'war', war: id, attacker: a.id, defender: b.id, why, endYear: w.year, outcome: 'draw' }, weight, causes);
    const x: War = { id, event, attacker: a.id, defender: b.id, why, start: w.year, score: 0, weary: 0, claimant, taken: [], last: event, over: false };
    w.wars.push(x);
    w.liveWars.push(x);
    a.wars.push(id);
    b.wars.push(id);
    a.lastWar = w.year;
    b.lastWar = w.year;
    const broken = a.pacts.get(b.id);
    a.pacts.delete(b.id);
    b.pacts.delete(a.id);
    s.states.hold(b, a.id, broken ? 0.5 : 0.3, event);
    if (a.overlord === b.id) s.states.setOverlord(a, undefined);
    if (b.overlord === a.id) s.states.setOverlord(b, undefined);
    return x;
  }

  yearly(): void {
    for (const x of this.w.liveWars.slice()) if (!x.over) this.campaign(x);
  }

  private campaign(x: War): void {
    const { w, s } = this;
    const a = w.realm(x.attacker);
    const b = w.realm(x.defender);
    if (!a.alive || !b.alive) {
      this.conclude(x, a.alive ? 'attacker' : b.alive ? 'defender' : 'draw', true);
      return;
    }
    if (x.claimant >= 0) {
      if (b.ruler === x.claimant) {
        // The exile has his throne back without the army, and the war has lost its reason.
        this.conclude(x, 'draw');
        return;
      }
      if (!w.living(x.claimant) || w.life(x.claimant).throne >= 0) x.claimant = -1;
    }
    const rng = w.rng.fork('campaign', x.id, w.year);
    // The side that is winning carries the war into the other's country.
    const forward = x.score > -0.3 ? !rng.chance(0.12) : rng.chance(0.35);
    const off = forward ? a : b;
    const def = forward ? b : a;
    const goal = this.goal(x, off, def, rng);
    if (!goal) x.weary += 0.35;
    else this.march(x, off, def, goal, forward ? 1 : -1, rng);
    if (x.over) return;
    if (!a.alive || !b.alive) {
      this.conclude(x, a.alive ? 'attacker' : 'defender', true);
      return;
    }
    x.weary += 0.14 + 0.3 * (a.bled + b.bled) * 0.5 + 0.2 * (s.states.hunger(a) + s.states.hunger(b));
    if (x.score > 0.85) this.conclude(x, 'attacker');
    else if (x.score < -0.85) this.conclude(x, 'defender');
    else if (rng.chance(0.75 * ramp(x.weary, 0.4, 1.7))) this.conclude(x, x.score > 0.24 ? 'attacker' : x.score < -0.24 ? 'defender' : 'draw');
  }

  private goal(x: War, off: Realm, def: Realm, rng: Rng): Goal | undefined {
    const { w, s } = this;
    s.roads.search(w, [off.capital], Math.max(11, 2.3 * off.reach), (_a, b, d) => (b.realm === off.id ? 0.8 * d : b.realm === def.id ? d : 1.4 * d + 0.3));
    const decisive = x.why === 'succession' || x.why === 'rebellion' || x.why === 'insult' || x.why === 'glory';
    let best: Goal | undefined;
    let most = 0;
    for (const id of def.towns) {
      const days = s.roads.far(id);
      if (days === Infinity) continue;
      const from = s.roads.before(id);
      // What lies behind the front has to wait until the front has moved.
      if (from >= 0 && w.town(from).realm === def.id) continue;
      const t = w.town(id);
      let v = (300 + t.pop) / (1 + days / (0.5 * off.reach));
      if (id === def.capital) v *= decisive ? 2.6 : 1.3;
      if (x.taken.includes(id)) v *= 1.6;
      v *= (0.45 + rng.float()) / (1 + States.garrison(w, t) / (1 + s.states.power(off, days)));
      if (v > most) {
        most = v;
        best = { town: t, from: from >= 0 ? w.town(from) : undefined, days };
      }
    }
    return best;
  }

  /** Who leads: a ruler in his strength who likes it, else a general. Villages that go out under their elders have none (-1). */
  commander(r: Realm): PersonId | -1 {
    const { w, s } = this;
    const age = w.age(r.ruler);
    const p = w.persons[r.ruler]!;
    const small = r.kind === 'chiefdom' || r.kind === 'confederation';
    if (r.ward < 0 && p.sex === 'm' && age >= 17 && age < 62 && (small || p.traits.martial > 0.52)) return r.ruler;
    if (r.kind === 'chiefdom') return -1;
    const g = s.rulers.appoint(r);
    return g >= 0 ? g : r.ruler;
  }

  private skill(who: PersonId | -1): number {
    if (who < 0) return 0.92;
    const { traits, deeds } = { traits: this.w.persons[who]!.traits, deeds: this.w.life(who).deeds };
    return (0.75 + 0.5 * traits.martial) * (1 + 0.04 * Math.min(4, deeds.won));
  }

  /** Those who are bound to come when a state is at war, and what they bring. */
  private friends(r: Realm, against: Realm): number {
    const { w, s } = this;
    let men = 0;
    for (const v of r.vassals) if (v !== against.id) men += 0.45 * s.states.power(w.realm(v), 4);
    if (r.overlord >= 0 && r.overlord !== against.id) men += 0.35 * s.states.power(w.realm(r.overlord), 8);
    for (const [q, p] of r.pacts) if (p.kind === 'alliance' && q !== against.id && w.realm(q).alive && w.realm(q).wars.length === 0) men += 0.35 * s.states.power(w.realm(q), 7);
    return men;
  }

  private march(x: War, off: Realm, def: Realm, goal: Goal, sign: 1 | -1, rng: Rng): void {
    const { w, s } = this;
    const { town: t, days } = goal;
    const at = def.towns.indexOf(t.id);
    const home = at >= 0 ? def.far[at]! : 6;
    const lead = this.commander(off);
    const guard = this.commander(def);
    const force = s.states.power(off, days) * this.skill(lead) + this.friends(off, def);
    let host = s.states.power(def, home) * this.skill(guard) + this.friends(def, off);
    const rough = ramp(w.geo.rough[t.li]!, 1.5, 5);
    let lost = false;
    // Whoever is hopelessly weaker stays behind the walls.
    if (host > 0.3 * force && rng.chance(0.8)) {
      const hard = host * (1.05 + 0.5 * rough);
      const win = rng.chance(dpow(force, 1.7) / (dpow(force, 1.7) + dpow(hard, 1.7)));
      this.battle(x, off, def, lead, guard, win, goal, force, host, rng);
      x.score += sign * (win ? 0.2 : -0.24);
      lost = !win;
      host *= win ? 0.45 : 1;
      if (!off.alive || !def.alive) return;
    }
    if (lost) return;
    const wall = States.garrison(w, t) + 0.3 * host;
    const months = 1 + Math.min(17, Math.floor(rng.exponential(1.5 + 5 * t.wall + 2 * rough)));
    const p = dpow(force * 0.75, 1.5) / (dpow(force * 0.75, 1.5) + dpow(wall, 1.5));
    const taken = rng.chance(p * (months > 11 ? 0.7 : 1));
    t.sieges++;
    t.hunger = clamp01(t.hunger + 0.05 * months);
    // A place that opens its gates within weeks was not besieged; what follows tells the story.
    if (months >= 4 || (!taken && t.pop > 900)) x.last = w.log({ t: 'siege', war: x.id, settlement: t.id, by: off.id, taken, months }, 0.1 + 0.25 * ramp(t.pop, 1500, 30_000) + (months > 11 ? 0.1 : 0), [x.last]);
    const siege = x.last;
    if (!taken) {
      off.bled = clamp01(off.bled + 0.05 + 0.012 * months);
      x.weary += 0.05 * months;
      x.score -= sign * 0.08;
      strike(w, t, siege, 'war', 0.3);
      return;
    }
    this.capture(x, off, def, t, days, months, siege, sign, rng);
  }

  private battle(x: War, off: Realm, def: Realm, lead: PersonId | -1, guard: PersonId | -1, win: boolean, goal: Goal, force: number, host: number, rng: Rng): void {
    const { w, s } = this;
    const cell = this.field(goal, rng);
    const blood = rng.range(0.05, 0.16);
    const dead = Math.round(blood * (0.7 * Math.min(force, host) + 0.3 * Math.max(force, host)) * (1.1 + 0.6 * rng.float()));
    const [victor, beaten] = win ? [off, def] : [def, off];
    const [hero, loser] = win ? [lead, guard] : [guard, lead];
    victor.bled = clamp01(victor.bled + 0.5 * blood);
    beaten.bled = clamp01(beaten.bled + 1.6 * blood);
    const yearDays = w.planet.sky.yearDays;
    const north = w.planet.grid.lat[cell]! >= 0;
    const day = Math.floor((rng.range(0.28, 0.72) + (north ? 0 : 0.5)) * yearDays) % Math.floor(yearDays);
    // Forty dead in a hayfield are remembered in two villages, and there only as part of the quarrel.
    if (dead >= 60 || (hero >= 0 && loser >= 0))
      x.last = w.log(
        { t: 'battle', war: x.id, cell, near: goal.town.id, winner: victor.id, loser: beaten.id, dead, commanders: [hero, loser] },
        0.08 + 0.3 * Math.min(1, dead / 12_000) + 0.08 * Math.max(s.rulers.renown(off), s.rulers.renown(def)),
        [x.last],
        day,
      );
    const event = x.last;
    if (hero >= 0) w.life(hero).deeds.won++;
    if (loser >= 0) w.life(loser).deeds.lost++;
    victor.spirit = clamp(victor.spirit + 0.015, 0, 0.97);
    beaten.right = clamp01(beaten.right - (loser === beaten.ruler ? 0.08 : 0.04));
    victor.right = clamp01(victor.right + (hero === victor.ruler ? 0.07 : -0.02));
    beaten.calm = clamp01(beaten.calm - 0.03);
    if (rng.chance(0.15)) this.slain(beaten, loser, event);
    else if (rng.chance(0.03)) this.slain(victor, hero, event);
  }

  private slain(r: Realm, who: PersonId | -1, event: EventId): void {
    if (who < 0) return;
    if (who === r.ruler) this.s.rulers.fall(r, 'battle', [event]);
    else this.s.rulers.kill(who, 'battle', -1, [event], 0.08);
  }

  /** Where the armies meet: on the road, or at sea when both have ships. */
  private field(goal: Goal, rng: Rng): CellId {
    const { w } = this;
    const l = goal.from ? linkTo(goal.from, goal.town.id) : undefined;
    if (!l || l.path.length < 3) return goal.town.cell;
    const start = Math.floor(l.path.length * rng.range(0.35, 0.85));
    if (l.wet > 0.4 && rng.chance(0.5)) return l.path[start]!;
    for (let k = start; k < l.path.length; k++) if (w.planet.land[l.path[k]!]) return l.path[k]!;
    return goal.town.cell;
  }

  private capture(x: War, off: Realm, def: Realm, t: Town, days: number, months: number, siege: EventId, sign: 1 | -1, rng: Rng): void {
    const { w, s } = this;
    const lord = w.persons[off.ruler]!.traits;
    const grudge = off.grudges.get(def.id)?.weight ?? 0;
    const kin = w.kinship(off.people, t.people);
    const seat = t.id === def.capital;
    const own = x.taken.includes(t.id) && t.rec.rule.some((q) => q.polity === off.id && q.from > x.start - 60);
    const fury = clamp01(0.18 + 0.45 * grudge + 0.3 * (lord.martial - lord.just) + 0.03 * months + (seat ? 0.12 : 0) - 0.25 * kin + (off.kind === 'confederation' ? 0.2 : 0) - (own ? 0.5 : 0));
    const event = rng.chance(0.25 + 0.7 * fury) ? this.sack(t, off, x.id, fury, [siege], rng) : siege;
    x.last = event;
    x.score += sign * (seat ? 0.5 : 0.2 + 0.15 * ramp(t.pop, 1000, 20_000));
    off.wealth += 0.25 + 0.6 * ramp(t.pop, 1000, 30_000);
    const { deeds } = w.life(off.ruler);
    deeds.taken++;
    s.states.hold(def, off.id, 0.25 + 0.4 * fury, event);
    off.burden = Math.max(0, off.burden - 0.05);

    const liberation = x.why === 'rebellion' && x.attacker === off.id;
    const room = off.towns.length < HOLD[off.kind];
    const near = days < 1.05 * off.reach;
    if (t.pop < HAMLET) {
      // There is nothing left to rule.
    } else if (liberation || own || (near && room && x.why !== 'succession' && x.why !== 'insult') || (near && room && rng.chance(0.4))) {
      const from = def.id;
      s.states.take(t, off);
      off.conquests++;
      x.taken.push(t.id);
      const taken = w.log({ t: 'conquest', settlement: t.id, by: off.id, from }, 0.1 + 0.35 * ramp(t.pop, 1200, 25_000) + (seat && def.kind !== 'chiefdom' ? 0.1 : 0), [event]);
      x.last = taken;
      const patron = w.town(off.capital).rec.patron;
      if (kin < 0.6 && rng.chance(0.15 + 0.3 * lord.pious)) bringGod(w, patron, off.people, t, [taken], 0.12 + 0.12 * ramp(t.pop, 1500, 30_000));
    }
    if (seat || def.towns.length === 0) this.headless(x, off, def, event, rng);
  }

  /** The enemy's seat has fallen. */
  private headless(x: War, off: Realm, def: Realm, event: EventId, rng: Rng): void {
    const { w, s } = this;
    if (!def.alive) return;
    const claimant = x.claimant;
    if (claimant >= 0 && w.living(claimant) && x.attacker === off.id && def.towns.length > 0) {
      s.rulers.install(def, claimant, [event]);
      if (def.alive && w.realm(off.id).alive) this.bind(def, off, [event], rng);
      this.conclude(x, 'attacker', true);
      return;
    }
    const caught = rng.chance(0.45);
    if (def.towns.length === 0) {
      s.states.finish(def, 'conquest', off.id, [event], caught ? 'killed' : 'end-of-state');
      return;
    }
    if (caught) s.rulers.fall(def, 'killed', [event]);
    if (def.alive) s.states.regroup(def, 'conquest', off.id, [event]);
  }

  /** What an army does to a town it has broken into. */
  sack(t: Town, by: Realm | undefined, war: number, fury: number, causes: EventId[], rng: Rng, raiders = -1): EventId {
    const { w } = this;
    const burned = rng.chance(0.18 + 0.62 * fury);
    const share = rng.range(0.03, 0.1) + 0.22 * fury * rng.float();
    const dead = Math.round(share * t.pop);
    const seat = t.realm >= 0 && w.realm(t.realm).capital === t.id && w.realm(t.realm).kind !== 'chiefdom';
    const event =
      by || raiders < 0
        ? w.log({ t: 'sack', war, settlement: t.id, by: by?.id ?? -1, burned, dead }, 0.12 + 0.4 * ramp(t.pop, 1200, 25_000) + (seat ? 0.14 : 0) + (burned ? 0.1 : 0), causes)
        : w.log({ t: 'raid', settlement: t.id, by: raiders }, 0.08 + 0.3 * ramp(t.pop, 1200, 25_000) + (seat ? 0.08 : 0) + (burned ? 0.06 : 0), causes);
    t.pop -= dead;
    t.pop *= 1 - (burned ? 0.3 : 0.08) - 0.2 * fury;
    t.wall *= burned ? 0.35 : 0.75;
    t.trade *= burned ? 0.4 : 0.75;
    t.order *= burned ? 0.93 : 0.98;
    t.hunger = clamp01(t.hunger + (burned ? 0.35 : 0.15));
    strike(w, t, event, 'war', 1);
    if (by) {
      const { deeds } = w.life(by.ruler);
      if (burned) deeds.burned++;
    }
    for (const work of t.rec.works) {
      if (!standing(work)) continue;
      if (work.kind === 'wall') {
        if (burned && w.chance(0.5, 'raze', w.year, work.id)) work.history.push({ year: w.year, what: 'demolished' });
      } else if (work.kind === 'canal') continue;
      else if (work.kind === 'stela') {
        // Stone does not burn, but it can be thrown down.
        if (w.chance(burned ? 0.35 : 0.1, 'topple', w.year, work.id)) work.history.push({ year: w.year, what: 'demolished' });
      } else if (work.kind === 'tomb') {
        if (w.chance(burned ? 0.4 : 0.25, 'rob', w.year, work.id)) work.history.push({ year: w.year, what: 'robbed' });
      } else if (burned && w.chance(0.62, 'burn', w.year, work.id)) work.history.push({ year: w.year, what: 'burned' });
      else if ((work.kind === 'temple' || work.kind === 'palace') && w.chance(0.3, 'rob', w.year, work.id)) work.history.push({ year: w.year, what: 'robbed' });
    }
    this.ravage(t, burned ? 0.4 : 0.2);
    // Some places are not worth coming back to; the few who try give up by the next winter.
    if (burned && rng.chance((0.1 + 0.5 * fury) * ramp(t.pop, 2600, 300))) t.pop = Math.min(t.pop, 0.4 * HAMLET);
    return event;
  }

  /** Fields around a stricken town lie waste for years. */
  private ravage(t: Town, share: number): void {
    const { geo, serves, servesDays, stress } = this.w;
    for (let i = 0; i < geo.n; i++) if (serves[i] === t.id && servesDays[i]! < 2.2) stress[i] = clamp01(stress[i]! + share);
  }

  /** A rising that failed. */
  punish(r: Realm, t: Town, cause: EventId): void {
    const { w } = this;
    const rng = w.rng.fork('punish', t.id, w.year);
    const { just, martial } = w.persons[r.ruler]!.traits;
    const fury = clamp01(0.35 + 0.4 * martial - 0.5 * just);
    t.sieges++;
    const event = rng.chance(0.25 + 0.5 * fury) ? this.sack(t, r, -1, fury, [cause], rng) : cause;
    t.loyalty = 0.34;
    t.since = w.year;
    const strange = 1 - w.kinship(t.people, r.people);
    if (r.towns.length >= 5 && (r.kind === 'kingdom' || r.kind === 'empire') && rng.chance((0.12 + 0.3 * strange) * (0.5 + fury))) this.deport(r, t, [event], rng);
  }

  /** People who have made trouble in one corner of a realm are set down in another. */
  private deport(r: Realm, t: Town, causes: EventId[], rng: Rng): void {
    const { w } = this;
    const far = r.towns.map((id) => w.town(id)).filter((o) => o !== t && w.kinship(o.people, t.people) < 0.6 && !o.links.some((l) => l.to === t.id));
    if (far.length === 0) return;
    const to = rng.pickWeighted(far, (o) => o.pop + 500)!;
    const people = Math.round(rng.range(0.2, 0.45) * t.pop);
    if (people < 150) return;
    t.pop -= people;
    to.pop += people;
    if (to.rec.quarters.filter((q) => q.to < 0).length < 5 && !to.rec.quarters.some((q) => q.to < 0 && q.home === t.id)) to.rec.quarters.push({ from: w.year, to: -1, comm: t.people, home: t.id });
    w.ties.push({ a: t.people, b: to.people, kind: 'colony', strength: 0.22, from: w.year, until: w.year + 100 });
    w.log({ t: 'deportation', comm: t.people, from: t.id, to: to.id, people, by: r.id }, 0.2 + 0.3 * ramp(people, 300, 8000), causes);
  }

  conclude(x: War, outcome: Outcome, final = false): void {
    const { w, s } = this;
    if (x.over) return;
    x.over = true;
    w.liveWars = w.liveWars.filter((y) => y !== x);
    const a = w.realm(x.attacker);
    const b = w.realm(x.defender);
    for (const r of [a, b]) {
      r.wars = r.wars.filter((id) => id !== x.id);
      r.lastWar = w.year;
    }
    const e = w.events[x.event] as HEvent & { t: 'war' };
    e.endYear = w.year;
    e.outcome = outcome;
    e.weight = round2(Math.min(1, e.weight + 0.05 * Math.min(6, x.taken.length) + (w.year - x.start > 8 ? 0.1 : 0)));
    if (final || !a.alive || !b.alive) return;
    if (outcome === 'draw') this.settle(x, a, b, 0);
    else {
      const [victor, loser] = outcome === 'attacker' ? [a, b] : [b, a];
      victor.spirit = clamp(victor.spirit + 0.03, 0, 0.97);
      victor.right = clamp01(victor.right + 0.1);
      loser.right = clamp01(loser.right - 0.12);
      loser.calm = clamp01(loser.calm - 0.08);
      this.settle(x, victor, loser, clamp01(Math.abs(x.score)));
    }
    s.states.refresh(a);
    s.states.refresh(b);
  }

  /** Peace, and what it costs the one who asks for it. */
  private settle(x: War, victor: Realm, loser: Realm, edge: number): void {
    const { w, s } = this;
    const rng = w.rng.fork('peace', x.id);
    const seat = w.town(loser.capital);
    const terms: TreatyTerm[] = [];
    const strong = victor.levy > 1.15 * loser.levy;
    const days = s.states.neighbours(victor).find((n) => n.realm === loser)?.days ?? 9;
    if (edge > 0.45 && strong && loser.overlord < 0 && victor.overlord !== loser.id && days < 1.5 * victor.reach && rng.chance(0.75)) {
      this.bind(loser, victor, [x.last, x.event], rng);
      return;
    }
    const front = x.taken.length > 0 ? w.town(x.taken[x.taken.length - 1]!) : seat;
    const mark = landmarkAt(w, front.li, ['river', 'range', 'peak', 'volcano', 'lake', 'marsh', 'cape', 'forest', 'valley', 'desert']);
    if (mark) terms.push({ t: 'border', landmark: mark.id });
    if (edge > 0.25) {
      const good = this.levyGood(seat);
      terms.push({ t: 'tribute', good, amount: this.amount(loser, good, 0.5 + edge, rng), payer: loser.id });
      victor.wealth += 0.3;
      loser.wealth = Math.max(0, loser.wealth - 0.3);
      if (rng.chance(0.3)) {
        const kid = childrenOf(w, loser.ruler).find((k) => w.year - k.born >= 5 && w.year - k.born < 20);
        if (kid) terms.push({ t: 'hostage', person: raise(w, loser.ruler, kid) });
      }
    } else if (rng.chance(0.4)) terms.push({ t: 'return-captives' });
    const wedding = edge < 0.4 && rng.chance(0.4) ? s.policy.marry(victor, loser, [x.last]) : undefined;
    if (wedding) terms.push(wedding);
    const years = rng.between(8, 30);
    terms.push({ t: 'years', n: years });
    const event = w.log({ t: 'treaty', a: victor.id, b: loser.id, kind: 'peace', terms }, 0.12 + 0.2 * Math.max(s.rulers.renown(victor), s.rulers.renown(loser)), [x.last, x.event]);
    for (const [r, q] of [[victor, loser], [loser, victor]] as const) r.pacts.set(q.id, { kind: 'peace', until: w.year + years, event });
    s.states.hold(loser, victor.id, 0.25 + 0.5 * edge, x.last);
  }

  /** One state bows to another. */
  bind(loser: Realm, victor: Realm, causes: EventId[], rng: Rng): EventId {
    const { w, s } = this;
    s.states.setOverlord(loser, victor);
    const seat = w.town(loser.capital);
    const good = this.levyGood(seat);
    const amount = this.amount(loser, good, 1.2, rng);
    const terms: TreatyTerm[] = [{ t: 'tribute', good, amount, payer: loser.id }, { t: 'mutual-aid' }];
    const kid = rng.chance(0.4) ? childrenOf(w, loser.ruler).find((k) => w.year - k.born >= 4 && w.year - k.born < 22) : undefined;
    if (kid) terms.push({ t: 'hostage', person: raise(w, loser.ruler, kid) });
    const event = w.log({ t: 'treaty', a: victor.id, b: loser.id, kind: 'vassalage', terms }, 0.16 + 0.25 * s.rulers.renown(victor), causes);
    w.log({ t: 'tribute', from: loser.id, to: victor.id, goods: [{ good, amount }] }, 0.08 + 0.12 * s.rulers.renown(victor), [event]);
    s.states.hold(loser, victor.id, 0.3, event);
    loser.pacts.delete(victor.id);
    victor.pacts.delete(loser.id);
    return event;
  }

  /** The dearest thing a town can lay hands on. */
  levyGood(t: Town): Good {
    return PRECIOUS.find((g) => t.has.has(g)) ?? 'grain';
  }

  /** Talents of metal, bales, jars or measures: scaled so that dear things come in small numbers. */
  amount(r: Realm, good: Good, factor: number, rng: Rng): number {
    const dear = PRECIOUS.indexOf(good);
    const scale = dear < 0 || dear > 13 ? 60 : dear < 2 ? 1 : dear < 7 ? 6 : 14;
    const raw = scale * factor * (2 + r.people0 / 12_000) * rng.range(0.6, 1.4);
    const step = raw > 1000 ? 100 : raw > 100 ? 10 : raw > 20 ? 5 : 1;
    return Math.max(1, Math.round(raw / step) * step);
  }
}
