/**
 * States: how they come into being, what they hold together with, how far their orders carry, and how they come apart.
 *
 * The driver is solidarity (`spirit`): it grows where a people faces strangers and wastes away in rich, safe capitals.
 * Reach is counted in days of travel from the capital and stretched by writing, horses and boats. A state that has
 * outgrown its reach on borrowed solidarity is waiting for a dry decade and a weak heir.
 */
import { clamp, clamp01, dpow, ramp } from '../kernel/index.ts';
import { nameRealm } from './naming.ts';
import { newcomer } from './persons.ts';
import type { Sim } from './sim.ts';
import type { CommId, EventId, PersonId, Polity, PolityId, Reign } from './types.ts';
import { note, TECH, type PolityKind, type Realm, type Town, type World } from './world.ts';

/** How far orders carry in each kind of state, relative to a kingdom. */
const SCOPE: Record<PolityKind, number> = { chiefdom: 0.6, 'city-state': 0.7, kingdom: 0.95, empire: 1.15, confederation: 1.25, league: 0.9 };

/** Years after which a realm takes stock again even if nothing has changed. */
const STALE = 6;

export interface Establishment {
  town: Town;
  people: CommId;
  kind: PolityKind;
  ruler: PersonId;
  heirOf?: PolityId;
  /** Whether the family that ruled `heirOf` has come back. */
  restored?: boolean;
  /** Towns that join at once, besides the capital. */
  with?: Town[];
  spirit: number;
  causes?: EventId[];
  how?: Reign['how'];
}

