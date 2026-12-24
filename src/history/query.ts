/**
 * Read-only questions to a finished history: who ruled here, who lived there, what could a scribe in this town have heard
 * of. Everything the later stages need to know about the past they ask here. Indexes are built when first needed.
 */
import { dpow, lastAtOrBefore } from '../kernel/index.ts';
import type { CellId, Planet } from '../planet/types.ts';
import {
  EPOCH_YEARS,
  POP_UNIT,
  SNAPSHOT_YEARS,
  type CommId,
  type Contact,
  type DeityId,
  type EventId,
  type HEvent,
  type History,
  type NameSeed,
  type Person,
  type PersonId,
  type PersonRole,
  type Polity,
  type PolityId,
  type Reign,
  type Settlement,
  type SettlementId,
  type Snapshot,
  type TradeRoute,
  type Work,
} from './types.ts';

/** An event as somebody somewhere knows of it. */
export interface Tiding {
  event: HEvent;
  /** Year in which word of it arrived. */
  heard: number;
  km: number;
  /** 0..1, how much of it would still be told in the year asked about. */
  vivid: number;
}

export interface WorkState {
  work: Work;
  state: 'standing' | 'burned' | 'demolished' | 'robbed' | 'collapsed';
}

export interface CourtMember {
  person: PersonId;
  role: PersonRole;
  at: SettlementId | -1;
}

/** A day in the reckoning of one people. Months and days count from 1. */
export interface CalendarDate {
  month: number;
  monthName: NameSeed;
  day: number;
  /** How the year is said: counted from a founding, by a ruler's years, or by what happened in it. */
  year: { t: 'era'; n: number } | { t: 'regnal'; ruler: PersonId; n: number } | { t: 'event'; event: EventId } | { t: 'none' };
}

interface EventIndex {
  town: Map<SettlementId, EventId[]>;
  polity: Map<PolityId, EventId[]>;
  person: Map<PersonId, EventId[]>;
  comm: Map<CommId, EventId[]>;
  war: Map<number, EventId[]>;
}

const from = (x: { from: number }): number => x.from;

export class Chronicle {
  readonly planet: Planet;
  readonly history: History;
  private index?: EventIndex;
  private landIndexes?: Int32Array;
  private childrenIndex?: Map<PersonId, PersonId[]>;
  private routeIndex?: Map<SettlementId, TradeRoute[]>;
  private rolesIndex?: Map<PolityId, PersonId[]>;
  private rulesIndex?: Map<PolityId, SettlementId[]>;

  constructor(planet: Planet, history: History) {
    this.planet = planet;
    this.history = history;
  }

  // -- Land ---------------------------------------------------------------------------------------------------------

  /** Position of a cell in the snapshot arrays, or -1 at sea. */
  landIndex(cell: CellId): number {
    if (!this.landIndexes) {
      this.landIndexes = new Int32Array(this.planet.grid.count).fill(-1);
      this.history.landCells.forEach((c, i) => (this.landIndexes![c] = i));
    }
    return this.landIndexes[cell]!;
  }

  /** The map in force in a year: the last one drawn before it. */
  snapshotAt(year: number): Snapshot {
    const { snapshots } = this.history;
    return snapshots[Math.max(0, Math.min(snapshots.length - 1, Math.floor(year / SNAPSHOT_YEARS)))]!;
  }

  /** People living in a cell, -1 for none. Good to within `SNAPSHOT_YEARS`. */
  peopleAt(cell: CellId, year: number): CommId {
    const i = this.landIndex(cell);
    return i < 0 ? -1 : this.snapshotAt(year).comm[i]!;
  }

  /** State ruling the country at a cell, -1 for none. Good to within `SNAPSHOT_YEARS`. */
  stateAt(cell: CellId, year: number): PolityId {
    const i = this.landIndex(cell);
    return i < 0 ? -1 : this.snapshotAt(year).polity[i]!;
  }

  /** Persons living in the country at a cell, to the nearest ten. Good to within `SNAPSHOT_YEARS`. */
  headcountAt(cell: CellId, year: number): number {
    const i = this.landIndex(cell);
    return i < 0 ? 0 : this.snapshotAt(year).pop[i]! * POP_UNIT;
  }

