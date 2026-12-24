/**
 * What rulers decide in ordinary years: whom to fight, whom to marry, what to build, whom to send overseas, what to
 * reform. Every decision has a reason that is written down with it.
 */
import { clamp01, dexp, dpow, ramp, type Rng } from '../kernel/index.ts';
import { plant } from './demography.ts';
import { bringGod, godsOf } from './faith.ts';
import { landmarkAt } from './naming.ts';
import { bringUp, childrenOf, newcomer, raise, siblingsOf, wed } from './persons.ts';
import type { Sim } from './sim.ts';
import { States } from './states.ts';
import { HAMLET } from './towns.ts';
import type { EventId, Good, HEvent, PersonId, TreatyTerm, WarCause, Work } from './types.ts';
import { note, TECH, type Realm, type Town, type World } from './world.ts';
import { standing } from './weather.ts';

interface Motive {
  why: WarCause;
  force: number;
  causes: EventId[];
  claimant?: PersonId;
}

/** Goods a state would fight over. */
const STRATEGIC: Good[] = ['tin', 'copper', 'iron', 'silver', 'gold', 'salt', 'timber', 'horse'];

export class Policy {
  private readonly s: Sim;
  private readonly w: World;

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
  }

  yearly(r: Realm): void {
    const { w } = this;
    const rng = w.rng.fork('policy', r.id, w.year);
    this.obey(r, rng);
    if (r.wars.length === 0 && r.calm > 0.3) this.quarrel(r, rng);
    if (!r.alive) return;
    if (rng.chance(0.035)) this.court(r, rng);
    this.build(r, rng);
    if (r.kind !== 'chiefdom' && rng.chance(0.012)) this.reform(r, rng);
    if (rng.chance(0.02)) this.colonise(r, rng);
    if (r.wars.length === 0 && rng.chance(0.03 + 0.05 * r.spirit)) this.gather(r, rng);
  }

  // -- Lords and vassals --------------------------------------------------------------------------------------------

  /** A vassal pays as long as it must. */
  private obey(r: Realm, rng: Rng): void {
    const { w, s } = this;
    if (r.overlord < 0) return;
    const lord = w.realm(r.overlord);
    lord.wealth = Math.min(4, lord.wealth + 0.012 * ramp(r.people0 / Math.max(1, lord.people0), 0, 1));
    if (r.wars.length > 0) return;
    const ratio = r.levy / Math.max(1, s.states.power(lord, 5));
    const { martial, just } = w.persons[r.ruler]!.traits;
    const p = 0.055 * ramp(ratio, 0.35, 1.6) * (0.5 + martial) * (lord.wars.length > 0 ? 1.8 : 1) * (lord.kind === 'league' ? 0.6 : 1) * (1.5 - lord.calm);
    if (!rng.chance(p)) {
      // Loyal vassals become provinces when their lord is strong and their own line is weak.
      if (lord.kind !== 'league' && ratio < 0.25 && w.year - (r.rec.overlord[r.rec.overlord.length - 1]?.from ?? w.year) > 40 && lord.towns.length < 40 && rng.chance(0.006 * lord.spirit)) s.rulers.annex(lord, r, 'union', []);
      return;
    }
    if (just > 0.6 && rng.chance(0.4)) return;
    s.states.setOverlord(r, undefined);
    const event = w.log({ t: 'rebellion', polity: lord.id, settlement: r.capital, leader: r.ruler, success: true }, 0.16 + 0.2 * s.rulers.renown(lord), [r.grudges.get(lord.id)?.event ?? -1, lord.shock]);
    s.states.hold(lord, r.id, 0.45, event);
    if (lord.wars.length === 0 && rng.chance(0.75 * clamp01(0.5 + 0.5 * lord.calm))) s.wars.declare(lord, r, 'tribute', [event]);
  }

  // -- War ----------------------------------------------------------------------------------------------------------

  private quarrel(r: Realm, rng: Rng): void {
    const { w, s } = this;
    const ruler = w.persons[r.ruler]!.traits;
    const temper = 0.35 + 1.1 * ruler.martial - 0.35 * ruler.just;
    const appetite = (0.012 + 0.02 * r.spirit) * temper * (0.4 + r.calm) * (1 - 0.7 * r.bled) * (w.year - r.lastWar < 6 ? 0.35 : 1);
    if (!rng.chance(Math.min(0.5, 3.2 * appetite))) return;
    // Those who are thinking of war look round for one.
    const near = s.states.neighbours(r).slice(0, 7);
    let best: { q: Realm; m: Motive } | undefined;
    let most = 0;
    for (const { realm: q, days } of near) {
      if (q.overlord === r.id || r.overlord === q.id || (r.overlord >= 0 && q.overlord === r.overlord)) continue;
      const lord = q.overlord >= 0 ? w.realm(q.overlord) : undefined;
      const strength = s.states.power(r, days) / Math.max(1, s.states.power(q, 1) + (lord ? 0.5 * s.states.power(lord, 6) : 0));
      // Kings are poor judges of other people's armies.
      const odds = strength * dexp(rng.gauss(0.05, 0.35));
      const nerve = ramp(odds, 0.55, 2.2);
      if (nerve <= 0) continue;
      const m = this.motive(r, q, days, rng);
      if (!m) continue;
      const pact = r.pacts.get(q.id);
      const oath = pact ? (pact.kind === 'peace' ? 0.18 : 0.1) * (1.6 - ruler.just) : 1;
      const v = nerve * m.force * oath * (1 - 0.35 * w.kinship(r.people, q.people) * ruler.just);
      if (v > most) {
        most = v;
        best = { q, m };
      }
    }
    if (!best || !rng.chance(clamp01(0.3 + 0.8 * most) * ramp(most, 0.05, 0.4))) return;
    s.wars.declare(r, best.q, best.m.why, best.m.causes, best.m.claimant ?? -1);
  }

  /** The strongest reason `r` has to attack `q`, or none. */
  private motive(r: Realm, q: Realm, days: number, rng: Rng): Motive | undefined {
    const { w } = this;
    const ruler = w.persons[r.ruler]!.traits;
    const seat = w.town(r.capital);
    const list: Motive[] = [];
    const g = r.grudges.get(q.id);
    if (g && g.weight > 0.12) list.push({ why: 'insult', force: 0.25 + 0.85 * g.weight, causes: [g.event] });
    const claim = w.claims.find((c) => c.host === r.id && c.throne === q.id && w.age(c.person) >= 16 && w.age(c.person) < 60);
    if (claim) list.push({ why: 'succession', force: 0.75, causes: [claim.event], claimant: claim.person });
    const hungry = this.s.states.hunger(r);
    if (hungry > 0.22) list.push({ why: 'hunger', force: 1.2 * hungry + 0.15, causes: [w.year - r.shockYear < 12 ? r.shock : seat.shock.event] });
    // The neighbour sits on something this state cannot do without.
    const theirs = q.towns.map((id) => w.town(id));
    const lacking = STRATEGIC.find((good) => !seat.has.has(good) && theirs.some((t) => t.makes.includes(good)));
    if (lacking) list.push({ why: 'trade', force: 0.32 + 0.25 * ramp(seat.pop, 1500, 15_000), causes: [] });
    const herders = w.folk(r.people).way === 'herder';
    const rich = ramp(theirs.reduce((n, t) => n + t.pop + 0.1 * t.fields, 0) / (1 + days / 4), 1500, 30_000);
    list.push({ why: 'land', force: (0.2 + 0.45 * rich) * (0.6 + 0.6 * r.spirit) * (herders ? 1.3 : 1), causes: [w.year - q.shockYear < 15 ? q.shock : -1] });
    if (ruler.vain > 0.55 && ruler.martial > 0.5 && w.year - r.reignFrom < 10) list.push({ why: 'glory', force: 0.25 + 0.4 * ruler.vain, causes: [] });
    if (ruler.pious > 0.62 && w.kinship(r.people, q.people) < 0.25) {
      const cult = this.sacrilege(r, q);
      if (cult >= 0) list.push({ why: 'faith', force: 0.3 + 0.4 * ruler.pious, causes: [cult] });
    }
    let best: Motive | undefined;
    for (const m of list) {
      m.force *= 0.7 + 0.6 * rng.float();
      if (!best || m.force > best.force) best = m;
    }
    return best;
  }

  /** The last time the other side plundered a town of ours that has a temple, or drove a foreign cult into it. */
  private sacrilege(r: Realm, q: Realm): EventId {
    const { w } = this;
    for (const id of r.towns) {
      const t = w.town(id);
      if (t.shock.kind !== 'war' || t.shock.event < 0 || w.year - t.shock.year > 60) continue;
      const e = w.events[t.shock.event]! as HEvent;
      if (e.t === 'sack' && e.by === q.id && t.rec.works.some((x) => x.kind === 'temple')) return e.id;
    }
    return -1;
  }

  /** Towns without a master, one after the other, are asked whether they would not rather have one. */
  private gather(r: Realm, rng: Rng): void {
    const { w, s } = this;
    if (r.calm < 0.35 || w.dusk > 0.4) return;
    let best: Town | undefined;
    let most = 0;
    let way = 0;
    for (const e of r.rim) {
      if (e.realm >= 0) continue;
      const at = r.towns.indexOf(e.own);
      const days = (at >= 0 ? r.far[at]! : 4) + 0.8 * e.days;
      const t = w.town(e.other);
      if (!t.alive || t.realm >= 0 || days > 0.95 * r.reach || days > 60) continue;
      const v = ((300 + t.pop + 0.05 * t.fields) * (0.5 + w.kinship(t.people, r.people))) / (1 + days / 3);
      if (v > most) {
        most = v;
        best = t;
        way = days;
      }
    }
    if (!best) return;
    const t = best;
    const kin = w.kinship(t.people, r.people);
    const odds = s.states.power(r, way) / Math.max(1, States.garrison(w, t) * (0.7 + 0.6 * t.order));
    if (odds < 0.8) return;
    let cause: EventId = -1;
    // Kin give in to the stronger; strangers want to see the army first.
    if (!rng.chance(ramp(odds, 1, 7) * (0.35 + 0.6 * kin))) {
      r.bled = clamp01(r.bled + 0.08);
      if (!rng.chance(ramp(odds, 0.6, 3))) return;
      t.sieges++;
      const { martial, just } = w.persons[r.ruler]!.traits;
      const fury = clamp01(0.2 + 0.4 * (martial - just) + 0.2 * (1 - kin));
      if (rng.chance(0.15 + 0.5 * fury)) cause = s.wars.sack(t, r, -1, fury, [], rng);
    }
    if (t.pop < HAMLET) return;
    s.states.take(t, r);
    r.conquests++;
    r.burden = Math.max(0, r.burden - 0.03);
    w.life(r.ruler).deeds.taken++;
    w.log({ t: 'conquest', settlement: t.id, by: r.id, from: -1 }, 0.08 + 0.25 * ramp(t.pop, 1500, 30_000), [cause]);
  }

  // -- Courts -------------------------------------------------------------------------------------------------------

  /** Marry somebody of one house to somebody of the other. Returns the clause for a treaty. */
  marry(a: Realm, b: Realm, causes: EventId[]): TreatyTerm | undefined {
    const { w, s } = this;
    const rng = w.rng.fork('wedding', a.id, b.id, w.year);
    if (a.ward >= 0 || b.ward >= 0) return undefined;
    const groom = this.groom(a, rng);
    const bride = this.bride(b, rng);
    const pair = groom >= 0 && bride >= 0 ? { m: groom, f: bride, from: b, to: a } : undefined;
    const g2 = pair ? -1 : this.groom(b, rng);
    const b2 = pair || g2 < 0 ? -1 : this.bride(a, rng);
    const p = pair ?? (b2 >= 0 ? { m: g2, f: b2, from: a, to: b } : undefined);
    if (!p || s.rulers.related(p.m, p.f)) return undefined;
    wed(w, p.m, p.f);
    w.life(p.f).realm = p.to.id;
    // Children come from now on.
    const husband = w.life(p.m);
    if (!husband.settled) husband.settled = true;
    bringUp(w, p.m, p.f, Math.max(w.year, w.persons[p.f]!.born + 16), rng.fork('children'));
    if (p.m === p.to.ruler) w.persons[p.f]!.roles.push({ from: w.year, to: -1, role: 'consort', at: p.to.capital, polity: p.to.id });
    const event = w.log({ t: 'marriage', a: p.m, b: p.f, between: [p.to.id, p.from.id] }, 0.1 + 0.2 * Math.max(s.rulers.renown(a), s.rulers.renown(b)), causes);
    if (a.people !== b.people) w.ties.push({ a: a.people, b: b.people, kind: 'marriage', strength: 0.08, from: w.year, until: w.year + 40 });
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const g = x.grudges.get(y.id);
      if (g) g.weight *= 0.5;
    }
    // A princess brings her gods with her.
    if (rng.chance(0.3)) bringGod(w, w.town(p.from.capital).rec.patron, p.from.people, w.town(p.to.capital), [event], 0.12);
    return { t: 'marriage', person: p.f, to: p.m };
  }

  private groom(r: Realm, rng: Rng): PersonId {
    const { w } = this;
    const p = w.persons[r.ruler]!;
    const son = childrenOf(w, r.ruler).find((k) => k.sex === 'm' && w.year - k.born >= 16 && w.year - k.born < 30 && (k.id < 0 || w.persons[k.id]!.spouses.length === 0));
    if (son && rng.chance(0.6)) return raise(w, r.ruler, son);
    if (p.sex === 'm' && w.age(r.ruler) >= 17 && w.age(r.ruler) < 50 && p.spouses.filter((x) => w.living(x)).length < 2) return r.ruler;
    return son ? raise(w, r.ruler, son) : -1;
  }

  private bride(r: Realm, rng: Rng): PersonId {
    const { w } = this;
    const daughter = childrenOf(w, r.ruler).find((k) => k.sex === 'f' && w.year - k.born >= 15 && w.year - k.born < 28 && (k.id < 0 || w.persons[k.id]!.spouses.length === 0));
    if (daughter) return raise(w, r.ruler, daughter);
    const sister = siblingsOf(w, r.ruler).find((h) => h.kid.sex === 'f' && w.year - h.kid.born >= 15 && w.year - h.kid.born < 28 && (h.kid.id < 0 || w.persons[h.kid.id]!.spouses.length === 0));
    return sister && rng.chance(0.7) ? raise(w, sister.parent, sister.kid) : -1;
  }

  /** Peaceful dealings with a neighbour: friendship, marriage, trade, a league. */
  private court(r: Realm, rng: Rng): void {
    const { w, s } = this;
    const near = s.states.neighbours(r).filter((n) => !r.wars.some((x) => w.wars[x]!.attacker === n.realm.id || w.wars[x]!.defender === n.realm.id));
    if (near.length === 0 || r.wars.length > 0) return;
    const pick = rng.pick(near.slice(0, 6));
    const q = pick.realm;
    if (q.overlord === r.id || r.overlord === q.id || r.kind === 'chiefdom' || q.kind === 'chiefdom') return;
    const warm = 0.25 + 0.4 * w.kinship(r.people, q.people) - (r.grudges.get(q.id)?.weight ?? 0) - (q.grudges.get(r.id)?.weight ?? 0);
    const old = r.pacts.get(q.id);
    // A common enemy makes friends faster than anything else.
    const enemy = near.find((n) => n.realm !== q && (r.grudges.get(n.realm.id)?.weight ?? 0) > 0.25 && ((q.grudges.get(n.realm.id)?.weight ?? 0) > 0.2 || n.realm.levy > 1.5 * q.levy));
    if (this.league(r, near, rng)) return;
    if (!rng.chance(clamp01(warm + (enemy ? 0.4 : 0)))) return;
    const terms: TreatyTerm[] = [];
    const wedding = rng.chance(0.5) ? this.marry(r, q, [enemy ? r.grudges.get(enemy.realm.id)!.event : -1]) : undefined;
    if (wedding) terms.push(wedding);
    if (old && old.kind !== 'peace') return;
    const kind = enemy || rng.chance(0.25) ? 'alliance' : rng.chance(0.6) ? 'trade' : 'border';
    const seat = w.town(r.capital);
    const other = w.town(q.capital);
    if (kind === 'alliance') terms.push({ t: 'mutual-aid' });
    if (kind === 'trade') {
      const good = other.makes.find((g) => !seat.makes.includes(g)) ?? seat.makes.find((g) => !other.makes.includes(g));
      if (!good) return;
      terms.push({ t: 'free-passage', good });
    }
    if (kind === 'border') {
      const edge = r.rim.find((e) => e.realm === q.id);
      const mark = edge ? landmarkAt(w, w.town(edge.other).li, ['river', 'range', 'peak', 'volcano', 'lake', 'marsh', 'forest', 'valley', 'desert']) : undefined;
      if (!mark) return;
      terms.push({ t: 'border', landmark: mark.id });
    }
    const years = rng.between(15, 50);
    terms.push({ t: 'years', n: years });
    const event = w.log({ t: 'treaty', a: r.id, b: q.id, kind, terms }, 0.08 + 0.2 * Math.max(s.rulers.renown(r), s.rulers.renown(q)), [enemy ? r.grudges.get(enemy.realm.id)!.event : -1, old?.event ?? -1]);
    const lasting = { kind: kind === 'border' ? 'peace' : kind, until: w.year + years, event } as const;
    r.pacts.set(q.id, { ...lasting });
    q.pacts.set(r.id, { ...lasting });
  }

  /** Cities of one tongue that live by trade and fear the same neighbour bind themselves together. */
  private league(r: Realm, near: { realm: Realm; days: number }[], rng: Rng): boolean {
    const { w, s } = this;
    if (r.kind !== 'city-state' || r.overlord >= 0 || r.vassals.length > 0) return false;
    const seat = w.town(r.capital);
    if (seat.trade < 0.25 * seat.pop) return false;
    const threat = near.find((n) => n.realm.levy > 2 * r.levy && w.kinship(n.realm.people, r.people) < 0.7);
    if (!threat || !rng.chance(0.5)) return false;
    const members = near.map((n) => n.realm).filter((q) => q.kind === 'city-state' && q.overlord < 0 && q.vassals.length === 0 && q.levy < 1.4 * r.levy && w.kinship(q.people, r.people) > 0.6 && (r.grudges.get(q.id)?.weight ?? 0) < 0.4 && q.wars.length === 0);
    if (members.length < 2) return false;
    const cause = r.grudges.get(threat.realm.id)?.event ?? threat.realm.shock;
    r.kind = 'league';
    note(r.rec.kind, { from: w.year, what: 'league' });
    for (const q of members.slice(0, 5)) {
      const event = w.log({ t: 'treaty', a: r.id, b: q.id, kind: 'alliance', terms: [{ t: 'mutual-aid' }, { t: 'free-passage', good: seat.makes[0] ?? 'grain' }] }, 0.2, [cause]);
      s.states.setOverlord(q, r);
      q.pacts.delete(r.id);
      r.pacts.delete(q.id);
      if (q.shock < 0) q.shock = event;
    }
    return true;
  }

  // -- Works --------------------------------------------------------------------------------------------------------

  private build(r: Realm, rng: Rng): void {
    const { w, s } = this;
    const { builder, vain, pious } = w.persons[r.ruler]!.traits;
    if (r.wealth < 0.35 || w.year - r.lastBuilt < 4) return;
    if (!rng.chance((r.kind === 'chiefdom' ? 0.003 : 0.009) + 0.035 * builder * ramp(r.wealth, 0.3, 1.6) * (r.kind === 'chiefdom' ? 0.15 : 1))) return;
    const seat = w.town(r.capital);
    const f = w.folk(r.people);
    const has = (t: Town, kind: Work['kind']): boolean => t.rec.works.some((x) => x.kind === kind && standing(x));
    const temples = seat.rec.works.reduce((n, x) => n + (x.kind === 'temple' ? 1 : 0), 0);
    const ruin = (t: Town, kind: Work['kind']): boolean => t.rec.works.some((x) => x.kind === kind && !standing(x));
    const border = r.rim.filter((e) => e.realm >= 0 && (r.grudges.get(e.realm)?.weight ?? 0) > 0.2).map((e) => w.town(e.own));
    const exposed = [...border, seat].find((t) => t.wall < 0.35 && t.pop > 600);
    const kings = w.town(r.capital).rec.works.some((x) => x.kind === 'stela' && x.by === r.ruler);
    const won = w.life(r.ruler).deeds.won + w.life(r.ruler).deeds.taken;
    const options: { t: Town; kind: Work['kind']; v: number; cost: number }[] = [
      { t: seat, kind: 'palace', v: has(seat, 'palace') ? 0 : 1.4, cost: 0.5 },
      { t: seat, kind: 'temple', v: (!has(seat, 'temple') ? 1.2 : temples < 1 + 4 * ramp(seat.pop, 3000, 40_000) ? 0.25 : 0) * (0.4 + pious) + (ruin(seat, 'temple') ? 0.8 : 0), cost: 0.45 },
      { t: exposed ?? seat, kind: 'wall', v: exposed ? 1.1 + (r.shockYear > w.year - 15 ? 0.6 : 0) : 0, cost: 0.4 },
      { t: seat, kind: 'archive', v: r.letters >= 0 && !has(seat, 'archive') ? 1.6 : 0, cost: 0.15 },
      { t: seat, kind: 'granary', v: !has(seat, 'granary') ? 0.25 + 2 * seat.hunger : 0, cost: 0.15 },
      { t: seat, kind: 'canal', v: seat.onRiver && f.tech[TECH.irrigation]! >= 0 && w.geo.flood[seat.li]! > 3 * w.geo.grid.areaKm2[seat.cell]! ? (has(seat, 'canal') ? 0.3 : 0.9) : 0, cost: 0.4 },
      { t: seat, kind: 'harbour', v: w.planet.coastal[seat.cell] && f.tech[TECH.sail]! >= 0 && !has(seat, 'harbour') ? 0.8 : 0, cost: 0.35 },
      { t: seat, kind: 'tomb', v: w.age(r.ruler) > 42 && !seat.rec.works.some((x) => x.kind === 'tomb' && x.by === r.ruler) ? 0.15 + 0.7 * vain : 0, cost: 0.4 },
      { t: seat, kind: 'stela', v: r.kind !== 'chiefdom' && r.letters >= 0 && !kings ? 0.25 + (won > 0 ? 1.5 : 0.3) * vain : 0, cost: 0.08 },
    ];
    // Another town of the realm, too, sees something of its king now and then.
    if (r.towns.length > 2) {
      const t = w.town(r.towns[rng.int(r.towns.length)]!);
      if (t !== seat && t.pop > 900) options.push({ t, kind: 'temple', v: has(t, 'temple') ? 0.1 : 0.5 + 0.5 * pious, cost: 0.3 });
    }
    const o = options[rng.weighted(options.map((x) => (x.cost <= r.wealth ? x.v : 0)))];
    if (!o) return;
    r.wealth -= o.cost;
    r.lastBuilt = w.year;
    w.life(r.ruler).deeds.built++;
    r.right = clamp01(r.right + 0.02);
    const causes: EventId[] = o.kind === 'wall' || (o.kind === 'stela' && won > 0) ? [w.year - r.shockYear < 25 ? r.shock : -1] : o.kind === 'granary' ? [seat.shock.event] : [];
    s.towns.build(w, o.t, o.kind, r.ruler, o.kind === 'temple' ? this.dedicatee(o.t, r, rng) : undefined, causes);
  }

  /** A town's own god, unless the ruler has another in mind and there is room for a second house. */
  private dedicatee(t: Town, r: Realm, rng: Rng): number {
    const { w } = this;
    const first = t.rec.works.some((x) => x.kind === 'temple' && x.deity === t.rec.patron);
    if (!first || rng.chance(0.35)) return t.rec.patron;
    return rng.pickWeighted(godsOf(w, r.people), (_, i) => 1 / (1 + i)) ?? t.rec.patron;
  }

  // -- Reforms ------------------------------------------------------------------------------------------------------

  private reform(r: Realm, rng: Rng): void {
    const { w, s } = this;
    const p = w.persons[r.ruler]!.traits;
    const calendar = w.communities[r.people]!.calendar;
    const l = r.letters >= 0;
    const settled = ramp(w.year - r.reignFrom, 2, 8);
    const pick = rng.weighted([
      l ? 1.6 * dpow(p.just, 2) : 0,
      l ? 0.8 * p.learned * p.just : 0,
      l && calendar.dating !== 'era' ? 0.5 * dpow(p.learned, 2) * (0.3 + p.vain) : 0,
      l ? 0.9 * dpow(p.learned, 3) : 0,
      0.25 * dpow(p.pious, 3) * (0.4 + p.vain),
    ]);
    if (pick < 0 || !rng.chance(settled * 0.8)) return;
    const what = (['law', 'weights', 'calendar', 'writing', 'cult'] as const)[pick]!;
    if (what === 'writing' && !s.letters.reform(r, rng)) return;
    if (what === 'cult') {
      this.exalt(r, rng);
      return;
    }
    const event = w.log({ t: 'reform', polity: r.id, person: r.ruler, what }, 0.14 + 0.25 * s.rulers.renown(r), []);
    if (what === 'law') {
      w.life(r.ruler).deeds.laws++;
      r.calm = clamp01(r.calm + 0.12);
      r.right = clamp01(r.right + 0.12);
      if (l && rng.chance(0.6)) s.towns.build(w, w.town(r.capital), 'stela', r.ruler, undefined, [event]);
    }
    if (what === 'weights') for (const id of r.towns) w.town(id).trade *= 1.15;
    if (what === 'calendar') {
      calendar.dating = 'era';
      calendar.eraStart = r.rec.founded;
    }
  }

  /** One god above the others, by order of the palace. It rarely outlives the ruler who gave the order. */
  private exalt(r: Realm, rng: Rng): void {
    const { w, s } = this;
    const pantheon = w.communities[r.people]!.pantheon;
    const gods = godsOf(w, r.people).slice();
    if (gods.length < 3) return;
    const at = rng.between(2, gods.length - 1);
    const god = gods.splice(at, 1)[0]!;
    gods.unshift(god);
    pantheon.push({ from: w.year, gods });
    r.calm = clamp01(r.calm - 0.1);
    const event = w.log({ t: 'reform', polity: r.id, person: r.ruler, what: 'cult' }, 0.2 + 0.25 * s.rulers.renown(r), []);
    s.towns.build(w, w.town(r.capital), 'temple', r.ruler, god, [event]);
    if (rng.chance(0.5)) {
      const prophet = newcomer(w, r.people, rng.chance(0.6) ? 'm' : 'f', rng.between(24, 55), r.id, { pious: 1, learned: 0.7 });
      w.persons[prophet]!.roles.push({ from: w.year, to: -1, role: rng.chance(0.5) ? 'prophet' : 'priest', at: r.capital, polity: r.id });
    }
  }

  // -- New towns ----------------------------------------------------------------------------------------------------

  /** Garrisons on a conquered frontier, and colonies overseas. */
  private colonise(r: Realm, rng: Rng): void {
    const { w, s } = this;
    if (w.dusk > 0.3 || r.calm < 0.4 || w.liveTowns.length >= s.towns.most) return;
    const f = w.folk(r.people);
    const seat = w.town(r.capital);
    const sailors = w.planet.coastal[seat.cell] === 1 && f.tech[TECH.sail]! >= 0;
    if (sailors && seat.pop > 1500 && rng.chance(0.55)) {
      this.overseas(r, seat, rng);
      return;
    }
    if (r.towns.length < 3 || !(r.conquests > 0) || r.kind === 'chiefdom') return;
    const { geo, serves, servesDays, comm } = w;
    const spots: { i: number; v: number }[] = [];
    for (let i = 0; i < geo.n; i++) {
      if (serves[i]! < 0 || servesDays[i]! < 1.6 || w.polity[i] !== r.id || comm[i]! < 0 || geo.site[i]! < 0.45) continue;
      const strange = 1 - w.kinship(comm[i]!, r.people);
      if (strange < 0.3) continue;
      spots.push({ i, v: geo.site[i]! * (0.5 + strange) * (0.7 + 0.6 * w.roll('garrison', w.year, geo.cell[i]!)) });
    }
    if (spots.length === 0) return;
    spots.sort((a, b) => b.v - a.v || a.i - b.i);
    const royal = rng.chance(0.5);
    const t = s.towns.found(w, spots[0]!.i, { by: r.people, realm: -1, founder: royal ? r.ruler : -1, mother: r.capital, as: 'fort', people: 500 + Math.min(1500, 0.03 * seat.pop), causes: [r.shock], weight: 0.2 });
    s.states.take(t, r);
    t.loyalty = 0.85;
    w.life(r.ruler).deeds.built++;
    r.rimYear = -1000;
  }

  /** Ships look for a harbour with something behind it: ore, dye, empty fields. */
  private overseas(r: Realm, seat: Town, rng: Rng): void {
    const { w, s } = this;
    const { geo, planet, serves, comm } = w;
    w.paths.flood([seat.cell], 26, 0.7);
    let best = -1;
    let most = 0;
    for (const c of w.paths.settled) {
      const i = geo.at[c]!;
      if (i < 0 || !planet.coastal[c] || serves[i]! >= 0) continue;
      const days = w.paths.cost(c);
      if (days < 4) continue;
      const ore = (geo.ore.get(i) ?? []).reduce((n, d) => n + d.richness, 0);
      const empty = comm[i]! < 0 || w.folk(comm[i]!).way === 'forager' || w.folk(comm[i]!).way === 'fisher' ? 0.35 : w.kinship(comm[i]!, r.people) > 0.3 ? -0.2 : 0;
      const v = (geo.site[i]! + 0.35 * Math.min(2, ore) + empty) * (1 - days / 40) * (0.7 + 0.6 * w.roll('landfall', w.year, c));
      if (v > most) {
        most = v;
        best = i;
      }
    }
    if (best < 0 || most < 0.5) return;
    const why = seat.hunger > 0.2 || w.year - seat.shock.year < 10 ? seat.shock.event : -1;
    const hasLeader = rng.chance(0.4);
    const leader = hasLeader ? newcomer(w, r.people, 'm', rng.between(26, 50), r.id, { martial: 0.6 }) : -1;
    const people = Math.round(Math.min(1200, 260 + 0.04 * seat.pop));
    seat.pop -= people;
    const t = s.towns.found(w, best, { by: r.people, realm: -1, founder: leader, mother: seat.id, as: 'harbour', people, causes: [why], weight: 0.22 });
    plant(w, s.weather, r.people, best, 2 * people);
    t.order = Math.max(t.order, 0.85 * seat.order);
    if (rng.chance(0.55)) {
      s.states.take(t, r);
      t.loyalty = 0.75;
    } else if (leader >= 0) {
      s.states.found({ town: t, people: r.people, kind: 'chiefdom', ruler: leader, heirOf: r.id, spirit: 0.75, causes: [w.events.length - 1] });
    }
  }
}
