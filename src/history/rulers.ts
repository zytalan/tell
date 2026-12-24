/**
 * Thrones: who sits on them, who comes next, and who takes them. Families are planned ahead as light notes (persons.ts);
 * here they inherit, quarrel, rule on behalf of children, murder each other, and strike each other's names from the stone.
 */
import { clamp01, ramp, type Rng } from '../kernel/index.ts';
import { godsOf } from './faith.ts';
import { throneName } from './naming.ts';
import { childrenOf, deathOf, die, earnName, hold, lay, motherOf, newcomer, raise, settleHousehold, siblingsOf, unthroned } from './persons.ts';
import type { Sim } from './sim.ts';
import type { EventId, Person, PersonId, PolityId, Reign, SettlementId } from './types.ts';
import type { Claim, Kid, Realm, World } from './world.ts';

/** Ends of a reign that the ruler does not survive. */
const DEADLY: ReadonlySet<Reign['end']> = new Set(['died', 'killed', 'battle', 'plague', 'assassinated']);

/** Age at which a king is a king. */
const GROWN = 16;

/** Somebody with a right to the throne, not necessarily on record yet. */
interface Heir {
  kid: Kid;
  parent: PersonId;
}

export class Rulers {
  private readonly s: Sim;
  private readonly w: World;

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
  }

  /** Whether two people share an ancestor who is on record. */
  related(a: PersonId, b: PersonId): boolean {
    if (a < 0 || b < 0) return false;
    if (a === b) return true;
    const line = new Set<PersonId>();
    const climb = (id: PersonId, depth: number, visit: (id: PersonId) => boolean): boolean => {
      if (id < 0 || depth > 4) return false;
      if (visit(id)) return true;
      const p = this.w.persons[id]!;
      return climb(p.father, depth + 1, visit) || climb(p.mother, depth + 1, visit);
    };
    climb(a, 0, (id) => {
      line.add(id);
      return false;
    });
    return climb(b, 0, (id) => line.has(id));
  }

  /** Number of the house a new ruler belongs to: an old one when it returns to the throne, else a fresh one. */
  private houseOf(r: Realm, who: PersonId): number {
    let next = 0;
    const { reigns } = r.rec;
    for (let k = reigns.length - 1; k >= 0; k--) {
      if (this.related(who, reigns[k]!.person)) return reigns[k]!.dynasty;
      next = Math.max(next, reigns[k]!.dynasty + 1);
    }
    return next;
  }

  enthrone(r: Realm, who: PersonId, how: Reign['how'], after: PersonId, causes: EventId[]): EventId {
    const { w } = this;
    const l = w.life(who);
    r.house = this.houseOf(r, who);
    w.claims = w.claims.filter((c) => c.person !== who);
    // Whatever else the new ruler was, here or at another court, is over.
    for (const q of w.liveRealms) {
      if (q.general === who) q.general = -1;
      if (q.ward === who && q !== r) q.ward = -1;
    }
    l.throne = r.id;
    lay(w, who);
    hold(w, who, 'ruler', r.capital, r.id);
    l.realm = r.id;
    r.ruler = who;
    r.reignFrom = w.year;
    r.rec.reigns.push({ person: who, from: w.year, to: w.year, dynasty: r.house, how, end: 'end-of-state' });
    r.right = { inherited: 0.42 + 0.4 * r.right, elected: 0.55, usurped: 0.16, installed: 0.24, founded: 0.5, regency: 0.3 + 0.3 * r.right }[how];
    if (how === 'usurped') r.calm = clamp01(r.calm - 0.06);
    // Few wives are ever named in an inscription: those of great kings, and those who come from another court.
    settleHousehold(w, who, r.kind === 'kingdom' || r.kind === 'empire' ? 0.35 : r.kind === 'chiefdom' ? 0 : 0.12);
    for (const x of l.rec.spouses) if (w.living(x) && w.life(x).throne < 0 && !w.persons[x]!.roles.some((q) => q.to < 0 && q.role === 'consort')) hold(w, x, 'consort', r.capital, r.id);
    const custom = w.communities[l.rec.comm]!.customs.kingship;
    if (how !== 'regency' && r.kind !== 'chiefdom' && !l.rec.throneName && w.roll('throne-names', w.root(r.people)) < (custom === 'divine' ? 0.8 : custom === 'dynastic' ? 0.35 : 0)) {
      const gods = godsOf(w, r.people);
      const patron = w.town(r.capital).rec.patron;
      l.rec.throneName = throneName(w, r.people, w.chance(0.5, 'throne-god', who) ? patron : gods[0]!, w.rng.fork('throne', who));
    }
    // A village chief who follows his father is no news anywhere.
    if (how === 'founded' || (r.kind === 'chiefdom' && how !== 'usurped' && how !== 'installed')) return causes[0] ?? -1;
    r.crowned = w.log({ t: 'accession', polity: r.id, person: who, how, after }, 0.06 + 0.26 * this.renown(r) + (how === 'usurped' || how === 'installed' ? 0.14 : 0), causes);
    return r.crowned;
  }

  /** 0..1, how far the name of a state carries. */
  renown(r: Realm): number {
    return ramp(r.people0, 15_000, 1_200_000);
  }

  /** The end of a reign. The ruler dies unless deposed or stepping down. Returns the death, or the last cause given. */
  private vacate(r: Realm, end: Reign['end'], causes: EventId[]): EventId {
    const { w } = this;
    const reign = r.rec.reigns[r.rec.reigns.length - 1]!;
    reign.to = w.year;
    reign.end = end;
    const p = w.persons[r.ruler]!;
    if (reign.how !== 'regency') earnName(w, r.ruler, w.year - reign.from, reign.from - p.born);
    lay(w, r.ruler, 'ruler');
    w.life(r.ruler).throne = -1;
    for (const x of p.spouses) lay(w, x, 'consort', Math.min(w.year, deathOf(w, x)));
    if (!DEADLY.has(end)) return causes[causes.length - 1] ?? -1;
    if (end === 'died' && r.kind === 'chiefdom') {
      // The peaceful death of a village chief is no news anywhere.
      die(w, r.ruler);
      w.claims = w.claims.filter((c) => c.person !== r.ruler);
      return causes[causes.length - 1] ?? -1;
    }
    return this.kill(r.ruler, end === 'died' ? 'natural' : end, r.capital, causes, 0.05 + 0.3 * this.renown(r));
  }

  /** A death worth recording. Thrones are looked after by the caller. */
  kill(who: PersonId, how: Reign['end'] | 'natural', at: SettlementId | -1, causes: EventId[], weight: number): EventId {
    const { w } = this;
    if (!w.life(who).alive) return causes[0] ?? -1;
    die(w, who);
    w.claims = w.claims.filter((c) => c.person !== who);
    return w.log({ t: 'death', person: who, how, at }, weight + (how === 'natural' ? 0 : 0.1), causes);
  }

  execute(who: PersonId, at: SettlementId | -1, cause: EventId): EventId {
    return this.kill(who, 'killed', at, [cause], 0.08);
  }

  /** The state is gone; what becomes of its last ruler depends on how. */
  close(r: Realm, end: Reign['end'], causes: EventId[]): void {
    const { w } = this;
    const last = r.ruler;
    if (w.life(last).alive) this.vacate(r, end, causes);
    if (r.general >= 0 && w.living(r.general)) lay(w, r.general);
    if (r.ward >= 0 && w.living(r.ward)) lay(w, r.ward);
    r.general = -1;
    // A house that has lost its country does not forget it.
    const heir = w.living(last) ? last : this.hope(last);
    if (heir >= 0 && r.kind !== 'chiefdom') this.exile(heir, r, causes[causes.length - 1] ?? -1);
    r.ward = -1;
  }

  /** A child of a fallen ruler old enough to carry the claim, or -1. */
  private hope(of: PersonId): PersonId {
    const { w } = this;
    const kid = childrenOf(w, of).find((k) => k.sex === 'm' && w.year - k.born >= 4 && unthroned(w, k));
    return kid && w.chance(0.6, 'hope', of, w.year) ? raise(w, of, kid) : -1;
  }

  /** Flight to a foreign court, where a claim to the lost throne is kept alive because it may be useful one day. */
  exile(who: PersonId, from: Realm, event: EventId): Claim | undefined {
    const { w, s } = this;
    if (!w.living(who) || w.claims.some((c) => c.person === who)) return undefined;
    const near = from.alive ? s.states.neighbours(from).map((n) => n.realm) : this.courtsNear(from);
    const hosts = near.filter((q) => q.alive && q.id !== from.id && q.overlord !== from.id && from.overlord !== q.id);
    if (hosts.length === 0) return undefined;
    // Family by marriage first, then the enemies of whoever holds the throne now.
    const host = w.rng.fork('host', who, w.year).pickWeighted(hosts, (q) => 1 + 4 * (this.related(q.ruler, who) ? 1 : 0) + 2 * (q.grudges.get(from.id)?.weight ?? 0) + w.kinship(q.people, from.people))!;
    const claim: Claim = { person: who, throne: from.id, host: host.id, since: w.year, event };
    w.claims.push(claim);
    w.life(who).realm = host.id;
    return claim;
  }

  private courtsNear(gone: Realm): Realm[] {
    const { w } = this;
    const seat = w.town(gone.capital);
    const out: Realm[] = [];
    const look = (id: SettlementId): void => {
      for (const l of w.town(id).links) {
        const o = w.town(l.to);
        if (o.realm >= 0 && o.realm !== seat.realm && !out.includes(w.realm(o.realm))) out.push(w.realm(o.realm));
      }
    };
    look(seat.id);
    for (const l of seat.links) look(l.to);
    return out;
  }

  /** An exile with a right to the country around a town, if one is living. */
  pretender(town: SettlementId): Claim | undefined {
    const { w } = this;
    const { year } = w;
    const { rule } = w.town(town).rec;
    const once = new Set<PolityId>();
    for (let k = rule.length - 1; k >= 0 && (rule[k + 1]?.from ?? year) > year - 90; k--) once.add(rule[k]!.polity);
    return w.claims.find((c) => once.has(c.throne) && !w.realm(c.throne).alive && w.living(c.person) && w.age(c.person) >= GROWN && w.age(c.person) < 64);
  }

  /** The ruler is gone, by whatever way, and somebody has to follow. */
  fall(r: Realm, end: Reign['end'], causes: EventId[]): void {
    const { w } = this;
    if (!r.alive) return;
    const old = r.ruler;
    const regent = r.rec.reigns[r.rec.reigns.length - 1]!.how === 'regency';
    const event = this.vacate(r, end, causes);
    const why = event >= 0 ? [event] : causes;
    if (regent && r.ward >= 0 && w.living(r.ward)) {
      this.crownWard(r, old, why);
      return;
    }
    this.succeed(r, regent && r.ward >= 0 ? r.ward : old, why);
  }

  private crownWard(r: Realm, after: PersonId, causes: EventId[]): void {
    const { w } = this;
    const ward = r.ward;
    if (w.age(ward) < 11 && w.chance(0.8, 'next-regent', r.id, w.year)) {
      this.enthrone(r, this.regentFor(r, ward, w.rng.fork('regent', r.id, w.year)), 'regency', after, causes);
      return;
    }
    r.ward = -1;
    this.enthrone(r, ward, 'inherited', after, causes);
  }

  private age(h: Heir): number {
    return this.w.year - h.kid.born;
  }

  /** Those with a right to follow, in the order that the custom of the ruling people gives them. */
  private line(r: Realm, after: PersonId): Heir[] {
    const { w } = this;
    const custom = w.communities[r.people]!.customs;
    const kids = childrenOf(w, after).map((kid): Heir => ({ kid, parent: after }));
    const sibs: Heir[] = siblingsOf(w, after);
    const of = (list: Heir[], sex: 'f' | 'm'): Heir[] => list.filter((h) => h.kid.sex === sex);
    const issue = (list: Heir[]): Heir[] => {
      const out: Heir[] = [];
      for (const h of list) {
        // One branch of the family is enough; nobody looks up the others.
        if (this.age(h) < 30 || out.some((x) => this.age(x) >= GROWN)) continue;
        const id = raise(w, h.parent, h.kid);
        settleHousehold(w, id, 0);
        for (const kid of childrenOf(w, id)) out.push({ kid, parent: id });
      }
      return out;
    };
    let line: Heir[];
    if (custom.descent === 'matrilineal') {
      line = of(sibs, 'm');
      if (line.length === 0) line = of(issue(of(sibs, 'f')), 'm');
      if (line.length === 0) line = [...of(sibs, 'f'), ...of(kids, 'm')];
    } else if (custom.descent === 'bilateral' && w.chance(0.5, 'eldest', after)) line = kids.length > 0 ? kids : sibs;
    else {
      line = [...of(kids, 'm'), ...of(sibs, 'm')];
      if (line.length === 0) line = of(issue(of(sibs, 'm')), 'm');
      if (line.length === 0) line = [...of(kids, 'f'), ...of(sibs, 'f')];
    }
    return line.filter((h) => this.age(h) < 72);
  }

  private succeed(r: Realm, after: PersonId, causes: EventId[]): void {
    const { w, s } = this;
    r.ward = -1;
    const rng = w.rng.fork('succession', r.id, w.year);
    const custom = w.communities[r.people]!.customs.kingship;
    const all = this.line(r, after);
    // The next of kin may already wear another crown. Then the two countries become one, if the smaller can stomach it.
    const abroad = all[0] && !unthroned(w, all[0].kid) ? w.realm(w.life(all[0].kid.id).throne) : undefined;
    if (abroad?.alive && abroad !== r && r.towns.length <= 2 * abroad.towns.length && s.states.neighbours(abroad).some((n) => n.realm === r) && rng.chance(0.6)) {
      this.annex(abroad, r, 'union', causes);
      return;
    }
    const line = all.filter((h) => unthroned(w, h.kid));
    const grown = line.filter((h) => this.age(h) >= GROWN);

    if (custom === 'council' && r.kind !== 'empire' && r.kind !== 'confederation') {
      this.enthrone(r, newcomer(w, r.people, rng.chance(0.96) ? 'm' : 'f', rng.between(32, 52), r.id, { just: 0.6 }), 'elected', after, causes);
      return;
    }
    if (custom === 'elective') {
      const outsider = grown.length === 0 || rng.chance(0.07 + 0.16 * (1 - r.right));
      const captain = r.general >= 0 && w.living(r.general) && w.age(r.general) < 60 && rng.chance(0.5) ? r.general : -1;
      const heir = outsider ? undefined : rng.pickWeighted(grown, (_, k) => 1 / (1 + k))!;
      const who = heir ? raise(w, heir.parent, heir.kid) : captain >= 0 ? captain : newcomer(w, r.people, 'm', rng.between(28, 50), r.id, { martial: 0.65 });
      const event = this.enthrone(r, who, 'elected', after, causes);
      const passed = heir ? grown.find((h) => h !== heir) : grown[0];
      if (passed && rng.chance(0.12 + 0.3 * (1 - r.calm))) this.contest(r, passed, event, rng);
      return;
    }

    const first = line[0];
    if (!first) {
      this.noHeir(r, after, causes, rng);
      return;
    }
    if (this.age(first) < GROWN) {
      this.minority(r, first, grown, after, causes, rng);
      return;
    }
    const heir = raise(w, first.parent, first.kid);
    const event = this.enthrone(r, heir, 'inherited', after, causes);
    const rival = grown.find((h) => h !== first && this.age(h) < 60);
    if (!rival) return;
    // Great kingdoms with several grown sons are sometimes shared out, and never put together again.
    if (r.towns.length >= 6 && custom !== 'divine' && rng.chance(0.05 + 0.1 * (1 - r.calm))) {
      this.divide(r, rival, event, rng);
      return;
    }
    if (rng.chance(0.03 + 0.24 * (1 - r.calm) * (1.2 - r.right))) this.contest(r, rival, event, rng);
  }

  /** The heir is a child: an uncle takes the crown, or somebody rules in the child's name. */
  private minority(r: Realm, first: Heir, grown: Heir[], after: PersonId, causes: EventId[], rng: Rng): void {
    const { w } = this;
    const uncle = grown[0];
    if (uncle && rng.chance(0.4)) {
      this.enthrone(r, raise(w, uncle.parent, uncle.kid), 'inherited', after, causes);
      return;
    }
    const child = raise(w, first.parent, first.kid);
    if (this.age(first) >= 9 && rng.chance(0.3)) {
      this.enthrone(r, child, 'inherited', after, causes);
      return;
    }
    r.ward = child;
    hold(w, child, 'heir', r.capital, r.id);
    this.enthrone(r, this.regentFor(r, child, rng), 'regency', after, causes);
  }

  private regentFor(r: Realm, child: PersonId, rng: Rng): PersonId {
    const { w } = this;
    if (rng.chance(0.5)) {
      const mother = motherOf(w, child);
      if (mother >= 0 && w.living(mother) && w.life(mother).throne < 0) return mother;
    }
    const uncles = siblingsOf(w, w.persons[child]!.father >= 0 ? w.persons[child]!.father : child).filter((h) => h.kid.id !== child && w.year - h.kid.born >= 20 && h.kid.sex === 'm' && unthroned(w, h.kid));
    if (uncles.length > 0 && rng.chance(0.6)) return raise(w, uncles[0]!.parent, uncles[0]!.kid);
    if (r.general >= 0 && w.living(r.general)) return r.general;
    return newcomer(w, r.people, 'm', rng.between(36, 58), r.id);
  }

  /** The last of a line dies without anybody of the blood to follow. */
  private noHeir(r: Realm, after: PersonId, causes: EventId[], rng: Rng): void {
    const { w, s } = this;
    const claim = w.claims.find((c) => c.throne === r.id && w.age(c.person) >= GROWN && w.age(c.person) < 62);
    if (claim && rng.chance(0.6)) {
      this.enthrone(r, claim.person, 'inherited', after, [...causes, claim.event]);
      return;
    }
    // A vassal without an heir falls to its lord.
    if (r.overlord >= 0) {
      const lord = w.realm(r.overlord);
      if (lord.alive && rng.chance(0.55) && s.states.neighbours(lord).some((n) => n.realm === r && n.days < 0.9 * lord.reach)) {
        this.annex(lord, r, 'union', causes);
        return;
      }
    }
    if (r.kind === 'chiefdom' && rng.chance(0.15)) {
      s.states.finish(r, 'collapse', -1, causes);
      return;
    }
    const widow = w.persons[after]!.spouses.find((x) => w.living(x) && w.age(x) < 60 && w.life(x).throne < 0);
    if (widow !== undefined && rng.chance(0.18)) {
      this.enthrone(r, widow, 'elected', after, causes);
      return;
    }
    const captain = r.general >= 0 && w.living(r.general) ? r.general : -1;
    this.enthrone(r, captain >= 0 && rng.chance(0.65) ? captain : newcomer(w, r.people, 'm', rng.between(28, 50), r.id), 'elected', after, causes);
    r.right = Math.min(r.right, 0.35);
    r.calm *= 0.8;
  }

  /** All that belonged to one state becomes part of another without a fight. */
  annex(lord: Realm, r: Realm, cause: 'union' | 'conquest', causes: EventId[]): void {
    const { s, w } = this;
    const towns = r.towns.slice();
    s.states.finish(r, cause, lord.id, causes);
    if (!lord.alive) return;
    for (const id of towns) if (w.town(id).alive && w.town(id).realm < 0) s.states.take(w.town(id), lord);
    lord.burden = Math.max(0, lord.burden - 0.04 * towns.length);
    s.states.refresh(lord);
  }

  /** The other son does not accept it. */
  private contest(r: Realm, rival: Heir, cause: EventId, rng: Rng): void {
    const { w, s } = this;
    const who = raise(w, rival.parent, rival.kid);
    if (who === r.ruler) return;
    const seat = r.capital;
    const p = 0.28 + 0.3 * (w.persons[who]!.traits.martial - w.persons[r.ruler]!.traits.martial) + 0.25 * (0.5 - r.right);
    const success = rng.chance(p);
    const event = w.log({ t: 'rebellion', polity: r.id, settlement: seat, leader: who, success }, 0.2 + 0.3 * this.renown(r), [cause]);
    r.shock = event;
    r.shockYear = w.year;
    r.calm = clamp01(r.calm - 0.12);
    r.bled = clamp01(r.bled + 0.15);
    r.burden *= 0.8;
    if (success) {
      this.usurp(r, who, [event], rng);
      return;
    }
    if (rng.chance(0.5)) this.execute(who, seat, event);
    else {
      const claim = this.exile(who, r, event);
      if (claim) s.states.hold(r, claim.host, 0.3, event);
      else this.execute(who, seat, event);
    }
  }

  /** Two sons, two kingdoms. */
  private divide(r: Realm, rival: Heir, cause: EventId, rng: Rng): void {
    const { w, s } = this;
    const seat = w.town(r.capital);
    const others = r.towns.map((id) => w.town(id)).filter((t) => t !== seat);
    others.sort((a, b) => b.pop - a.pop || a.id - b.id);
    const second = others.find((t) => t.order > 0.5 && !seat.links.some((l) => l.to === t.id && l.days < 2.5));
    if (!second) return;
    // Each town goes with the nearer of the two seats.
    s.roads.search(w, [seat.id, second.id], 60);
    const share = others.filter((t) => t !== second && s.roads.source(t.id) === second.id);
    const who = raise(w, rival.parent, rival.kid);
    const q = s.states.found({ town: second, people: r.people, kind: second.pop > 3000 && second.order > 0.72 ? 'city-state' : 'chiefdom', ruler: who, with: share, heirOf: r.id, spirit: 0.8 * r.spirit, causes: [cause] });
    s.states.refresh(r);
    s.states.hold(r, q.id, 0.25 + 0.3 * rng.float(), q.shock);
    s.states.hold(q, r.id, 0.25 + 0.3 * rng.float(), q.shock);
  }

  /** The throne is taken from the one who sits on it. */
  coup(r: Realm, causes: EventId[]): void {
    const { w } = this;
    const rng = w.rng.fork('coup', r.id, w.year);
    const old = r.ruler;
    const captain = r.general >= 0 && w.living(r.general) && w.age(r.general) < 66 ? r.general : -1;
    const brothers = siblingsOf(w, old).filter((h) => h.kid.sex === 'm' && w.year - h.kid.born >= 20 && w.year - h.kid.born < 60 && unthroned(w, h.kid));
    const sons = childrenOf(w, old).filter((k) => k.sex === 'm' && w.year - k.born >= 20 && unthroned(w, k));
    const pick = rng.weighted([captain >= 0 ? 1.4 + w.persons[captain]!.traits.martial : 0, brothers.length > 0 ? 0.8 : 0, sons.length > 0 && w.age(old) > 45 ? 0.5 : 0, 1]);
    const who =
      pick === 0 ? captain : pick === 1 ? raise(w, brothers[0]!.parent, brothers[0]!.kid) : pick === 2 ? raise(w, old, sons[0]!) : newcomer(w, r.people, 'm', rng.between(28, 50), r.id, { martial: 0.75, vain: 0.65, just: 0.35 });
    if (who === old) return;
    if (pick === 3) {
      const since = Math.max(w.year - rng.between(2, 8), w.persons[who]!.born + 22);
      if (since < w.year) w.persons[who]!.roles.push({ from: since, to: w.year, role: 'general', at: r.capital, polity: r.id });
    }
    this.usurp(r, who, causes, rng);
  }

  /** Install a usurper and deal with those who stood in the way. */
  private usurp(r: Realm, who: PersonId, causes: EventId[], rng: Rng): void {
    const { w, s } = this;
    const old = r.ruler;
    const victim = r.ward >= 0 && r.ward !== who && w.living(r.ward) ? r.ward : -1;
    const kin = this.related(who, old);
    const p = w.persons[who]!.traits;
    const flees = rng.chance(0.24);
    const end: Reign['end'] = flees ? 'deposed' : rng.chance(0.6) ? 'assassinated' : 'killed';
    const heir = kin ? -1 : this.hope(old);
    const gone = this.vacate(r, end, causes);
    if (r.general >= 0 && r.general !== who && w.living(r.general) && rng.chance(0.4)) {
      lay(w, r.general);
      r.general = -1;
    }
    const event = this.enthrone(r, who, 'usurped', old, gone >= 0 ? [gone, ...causes] : causes);
    r.shock = event;
    r.shockYear = w.year;
    // A new family clears the old ones out of the palace.
    r.burden *= kin ? 0.75 : 0.5;
    if (victim >= 0) {
      if (rng.chance(0.55)) this.kill(victim, 'killed', r.capital, [event], 0.1);
      else this.exile(victim, r, event);
      r.ward = -1;
    }
    for (const x of [flees ? old : -1, heir]) {
      if (x < 0 || !w.living(x)) continue;
      const claim = this.exile(x, r, event);
      if (claim) s.states.hold(r, claim.host, 0.25, event);
      else if (x === old) this.execute(x, r.capital, event);
    }
    // Vanity, fear and a bad conscience all reach for the chisel.
    const hate = 0.12 + 0.5 * p.vain + 0.2 * (kin ? 0 : 1) - 0.25 * p.just;
    if (this.hasMonuments(r) && rng.chance(hate)) this.erase(r, who, old, [event]);
  }

  /** A name can only be struck out where somebody has written or carved it. */
  private hasMonuments(r: Realm): boolean {
    return r.letters >= 0;
  }

  /** Strike a predecessor's name from the monuments. */
  erase(r: Realm, by: PersonId, of: PersonId, causes: EventId[]): void {
    const { w } = this;
    const reign = r.rec.reigns.find((x) => x.person === of && !x.erasedBy);
    if (!reign || of === by) return;
    for (const x of r.rec.reigns) if (x.person === of && !x.erasedBy) x.erasedBy = { person: by, year: w.year };
    w.log({ t: 'erasure', of, by, polity: r.id }, 0.24 + 0.2 * this.renown(r), causes);
  }

  /** A claimant is put on the throne by foreign arms. */
  install(r: Realm, who: PersonId, causes: EventId[]): EventId {
    const { w } = this;
    const old = r.ruler;
    const rng = w.rng.fork('install', r.id, w.year);
    if (r.ward >= 0 && r.ward !== who && w.living(r.ward)) lay(w, r.ward);
    r.ward = -1;
    const robbed = r.rec.reigns.find((x) => x.erasedBy?.person === old);
    this.vacate(r, rng.chance(0.65) ? 'killed' : 'deposed', causes);
    const event = this.enthrone(r, who, 'installed', old, causes);
    if (w.living(old) && !this.exile(old, r, event)) this.execute(old, r.capital, event);
    // Whoever erased the family's name can expect the same.
    if (this.hasMonuments(r) && rng.chance(robbed ? 0.9 : 0.45)) this.erase(r, who, old, [event]);
    return event;
  }

  appoint(r: Realm): PersonId {
    const { w } = this;
    if (r.general >= 0 && w.living(r.general) && w.age(r.general) < 68) return r.general;
    if (r.general >= 0) lay(w, r.general, 'general');
    const rng = w.rng.fork('general', r.id, w.year);
    // Not one who sits on a throne of his own, nor one who has fled to an enemy.
    const brothers = siblingsOf(w, r.ruler).filter((h) => h.kid.sex === 'm' && w.year - h.kid.born >= 22 && w.year - h.kid.born < 52 && unthroned(w, h.kid) && !w.claims.some((c) => c.person === h.kid.id));
    const who = brothers.length > 0 && rng.chance(0.35) ? raise(w, brothers[0]!.parent, brothers[0]!.kid) : newcomer(w, r.people, 'm', rng.between(27, 46), r.id, { martial: 0.75 });
    if (who === r.ruler) return -1;
    hold(w, who, 'general', r.capital, r.id);
    r.general = who;
    return who;
  }

  yearly(r: Realm): void {
    const { w } = this;
    const l = w.life(r.ruler);
    if (r.general >= 0 && w.life(r.general).span <= w.year && w.life(r.general).alive) {
      die(w, r.general);
      r.general = -1;
    }
    if (l.span <= w.year) {
      this.fall(r, 'died', []);
      return;
    }
    const reign = r.rec.reigns[r.rec.reigns.length - 1]!;
    if (r.ward >= 0) {
      this.guardian(r, reign);
      return;
    }
    const custom = w.communities[r.people]!.customs.kingship;
    if (custom === 'council' && reign.how === 'elected' && r.kind !== 'empire' && w.year - reign.from >= 8 && r.wars.length === 0 && w.chance(0.09, 'term', r.id, w.year)) {
      this.fall(r, 'abdicated', []);
      return;
    }
    // Knives at court: rare, and rarely explained.
    if (r.kind !== 'chiefdom' && w.chance(0.0016 + 0.006 * ramp(r.right, 0.4, 0.1), 'knife', r.id, w.year)) this.fall(r, 'assassinated', [w.year - r.shockYear < 12 ? r.shock : -1]);
  }

  /** A regent with a growing ward. */
  private guardian(r: Realm, reign: Reign): void {
    const { w } = this;
    const ward = r.ward;
    const rng = w.rng.fork('guardian', r.id, w.year);
    const wl = w.life(ward);
    if (wl.span <= w.year) {
      const event = this.kill(ward, 'natural', r.capital, [], 0.12);
      // Whoever is nearest to the dead child follows; that may well be the regent.
      this.vacate(r, 'abdicated', [event]);
      this.succeed(r, ward, [event]);
      return;
    }
    const regent = r.ruler;
    const p = w.persons[regent]!.traits;
    const mother = w.persons[ward]!.mother === regent;
    if (w.age(ward) >= GROWN || (w.age(ward) >= 13 && rng.chance(0.2))) {
      const greedy = !mother && rng.chance(0.12 + 0.35 * (1 - p.just) * (0.4 + p.martial));
      if (greedy) {
        this.seize(r, regent, ward, reign, rng);
        return;
      }
      r.ward = -1;
      this.vacate(r, 'abdicated', []);
      this.enthrone(r, ward, 'inherited', regent, []);
      if (w.living(regent) && !mother && rng.chance(0.12)) this.execute(regent, r.capital, w.events.length - 1);
      return;
    }
    if (!mother && rng.chance(0.012 * (1.3 - p.just))) this.seize(r, regent, ward, reign, rng);
  }

  /** The regent keeps what he was lent. */
  private seize(r: Realm, regent: PersonId, ward: PersonId, reign: Reign, rng: Rng): void {
    const { w } = this;
    r.ward = -1;
    reign.to = w.year;
    reign.end = 'abdicated';
    const event = this.enthrone(r, regent, 'usurped', ward, []);
    r.shock = event;
    r.shockYear = w.year;
    if (rng.chance(0.6)) this.kill(ward, 'killed', r.capital, [event], 0.2);
    else this.exile(ward, r, event);
  }

  /** Exiles grow old, find a use, or are forgotten. */
  claimants(): void {
    const { w } = this;
    for (const c of w.claims.slice()) {
      const l = w.life(c.person);
      if (l.span <= w.year) {
        die(w, c.person);
        w.claims = w.claims.filter((x) => x !== c);
        continue;
      }
      const host = w.realm(c.host);
      if (host.alive) continue;
      const other = this.courtsNear(host).find((q) => q.alive && q.id !== c.throne);
      if (other) c.host = other.id;
      else w.claims = w.claims.filter((x) => x !== c);
    }
  }

  /** Close the books on everybody whose death nobody recorded: they died, or will die, in their time. */
  finish(): void {
    const { w } = this;
    for (const l of w.lives) {
      if (!l.alive) continue;
      const p: Person = l.rec;
      p.died = l.span;
      for (const r of p.roles) if (r.to < 0) r.to = Math.max(r.from, Math.min(w.year, l.span));
    }
  }
}