  km(a: CellId, b: CellId): number {
    const { x, y, z, radiusKm } = this.planet.grid;
    const dx = x[a]! - x[b]!;
    const dy = y[a]! - y[b]!;
    const dz = z[a]! - z[b]!;
    const chord = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return radiusKm * chord * (1 + (chord * chord) / 24);
  }

  // -- Towns --------------------------------------------------------------------------------------------------------

  town(id: SettlementId): Settlement {
    return this.history.settlements[id]!;
  }

  inhabited(town: SettlementId, year: number): boolean {
    const t = this.town(town);
    return year >= t.founded && (t.abandoned < 0 || year < t.abandoned);
  }

  townsAt(year: number): SettlementId[] {
    return this.history.settlements.filter((t) => this.inhabited(t.id, year)).map((t) => t.id);
  }

  townsNear(cell: CellId, year: number, km: number): SettlementId[] {
    return this.townsAt(year)
      .map((id) => ({ id, d: this.km(cell, this.town(id).cell) }))
      .filter((x) => x.d <= km)
      .sort((a, b) => a.d - b.d || a.id - b.id)
      .map((x) => x.id);
  }

  /** The people that sets the tone in a town. */
  peopleOf(town: SettlementId, year: number): CommId {
    return last(this.town(town).people, year)?.comm ?? -1;
  }

  /** The state a town belongs to, -1 for none. */
  stateOf(town: SettlementId, year: number): PolityId {
    return this.inhabited(town, year) ? (last(this.town(town).rule, year)?.polity ?? -1) : -1;
  }

  /** Inhabitants, interpolated between the samples. */
  populationOf(town: SettlementId, year: number): number {
    const t = this.town(town);
    if (!this.inhabited(town, year)) return 0;
    const x = (year - t.founded) / EPOCH_YEARS;
    const k = Math.floor(x);
    const a = t.population[Math.min(k, t.population.length - 1)]!;
    const b = t.population[Math.min(k + 1, t.population.length - 1)]!;
    return Math.round(a + (b - a) * (x - k));
  }

  /** What stands in a town, and in what state, at the end of a year. */
  worksOf(town: SettlementId, year: number): WorkState[] {
    const out: WorkState[] = [];
    for (const work of this.town(town).works) {
      if (work.built > year) continue;
      let state: WorkState['state'] = 'standing';
      for (const h of work.history) if (h.year <= year) state = h.what === 'rebuilt' ? 'standing' : h.what;
      out.push({ work, state });
    }
    return out;
  }

  /** Who ruled in a town: the ruler of its state. */
  rulerOf(town: SettlementId, year: number): PersonId {
    const p = this.stateOf(town, year);
    return p < 0 ? -1 : (this.reignAt(p, year)?.person ?? -1);
  }

  // -- States -------------------------------------------------------------------------------------------------------

  state(id: PolityId): Polity {
    return this.history.polities[id]!;
  }

  exists(polity: PolityId, year: number): boolean {
    const p = this.state(polity);
    return year >= p.founded && (p.ended < 0 || year < p.ended);
  }

  statesAt(year: number): PolityId[] {
    return this.history.polities.filter((p) => this.exists(p.id, year)).map((p) => p.id);
  }

  kindOf(polity: PolityId, year: number): Polity['kind'][number]['what'] {
    return (last(this.state(polity).kind, year) ?? this.state(polity).kind[0]!).what;
  }

  capitalOf(polity: PolityId, year: number): SettlementId {
    return (last(this.state(polity).capital, year) ?? this.state(polity).capital[0]!).settlement;
  }

  rulingPeopleOf(polity: PolityId, year: number): CommId {
    return (last(this.state(polity).people, year) ?? this.state(polity).people[0]!).comm;
  }

  overlordOf(polity: PolityId, year: number): PolityId {
    return this.exists(polity, year) ? (last(this.state(polity).overlord, year)?.polity ?? -1) : -1;
  }