export class States {
  private readonly s: Sim;
  private readonly w: World;

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
  }

  found(o: Establishment): Realm {
    const { w } = this;
    const id = w.polities.length;
    const rng = w.rng.fork('realm', id);
    const wide = (o.with?.length ?? 0) >= 2 || o.kind === 'confederation';
    const rec: Polity = {
      id,
      kind: [{ from: w.year, what: o.kind }],
      founded: w.year,
      ended: -1,
      people: [{ from: w.year, comm: o.people }],
      capital: [{ from: w.year, settlement: o.town.id }],
      reigns: [],
      overlord: [{ from: w.year, polity: -1 }],
      heirOf: o.heirOf ?? -1,
      name: nameRealm(w, o.people, o.town.id, o.ruler, rng.fork('name'), wide, o.heirOf ?? -1, o.restored),
      writing: [],
    };
    const r: Realm = {
      id,
      rec,
      kind: o.kind,
      people: o.people,
      capital: o.town.id,
      towns: [],
      ruler: -1,
      house: 0,
      reignFrom: w.year,
      ward: -1,
      general: -1,
      spirit: clamp01(o.spirit),
      right: 0.55,
      calm: 0.6,
      burden: 0,
      wealth: 0.5,
      people0: 0,
      levy: 0,
      reach: 4,
      far: [],
      overlord: -1,
      vassals: [],
      grudges: new Map(),
      pacts: new Map(),
      wars: [],
      letters: -1,
      rim: [],
      rimYear: -1000,
      shock: -1,
      shockYear: -1000,
      crowned: -1,
      most: 0,
      lastWar: -1000,
      lastBuilt: -1000,
      conquests: 0,
      bled: 0,
      drive: 1,
      alive: true,
    };
    w.polities.push(rec);
    w.realms.push(r);
    w.liveRealms.push(r);
    this.take(o.town, r);
    for (const t of o.with ?? []) this.take(t, r);
    o.town.loyalty = 0.9;
    const big = ramp(o.town.pop, 1500, 20_000);
    const event = w.log({ t: 'state', polity: id, settlement: o.town.id, person: o.ruler, from: o.heirOf ?? -1 }, 0.2 + 0.25 * big + (o.kind === 'chiefdom' ? 0 : 0.1), o.causes ?? []);
    r.shock = event;
    this.s.rulers.enthrone(r, o.ruler, o.how ?? 'founded', -1, [event]);
    this.refresh(r);
    if (o.kind !== 'chiefdom') this.s.letters.inherit(r, o.heirOf ?? -1);
    return r;
  }

  /** A town changes hands. `to` undefined sets it free. The caller looks after the capital of the state that lost it. */
  take(t: Town, to: Realm | undefined): void {
    const { w } = this;
    if (t.realm === (to?.id ?? -1)) return;
    if (t.realm >= 0) {
      const old = w.realm(t.realm);
      const at = old.towns.indexOf(t.id);
      if (at >= 0) {
        old.towns.splice(at, 1);
        old.far.splice(at, 1);
      }
      old.rimYear = -1000;
    }
    t.realm = to?.id ?? -1;
    t.since = w.year;
    // The books of a deserted town are closed: whoever claims the ruin later does not rule anyone there.
    if (t.alive) note(t.rec.rule, { from: w.year, polity: t.realm });
    if (to) {
      to.towns.push(t.id);
      to.far.push(5);
      to.most = Math.max(to.most, to.towns.length);
      to.rimYear = -1000;
      t.loyalty = 0.25 + 0.5 * w.kinship(t.people, to.people);
    } else t.loyalty = 0.6;
  }

  /** After losing towns: find a new seat, or admit that there is no state any more. Returns whether it goes on. */
  regroup(r: Realm, cause: NonNullable<Polity['end']>['cause'], by: PolityId, causes: EventId[]): boolean {
    const { w } = this;
    if (!r.alive) return false;
    if (r.towns.includes(r.capital)) return true;
    let best: Town | undefined;
    let score = 0;
    for (const id of r.towns) {
      const t = w.town(id);
      const v = t.pop * (0.2 + t.loyalty) * (t.people === r.people ? 1.6 : 0.7);
      if (v > score) {
        score = v;
        best = t;
      }
    }
    if (!best || (best.loyalty < 0.3 && best.people !== r.people)) {
      this.finish(r, cause, by, causes);
      return false;
    }
    this.moveSeat(r, best);
    r.calm *= 0.6;
    return true;
  }

  moveSeat(r: Realm, t: Town): void {
    r.capital = t.id;
    note(r.rec.capital, { from: this.w.year, settlement: t.id });
    r.rimYear = -1000;
    t.loyalty = Math.max(t.loyalty, 0.75);
  }

  /** The end of a state. Towns that nobody has taken are left to themselves. */
  finish(r: Realm, cause: NonNullable<Polity['end']>['cause'], by: PolityId, causes: EventId[], end: Reign['end'] = 'end-of-state'): EventId {
    const { w, s } = this;
    if (!r.alive) return -1;
    r.alive = false;
    w.liveRealms = w.liveRealms.filter((x) => x !== r);
    r.rec.ended = w.year;
    r.rec.end = by >= 0 ? { cause, by } : { cause };
    const fame = 0.06 + 0.5 * ramp(r.most, 1, 30) + 0.08 * ramp(w.town(r.capital).pop, 1500, 15_000) + 0.12 * ramp(w.year - r.rec.founded, 100, 600);
    const event = w.log({ t: 'state-end', polity: r.id, cause, by }, fame, causes);
    s.rulers.close(r, end, [event]);
    if (by < 0) {
      // With the court go the clerks, the market days and the watch on the roads. A village hardly notices; a country does.
      const depth = 0.08 + 0.3 * ramp(r.towns.length, 2, 20);
      for (const id of r.towns) {
        const t = w.town(id);
        t.order *= 1 - depth;
        t.trade *= 1 - depth;
      }
    }
    for (const id of r.towns.slice()) this.take(w.town(id), undefined);
    for (const v of r.vassals.slice()) this.setOverlord(w.realm(v), undefined);
    this.setOverlord(r, undefined);
    for (const x of r.wars.slice()) s.wars.conclude(w.wars[x]!, w.wars[x]!.attacker === r.id ? 'defender' : 'attacker', true);
    for (const o of w.liveRealms) o.pacts.delete(r.id);
    s.letters.close(r);
    return event;
  }

  setOverlord(r: Realm, lord: Realm | undefined): void {
    const { w } = this;
    const id = lord?.id ?? -1;
    if (r.overlord === id) return;
    if (r.overlord >= 0) {
      const old = w.realm(r.overlord);
      old.vassals = old.vassals.filter((v) => v !== r.id);
    }
    r.overlord = id;
    note(r.rec.overlord, { from: w.year, polity: id });
    if (lord) lord.vassals.push(r.id);
  }

  /** The one at the top of the chain. */
  topOf(r: Realm): Realm {
    let x = r;
    for (let k = 0; k < 6 && x.overlord >= 0; k++) x = this.w.realm(x.overlord);
    return x;
  }

  /** Numbers that follow from where things are: distances, borders, people, fighting strength, kind. */
  refresh(r: Realm): void {
    const { w, s } = this;
    const f = w.folk(r.people);
    const k = (t: keyof typeof TECH): number => (f.tech[TECH[t]]! >= 0 ? 1 : 0);
    const coast = w.planet.coastal[w.town(r.capital).cell] ? 1 : 0;
    r.reach =
      5.4 *
      (1 + 0.35 * (r.letters >= 0 ? 1 : 0) + 0.28 * k('horse') + 0.12 * k('wheel') + 0.2 * k('sail') * coast + 0.1 * k('coinage') + 0.1 * k('iron')) *
      (0.7 + 0.6 * r.spirit) *
      SCOPE[r.kind] *
      (f.way === 'herder' ? 1.35 : 1) *
      r.drive *
      (1 - 0.4 * w.dusk);
    s.roads.search(w, [r.capital], Math.max(9, 2.4 * r.reach), (a, b, d) => (a.realm === r.id && b.realm === r.id ? d * 0.8 : d));
    r.far = r.towns.map((t) => Math.min(60, s.roads.far(t)));
    r.rim = [];
    for (const id of r.towns) {
      const t = w.town(id);
      for (const l of t.links) {
        const o = w.town(l.to);
        if (o.realm !== r.id) r.rim.push({ own: id, other: l.to, realm: o.realm, days: s.roads.days(w, t, l) });
      }
    }
    r.rimYear = w.year;
    this.muster(r);
    this.rank(r);
  }

  /** People who pay and people who fight. */
  muster(r: Realm): void {
    const { w } = this;
    const f = w.folk(r.people);
    const k = (t: keyof typeof TECH): number => (f.tech[TECH[t]]! >= 0 ? 1 : 0);
    let ruled = 0;
    for (const id of r.towns) {
      const t = w.town(id);
      ruled += (t.pop + t.fields) * (0.25 + 0.75 * t.loyalty);
    }
    r.people0 = ruled;
    const seat = w.town(r.capital);
    const bronze = seat.has.has('bronze') || (seat.has.has('copper') && seat.has.has('tin')) ? 1 : 0;
    const arms = 1 + 0.1 * k('copper') + 0.3 * k('bronze') * bronze + 0.12 * k('horse') + 0.2 * k('chariot') + 0.3 * k('iron');
    let men = 0.022 * ruled;
    // Among herders every grown man is a rider, and the whole people comes when it is called.
    if (f.way === 'herder') men += (k('horse') ? 0.09 : 0.05) * Math.min(f.pop, 400_000);
    r.levy = men * (0.45 + 0.75 * r.spirit) * arms * (1 - 0.7 * r.bled) * (0.5 + 0.5 * r.drive);
  }

  /** Strength that a state can bring to bear `days` away from its capital. */
  power(r: Realm, days: number): number {
    let v = r.levy * dpow(0.5, days / (1.25 * r.reach));
    if (r.wars.length > 1) v /= 0.5 + 0.5 * r.wars.length;
    return v;
  }

  /** Strength of a town that defends itself. */
  static garrison(w: World, t: Town): number {
    const rough = ramp(w.geo.rough[t.li]!, 1.5, 5);
    return (40 + 0.055 * t.pop) * (1 + 1.4 * t.wall) * (1 + 0.9 * rough);
  }

  /** What a state may call itself. */
  private rank(r: Realm): void {
    const { w } = this;
    const seat = w.town(r.capital);
    const peoples = new Set(r.towns.map((t) => w.town(t).people));
    for (const v of r.vassals) peoples.add(w.realm(v).people);
    const size = r.towns.length + 0.7 * r.vassals.reduce((n, v) => n + w.realm(v).towns.length, 0);
    const now = r.kind;
    const herders = w.folk(r.people).way === 'herder';
    let next: PolityKind;
    if (size >= (now === 'empire' ? 7 : 11) && peoples.size >= 2 && seat.pop > 4000) next = 'empire';
    else if (now === 'league' && r.vassals.length > 0) next = 'league';
    else if (herders && seat.pop < 6000 && (now === 'confederation' || size >= 2)) next = 'confederation';
    else if (r.vassals.length >= 2 && now !== 'kingdom' && now !== 'empire' && seat.pop < 3500) next = 'confederation';
    else if (size >= (now === 'kingdom' || now === 'empire' ? 2 : 3) && seat.pop > 2200 && seat.order > 0.6) next = 'kingdom';
    else if (seat.pop > (now === 'chiefdom' ? 3000 : 1800) && seat.order > 0.72) next = 'city-state';
    else next = 'chiefdom';
    if (next === now) return;
    // A name for the whole is given up reluctantly.
    if (next === 'chiefdom' && now !== 'confederation' && !w.chance(0.3, 'demote', r.id, w.year)) return;
    r.kind = next;
    note(r.rec.kind, { from: w.year, what: next });
  }

  /** Every 25 years: who rules the open country, and new states among towns that rule themselves. */
  epoch(): void {
    const { w } = this;
    const { geo, polity, serves, servesDays } = w;
    for (const r of w.liveRealms) this.refresh(r);
    for (let i = 0; i < geo.n; i++) {
      const t = serves[i]! >= 0 ? w.town(serves[i]!) : undefined;
      if (!t || !t.alive || t.realm < 0 || w.comm[i]! < 0) {
        polity[i] = -1;
        continue;
      }
      // Hill people pay taxes only to those who can climb up and fetch them.
      const hold = (0.5 + 0.5 * t.loyalty) * (w.kinship(w.comm[i]!, t.people) > 0.3 ? 4.6 : 3.4);
      polity[i] = servesDays[i]! * (0.7 + 0.3 * Math.min(4, geo.rough[i]!)) <= hold ? t.realm : -1;
    }
    this.sprout();
  }

  private sprout(): void {
    const { w } = this;
    for (const t of w.liveTowns.slice()) {
      if (t.realm >= 0 || !t.alive) continue;
      const need = 0.5 + 0.3 * w.dusk;
      if (t.order < need) continue;
      const p = 0.24 * ramp(t.order, need, 0.85) * ramp(t.pop, 700, 4000) * (1 - w.dusk);
      if (!w.chance(p, 'sprout', t.id, w.year)) continue;
      const f = w.folk(t.people);
      const rng = w.rng.fork('sprout', t.id, w.year);
      const exile = this.s.rulers.pretender(t.id);
      const back = exile && rng.chance(0.6) ? exile : undefined;
      const chief = back?.person ?? newcomer(w, t.people, rng.chance(0.93) ? 'm' : 'f', rng.between(26, 46), -1, { martial: 0.75 });
      const kind: PolityKind = f.way === 'herder' ? 'confederation' : t.pop > 3000 && t.order > 0.72 ? 'city-state' : 'chiefdom';
      // Neighbours who rule themselves and speak the same come along if they are small.
      const others = t.links
        .filter((l) => l.days < 4)
        .map((l) => w.town(l.to))
        .filter((o) => o.realm < 0 && o.pop < 0.6 * t.pop && w.kinship(o.people, t.people) > 0.5 && rng.chance(0.45))
        .slice(0, 2);
      const before = back?.throne ?? this.formerState(t);
      const why = back?.event ?? (w.year - t.shock.year < 60 ? t.shock.event : -1);
      this.found({ town: t, people: t.people, kind, ruler: chief, with: others, spirit: rng.range(0.45, 0.75), heirOf: before, restored: back !== undefined, causes: [why] });
    }
  }

  /** A state that fell within living memory and whose name a new one in the same place will want to carry on. */
  private formerState(t: Town): PolityId {
    const { w } = this;
    for (let k = t.rec.rule.length - 1; k >= 0; k--) {
      const p = t.rec.rule[k]!.polity;
      if (p < 0) continue;
      const old = w.polities[p]!;
      if (old.ended >= 0 && w.year - old.ended < 150 && w.kinship(old.people[old.people.length - 1]!.comm, t.people) > 0.3) return p;
      return -1;
    }
    return -1;
  }

  /** One year in the inner life of every state. */
  yearly(): void {
    const { w, s } = this;
    for (const id of w.lost) {
      const t = w.town(id);
      if (t.realm < 0) continue;
      const r = w.realm(t.realm);
      const at = r.towns.indexOf(id);
      if (at >= 0) {
        r.towns.splice(at, 1);
        r.far.splice(at, 1);
      }
      r.rimYear = -1000;
      const why = t.shock.kind === 'plague' ? 'plague' : t.shock.kind === 'famine' ? 'famine' : 'collapse';
      if (r.alive) this.regroup(r, why, -1, [t.shock.event]);
    }
    w.lost.length = 0;
    for (const r of w.liveRealms.slice()) {
      if (!r.alive) continue;
      if (w.year - r.rimYear >= STALE) this.refresh(r);
      this.temper(r);
      s.rulers.yearly(r);
      if (!r.alive) continue;
      this.trouble(r);
      if (!r.alive) continue;
      s.policy.yearly(r);
    }
  }

  /** Slow variables: solidarity, legitimacy, peace, loyalty. */
  private temper(r: Realm): void {
    const { w } = this;
    const seat = w.town(r.capital);
    const ruler = w.persons[r.ruler]!.traits;
    // What counts is how much of the state lives within sight of strangers: a village does, most of an empire does not.
    const seen = new Map<number, number>();
    for (const e of r.rim) {
      const o = w.town(e.other);
      const hostile = e.realm >= 0 && ((r.grudges.get(e.realm)?.weight ?? 0) > 0.4 || w.realm(e.realm).kind === 'confederation');
      seen.set(e.own, Math.max(seen.get(e.own) ?? 0, hostile ? 1 : 1 - w.kinship(o.people, r.people)));
    }
    let edge = r.rim.length > 0 ? 0 : 0.25 * r.towns.length;
    for (const v of seen.values()) edge += v;
    const many = r.towns.length;
    edge *= (1 - 0.55 * ramp(many, 6, 30)) / many;
    const comfort = 0.5 * ramp(seat.pop, 5000, 60_000) + 0.5 * ramp(many, 4, 30);
    r.burden = clamp(r.burden + 0.006 * (0.4 + r.calm) * (0.55 + 0.45 * ramp(many, 1, 8)), 0, 1.3);
    r.spirit = clamp(r.spirit + 0.022 * edge * r.spirit * (1 - r.spirit) - (0.0035 + 0.0085 * comfort + 0.004 * r.burden) * r.spirit - 0.004 * w.dusk, 0.04, 0.97);

    let hungry = 0;
    let loyal = 0;
    let far = 0;
    let weight = 0;
    r.towns.forEach((id, i) => {
      const t = w.town(id);
      const v = t.pop + 0.2 * t.fields;
      const over = r.far[i]! / Math.max(1, r.reach);
      hungry += v * t.hunger;
      far += v * ramp(over, 0.75, 1.7);
      weight += v;
      const kin = w.kinship(t.people, r.people);
      const target =
        0.2 + 0.36 * kin + 0.22 * r.calm + 0.16 * r.spirit + 0.1 * ruler.just + 0.16 * ramp(w.year - t.since, 0, 140) - 0.6 * ramp(over, 0.6, 1.7) - 0.35 * t.hunger - (kin < 0.3 && w.year - t.since < 30 ? 0.12 : 0);
      t.loyalty = clamp01(t.loyalty + (target - t.loyalty) * 0.09);
      if (id === r.capital) t.loyalty = Math.max(t.loyalty, 0.55);
      loyal += v * t.loyalty;
    });
    hungry /= Math.max(1, weight);
    loyal /= Math.max(1, weight);
    far /= Math.max(1, weight);
    if (hungry > 0.25) {
      r.shock = seat.shock.event >= 0 && w.year - seat.shock.year < 12 ? seat.shock.event : r.shock;
      r.shockYear = w.year;
    }
    r.right = clamp01(r.right + 0.011 * (1 - r.right) - 0.05 * hungry);
    const minor = r.ward >= 0 ? 0.08 : 0;
    const frail = w.age(r.ruler) > 66 ? 0.05 : 0;
    const target =
      0.24 + 0.33 * r.spirit + 0.2 * r.right + 0.1 * (ruler.just - 0.5) + 0.2 * (loyal - 0.4) - 0.55 * hungry - 0.3 * far - 0.12 * Math.min(2, r.wars.length) - 0.25 * r.bled - 0.45 * ramp(r.burden, 0.5, 1.15) - minor - frail - 0.3 * w.dusk;
    r.calm = clamp01(r.calm + (target - r.calm) * 0.13);
    r.bled = Math.max(0, r.bled - 0.045);
    r.wealth = clamp(r.wealth + 0.05 * (0.4 + r.calm) - 0.03 - 0.08 * r.wars.length - 0.06 * hungry, 0, 4);
    for (const [q, g] of r.grudges) {
      g.weight -= 0.006;
      if (g.weight <= 0.03 || !w.realm(q).alive) r.grudges.delete(q);
    }
    for (const [q, p] of r.pacts) if (p.until <= w.year || !w.realm(q).alive) r.pacts.delete(q);
  }

  /** Crises: most years nothing happens; when the peace is thin enough something does. */
  private trouble(r: Realm): void {
    const { w, s } = this;
    const strain = ramp(r.calm, 0.45, 0.12);
    const rng = w.rng.fork('trouble', r.id, w.year);
    if (rng.chance(0.0011 + 0.075 * dpow(strain, 1.6) + 0.02 * w.dusk * w.dusk)) {
      const shaky = r.towns.filter((t) => t !== r.capital && w.town(t).loyalty < 0.4);
      const many = r.towns.length;
      const pick = rng.weighted([
        0.35 + 0.9 * (1 - r.right) + (r.general >= 0 ? 0.35 : 0),
        many > 1 ? (2.2 * shaky.length) / many : 0,
        many >= 4 ? 2.4 * strain * (0.4 + ramp(many, 4, 16)) : 0,
        many < 4 ? strain * (0.4 + 0.9 * (1 - r.spirit)) + 0.8 * w.dusk : 0.3 * strain * w.dusk,
      ]);
      const why = this.blame(r);
      if (pick === 0) s.rulers.coup(r, why);
      else if (pick === 1) this.revolt(r, w.town(rng.pick(shaky)), why);
      else if (pick === 2) this.breakUp(r, why);
      else if (pick === 3) this.finish(r, w.dusk > 0.2 ? s.ending.cause() : 'collapse', -1, why);
      return;
    }
    if (r.towns.length < 2) return;
    for (const id of r.towns.slice()) {
      const t = w.town(id);
      if (id === r.capital || t.loyalty > 0.3 || w.year - t.since < 4) continue;
      if (w.chance(0.035 * (1 - t.loyalty / 0.3) * (1.4 - r.calm), 'revolt', id, w.year)) {
        this.revolt(r, t, [w.year - r.shockYear < 15 ? r.shock : -1]);
        return;
      }
    }
  }

  /** What people would name if asked why everything is going wrong this year. */
  private blame(r: Realm): EventId[] {
    const { w } = this;
    const out: EventId[] = [];
    if (w.year - r.shockYear < 25) out.push(r.shock);
    if (r.wars.length > 0) out.push(w.wars[r.wars[0]!]!.last);
    // A child on the throne, or a man whom nobody wanted there.
    if ((r.ward >= 0 || r.right < 0.3) && w.year - r.reignFrom < 20) out.push(r.crowned);
    return out;
  }

  /** A town rises against its state; if it can hold out, a new state is born. */
  revolt(r: Realm, t: Town, causes: EventId[]): void {
    const { w, s } = this;
    const rng = w.rng.fork('revolt', t.id, w.year);
    const at = r.towns.indexOf(t.id);
    const days = at >= 0 ? r.far[at]! : 5;
    const friends = t.links
      .map((l) => w.town(l.to))
      .filter((o) => o.realm === r.id && o.id !== r.capital && o.loyalty < 0.42 && rng.chance(0.65))
      .slice(0, 4);
    let force = States.garrison(w, t) * 1.5;
    for (const o of friends) force += States.garrison(w, o);
    force *= 0.6 + 0.8 * t.order;
    const crown = this.power(r, days) * 0.55;
    const kin = w.kinship(t.people, r.people);
    const lord = kin > 0.6 && rng.chance(0.55);
    // The heir of those who once ruled here may have waited for this day at a foreign court.
    const exile = s.rulers.pretender(t.id);
    const back = exile && rng.chance(0.7) ? exile : undefined;
    const leader = back?.person ?? newcomer(w, lord ? r.people : t.people, rng.chance(0.95) ? 'm' : 'f', rng.between(28, 52), r.id, { martial: 0.75, just: 0.5 });
    if (back) causes = [...causes, back.event];
    const since = Math.max(w.year - rng.between(2, 9), w.persons[leader]!.born + 24, t.since);
    if (!back && since < w.year) w.persons[leader]!.roles.push({ from: since, to: w.year, role: lord ? 'governor' : 'rebel', at: t.id, polity: r.id });
    const win = force / (force + crown);
    const success = rng.chance(win);
    const event = w.log({ t: 'rebellion', polity: r.id, settlement: t.id, leader, success }, 0.25 + 0.3 * ramp(t.pop, 1500, 25_000), causes);
    r.shock = event;
    r.shockYear = w.year;
    if (!success) {
      s.wars.punish(r, t, event);
      s.rulers.execute(leader, t.id, event);
      r.calm = clamp01(r.calm + 0.03);
      return;
    }
    r.calm *= 0.8;
    // A small place that has thrown out the tax collector does not set up a throne of its own.
    if (t.pop < 1000 && friends.length === 0) {
      this.take(t, undefined);
      return;
    }
    const q = this.found({ town: t, people: t.people, kind: t.pop > 3000 && t.order > 0.72 ? 'city-state' : 'chiefdom', ruler: leader, with: friends, heirOf: back?.throne ?? r.id, restored: back !== undefined, spirit: 0.55 + 0.3 * (1 - kin), causes: [event] });
    this.hold(r, q.id, 0.55, event);
    this.hold(q, r.id, 0.45, event);
    if (r.alive && r.towns.length > 0 && this.power(r, days) > force * 0.9 && rng.chance(0.6)) s.wars.declare(r, q, 'rebellion', [event]);
  }

  /** The whole comes apart into provinces under whoever commands there. */
  breakUp(r: Realm, causes: EventId[]): void {
    const { w } = this;
    const rng = w.rng.fork('breakup', r.id, w.year);
    const survives = rng.chance(0.08 + 0.35 * r.spirit);
    const seat = w.town(r.capital);
    const provinces = r.towns.map((id) => w.town(id)).filter((t) => t !== seat);
    provinces.sort((a, b) => b.pop * (0.5 + b.order) - a.pop * (0.5 + a.order) || a.id - b.id);
    const kept = new Set<Town>([seat]);
    if (survives) for (const t of provinces) if (t.loyalty > 0.5 && seat.links.some((l) => l.to === t.id) && kept.size < 1 + Math.ceil(r.towns.length / 3)) kept.add(t);
    const free = new Set(provinces.filter((t) => !kept.has(t)));
    const event = survives ? w.log({ t: 'rebellion', polity: r.id, settlement: provinces.find((t) => free.has(t))?.id ?? seat.id, leader: -1, success: true }, 0.45, causes) : this.finish(r, 'collapse', -1, causes);
    for (const t of provinces) {
      if (!free.has(t)) continue;
      free.delete(t);
      if (t.order < 0.55 || t.pop < 1400 || !rng.chance(0.38)) {
        this.take(t, undefined);
        continue;
      }
      const court = t.links
        .map((l) => w.town(l.to))
        .filter((o) => free.has(o) && o.pop < t.pop && rng.chance(0.7))
        .slice(0, 3);
      for (const o of court) free.delete(o);
      const officer = newcomer(w, w.kinship(t.people, r.people) > 0.5 || rng.chance(0.6) ? t.people : r.people, 'm', rng.between(30, 55), r.id, { martial: 0.7 });
      const since = Math.max(w.year - rng.between(1, 10), w.persons[officer]!.born + 24);
      if (since < w.year) w.persons[officer]!.roles.push({ from: since, to: w.year, role: rng.chance(0.6) ? 'governor' : 'general', at: t.id, polity: r.id });
      const q = this.found({ town: t, people: w.persons[officer]!.comm, kind: t.pop > 3000 && t.order > 0.72 ? 'city-state' : 'chiefdom', ruler: officer, with: court, heirOf: r.id, spirit: rng.range(0.4, 0.7), causes: [event] });
      if (survives) this.hold(r, q.id, 0.3, event);
    }
    if (survives) {
      r.calm = 0.35;
      r.burden *= 0.3;
      r.shock = event;
      r.shockYear = w.year;
      this.refresh(r);
    } else if (seat.alive && seat.realm < 0) seat.shock = { event, kind: 'decline', year: w.year };
    for (const t of provinces) t.trade *= 0.6;
    seat.trade *= 0.6;
    seat.pop *= 0.8;
  }

  /** Remember an injury. */
  hold(r: Realm, against: PolityId, weight: number, event: EventId): void {
    if (!r.alive || r.id === against) return;
    const g = r.grudges.get(against);
    if (!g) r.grudges.set(against, { weight: Math.min(1, weight), event });
    else {
      g.weight = Math.min(1.3, g.weight + weight);
      if (weight > 0.2) g.event = event;
    }
  }

  /** Realms that share a border with `r`, nearest first. */
  neighbours(r: Realm): { realm: Realm; days: number }[] {
    const near = new Map<PolityId, number>();
    for (const e of r.rim) if (e.realm >= 0 && e.realm !== r.id && this.w.realm(e.realm).alive) near.set(e.realm, Math.min(near.get(e.realm) ?? Infinity, e.days));
    return [...near].map(([id, days]) => ({ realm: this.w.realm(id), days })).sort((a, b) => a.days - b.days || a.realm.id - b.realm.id);
  }

  /** Average harvest shortfall over a state. */
  hunger(r: Realm): number {
    let h = 0;
    for (const id of r.towns) h += this.w.town(id).hunger;
    return r.towns.length > 0 ? h / r.towns.length : 0;
  }
}