  vassalsOf(polity: PolityId, year: number): PolityId[] {
    return this.statesAt(year).filter((q) => this.overlordOf(q, year) === polity);
  }

  townsOf(polity: PolityId, year: number): SettlementId[] {
    if (!this.rulesIndex) {
      this.rulesIndex = new Map();
      for (const t of this.history.settlements) for (const p of new Set(t.rule.map((r) => r.polity))) if (p >= 0) push(this.rulesIndex, p, t.id);
    }
    return (this.rulesIndex.get(polity) ?? []).filter((t) => this.stateOf(t, year) === polity);
  }

  /** States whose towns lie within `km` of towns of this one, nearest first. */
  neighboursOf(polity: PolityId, year: number, km = 450): PolityId[] {
    const near = new Map<PolityId, number>();
    const own = this.townsOf(polity, year);
    for (const id of this.townsAt(year)) {
      const q = this.stateOf(id, year);
      if (q < 0 || q === polity) continue;
      for (const o of own) {
        const d = this.km(this.town(o).cell, this.town(id).cell);
        if (d <= km && d < (near.get(q) ?? Infinity)) near.set(q, d);
      }
    }
    return [...near].sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([q]) => q);
  }

  /** The reign in force at the end of a year; in a year of change that is the later one. */
  reignAt(polity: PolityId, year: number): Reign | undefined {
    if (!this.exists(polity, year)) return undefined;
    return last(this.state(polity).reigns, year);
  }

  /** "Year n of king X": the first full year after the accession counts as 1, the year of accession as 0. */
  regnalYear(polity: PolityId, year: number): { ruler: PersonId; n: number } | undefined {
    const r = this.reignAt(polity, year);
    return r && { ruler: r.person, n: year - r.from };
  }

  /** Reigns grouped by ruling house, in order of first appearance. */
  dynasties(polity: PolityId): { dynasty: number; reigns: Reign[] }[] {
    const out = new Map<number, Reign[]>();
    for (const r of this.state(polity).reigns) push(out, r.dynasty, r);
    return [...out].map(([dynasty, reigns]) => ({ dynasty, reigns }));
  }

  /** Writing tradition used by the clerks of a state, -1 for none. */
  writingOf(polity: PolityId, year: number): number {
    for (const x of this.state(polity).writing) if (x.from <= year && year < Math.max(x.to, x.from + 1)) return x.tradition;
    return -1;
  }

  /** Writing tradition in use in a town, -1 for none. */
  writingAt(town: SettlementId, year: number): number {
    const p = this.stateOf(town, year);
    return p < 0 ? -1 : this.writingOf(p, year);
  }

  // -- People -------------------------------------------------------------------------------------------------------

  person(id: PersonId): Person {
    return this.history.persons[id]!;
  }

  living(person: PersonId, year: number): boolean {
    const p = this.person(person);
    return p.born <= year && year <= p.died;
  }

  /** Those who hold an office of the state in a year, the ruler first. */
  courtOf(polity: PolityId, year: number): CourtMember[] {
    if (!this.rolesIndex) {
      this.rolesIndex = new Map();
      for (const p of this.history.persons) for (const q of new Set(p.roles.map((r) => r.polity))) if (q >= 0) push(this.rolesIndex, q, p.id);
    }
    const out: CourtMember[] = [];
    for (const id of this.rolesIndex.get(polity) ?? []) {
      if (!this.living(id, year)) continue;
      for (const r of this.person(id).roles) if (r.polity === polity && r.from <= year && year <= r.to) out.push({ person: id, role: r.role, at: r.at });
    }
    return out.sort((a, b) => (a.role === 'ruler' ? 0 : 1) - (b.role === 'ruler' ? 0 : 1) || a.person - b.person);
  }

  childrenOf(person: PersonId): PersonId[] {
    if (!this.childrenIndex) {
      this.childrenIndex = new Map();
      for (const p of this.history.persons) for (const q of [p.father, p.mother]) if (q >= 0) push(this.childrenIndex, q, p.id);
    }
    return this.childrenIndex.get(person) ?? [];
  }

  // -- Peoples ------------------------------------------------------------------------------------------------------

  /** Peoples alive in a year. */
  peoplesAt(year: number): CommId[] {
    return this.history.communities.filter((c) => c.born <= year && (c.died < 0 || year < c.died)).map((c) => c.id);
  }

  godsOf(comm: CommId, year: number): DeityId[] {
    return last(this.history.communities[comm]!.pantheon, year)?.gods ?? [];
  }

  contactsOf(comm: CommId, year: number): Contact[] {
    const e = this.history.contacts[Math.min(this.history.contacts.length - 1, Math.floor(year / EPOCH_YEARS))];
    return e ? e.contacts.filter((c) => c.a === comm || c.b === comm) : [];
  }

  // -- Trade --------------------------------------------------------------------------------------------------------

  routesOf(town: SettlementId, year: number): TradeRoute[] {
    if (!this.routeIndex) {
      this.routeIndex = new Map();
      for (const r of this.history.routes) for (const t of [r.a, r.b]) push(this.routeIndex, t, r);
    }
    return (this.routeIndex.get(town) ?? []).filter((r) => r.from <= year && year <= r.to);
  }

  /** Towns at the other end of the routes in use, busiest first. */
  partnersOf(town: SettlementId, year: number): SettlementId[] {
    return this.routesOf(town, year)
      .sort((p, q) => q.volume - p.volume || p.id - q.id)
      .map((r) => (r.a === town ? r.b : r.a));
  }

  // -- Events -------------------------------------------------------------------------------------------------------

  event(id: EventId): HEvent {
    return this.history.events[id]!;
  }

  /** Events with `from <= year <= to`, in order. */
  eventsBetween(from: number, to: number): HEvent[] {
    const { events } = this.history;
    return events.slice(lastAtOrBefore(events, from - 1, (e) => e.year) + 1, lastAtOrBefore(events, to, (e) => e.year) + 1);
  }

  eventsOfTown(town: SettlementId): HEvent[] {
    return this.look('town', town);
  }
  eventsOfState(polity: PolityId): HEvent[] {
    return this.look('polity', polity);
  }
  eventsOfPerson(person: PersonId): HEvent[] {
    return this.look('person', person);
  }
  eventsOfPeople(comm: CommId): HEvent[] {
    return this.look('comm', comm);
  }
  eventsOfWar(war: number): HEvent[] {
    return this.look('war', war);
  }

  private look(kind: keyof EventIndex, id: number): HEvent[] {
    this.index ??= this.buildIndex();
    return (this.index[kind].get(id) ?? []).map((e) => this.event(e));
  }

  private buildIndex(): EventIndex {
    const index: EventIndex = { town: new Map(), polity: new Map(), person: new Map(), comm: new Map(), war: new Map() };
    for (const e of this.history.events) {
      const who = partiesOf(e);
      for (const kind of ['town', 'polity', 'person', 'comm'] as const) for (const id of new Set(who[kind])) if (id >= 0) push(index[kind], id, e.id);
      if ('war' in e && e.war >= 0) push(index.war, e.war, e.id);
    }
    return index;
  }

  /** Where an event took place; for what concerns a whole state, its capital. Empty for signs in the sky seen everywhere. */
  placesOf(e: HEvent): CellId[] {
    const cell = (t: SettlementId): CellId => this.town(t).cell;
    const seat = (p: PolityId): CellId => cell(this.capitalOf(p, e.year));
    switch (e.t) {
      case 'migration':
        return [e.from, e.to];
      case 'famine':
        return e.cells;
      case 'battle':
      case 'eruption':
      case 'quake':
        return [e.cell];
      case 'plague':
      case 'flood':
      case 'eclipse':
        return e.settlements.map(cell);
      case 'comet':
      case 'newstar':
        return [];
      case 'treaty':
        return [seat(e.a), seat(e.b)];
      case 'war':
        return [seat(e.attacker), seat(e.defender)];
      case 'tribute':
        return [seat(e.from), seat(e.to)];
      case 'marriage':
        return [seat(e.between[0]), seat(e.between[1])];
      case 'accession':
      case 'erasure':
      case 'reform':
      case 'state-end':
        return [seat(e.polity)];
      case 'death': {
        if (e.at >= 0) return [cell(e.at)];
        const roles = this.person(e.person).roles;
        const p = roles[roles.length - 1]?.polity ?? -1;
        return p >= 0 ? [seat(p)] : [];
      }
      case 'deportation':
        return [cell(e.from), cell(e.to)];
      case 'invention':
        return [e.settlement >= 0 ? cell(e.settlement) : this.history.communities[e.comm]!.origin];
      case 'adoption':
      case 'split':
      case 'shift':
      case 'absorbed':
        return [this.history.communities[e.comm]!.origin];
      default:
        return [cell(e.settlement)];
    }
  }

  /** Events within `km` of a place and `years` of a year, most important first. */
  eventsNear(cell: CellId, year: number, km: number, years: number): HEvent[] {
    return this.eventsBetween(year - years, year + years)
      .filter((e) => this.placesOf(e).some((c) => this.km(c, cell) <= km))
      .sort((a, b) => b.weight - a.weight || a.id - b.id);
  }

  /**
   * What people in a town could have heard of by a given year, latest first. News travels with traders and refugees, so it
   * comes late from far away; small matters do not get far; old matters fade unless they were great, or concern the town
   * itself or its own state.
   */
  eventsKnownAt(town: SettlementId, year: number, span = 150): Tiding[] {
    const here = this.town(town).cell;
    const state = this.stateOf(town, year);
    const out: Tiding[] = [];
    for (const event of this.eventsBetween(year - span, year)) {
      const places = this.placesOf(event);
      let km = places.length === 0 ? 0 : Infinity;
      for (const c of places) km = Math.min(km, this.km(c, here));
      const parties = partiesOf(event);
      const ours = parties.town.includes(town) || (state >= 0 && parties.polity.includes(state));
      const reach = ours ? Infinity : 120 + 4200 * dpow(event.weight, 1.4);
      if (km > reach) continue;
      const heard = event.year + Math.floor(km / 900);
      if (heard > year) continue;
      const memory = (ours ? 60 : 25) + 320 * event.weight;
      const vivid = Math.max(0, 1 - (year - heard) / memory);
      if (vivid > 0) out.push({ event, heard, km, vivid });
    }
    return out.reverse();
  }

  /** The chain of earlier events that led to one, nearest causes first. */
  causesOf(id: EventId, depth = 6): HEvent[] {
    const seen = new Set<EventId>([id]);
    let front = [id];
    const out: HEvent[] = [];
    for (let k = 0; k < depth && front.length > 0; k++) {
      const next: EventId[] = [];
      for (const e of front)
        for (const c of this.event(e).causes)
          if (!seen.has(c)) {
            seen.add(c);
            next.push(c);
            out.push(this.event(c));
          }
      front = next;
    }
    return out;
  }

  // -- Time ---------------------------------------------------------------------------------------------------------

  /** A day of a year as the scribes of a people under a given state would write it. */
  dateOf(comm: CommId, polity: PolityId, year: number, day: number): CalendarDate {
    const { calendar } = this.history.communities[comm]!;
    const { yearDays } = this.planet.sky;
    const season = { spring: 0.22, summer: 0.47, autumn: 0.72, winter: 0.97 }[calendar.newYear];
    const since = (((day / yearDays - season) % 1) + 1) % 1;
    const exact = since * calendar.months;
    const month = Math.floor(exact);
    const date: CalendarDate = { month: month + 1, monthName: calendar.monthNames[month]!, day: 1 + Math.floor((exact - month) * (yearDays / calendar.months)), year: { t: 'none' } };
    const regnal = polity >= 0 ? this.regnalYear(polity, year) : undefined;
    if (calendar.dating === 'era' && calendar.eraStart !== undefined && calendar.eraStart <= year) date.year = { t: 'era', n: year - calendar.eraStart + 1 };
    else if (calendar.dating === 'event') {
      // A year is called after the most talked-of thing that had happened by the time it began.
      const told = (polity >= 0 ? this.eventsOfState(polity) : []).filter((e) => e.year === year - 1).sort((a, b) => b.weight - a.weight || a.id - b.id)[0];
      if (told) date.year = { t: 'event', event: told.id };
      else if (regnal) date.year = { t: 'regnal', ...regnal };
    } else if (regnal) date.year = { t: 'regnal', ...regnal };
    return date;
  }
}

/** The entry in force in a year: the last one that began by then. */
function last<T extends { from: number }>(list: readonly T[], year: number): T | undefined {
  const k = lastAtOrBefore(list, year, from);
  return k < 0 ? undefined : list[k];
}

function push<K, V>(m: Map<K, V[]>, key: K, value: V): void {
  const l = m.get(key);
  if (l) l.push(value);
  else m.set(key, [value]);
}

/** Everybody and everything that an event is about. */
export function partiesOf(e: HEvent): { town: SettlementId[]; polity: PolityId[]; person: PersonId[]; comm: CommId[] } {
  const o = { town: [] as number[], polity: [] as number[], person: [] as number[], comm: [] as number[] };
  switch (e.t) {
    case 'migration':
      o.comm.push(e.comm);
      break;
    case 'split':
      o.comm.push(e.comm, e.from);
      break;
    case 'shift':
      o.comm.push(e.comm, e.to);
      break;
    case 'absorbed':
      o.comm.push(e.comm, e.by);
      break;
    case 'founding':
      o.town.push(e.settlement, e.mother);
      o.person.push(e.person);
      o.comm.push(e.by);
      break;
    case 'state':
      o.town.push(e.settlement);
      o.polity.push(e.polity, e.from);
      o.person.push(e.person);
      break;
    case 'state-end':
      o.polity.push(e.polity, e.by);
      break;
    case 'accession':
      o.polity.push(e.polity);
      o.person.push(e.person, e.after);
      break;
    case 'death':
      o.person.push(e.person);
      o.town.push(e.at);
      break;
    case 'marriage':
      o.person.push(e.a, e.b);
      o.polity.push(...e.between);
      break;
    case 'war':
      o.polity.push(e.attacker, e.defender);
      break;
    case 'battle':
      o.polity.push(e.winner, e.loser);
      o.person.push(...e.commanders);
      o.town.push(e.near);
      break;
    case 'siege':
    case 'sack':
      o.town.push(e.settlement);
      o.polity.push(e.by);
      break;
    case 'raid':
      o.town.push(e.settlement);
      o.comm.push(e.by);
      break;
    case 'conquest':
      o.town.push(e.settlement);
      o.polity.push(e.by, e.from);
      break;
    case 'treaty':
      o.polity.push(e.a, e.b);
      for (const t of e.terms) if (t.t === 'marriage') o.person.push(t.person, t.to);
      else if (t.t === 'hostage') o.person.push(t.person);
      break;
    case 'tribute':
      o.polity.push(e.from, e.to);
      break;
    case 'rebellion':
      o.polity.push(e.polity);
      o.town.push(e.settlement);
      o.person.push(e.leader);
      break;
    case 'deportation':
      o.comm.push(e.comm);
      o.town.push(e.from, e.to);
      o.polity.push(e.by);
      break;
    case 'building':
      o.town.push(e.settlement);
      o.person.push(e.by);
      break;
    case 'invention':
      o.comm.push(e.comm);
      o.town.push(e.settlement);
      break;
    case 'adoption':
      o.comm.push(e.comm, e.from);
      break;
    case 'cult':
      o.town.push(e.settlement);
      o.comm.push(e.from);
      break;
    case 'erasure':
      o.person.push(e.of, e.by);
      o.polity.push(e.polity);
      break;
    case 'reform':
      o.polity.push(e.polity);
      o.person.push(e.person);
      break;
    case 'plague':
    case 'flood':
    case 'quake':
    case 'eruption':
    case 'eclipse':
      o.town.push(...e.settlements);
      break;
    case 'abandonment':
    case 'writing':
    case 'silence':
      o.town.push(e.settlement);
      break;
    case 'famine':
    case 'comet':
    case 'newstar':
      break;
  }
  return o;
}
