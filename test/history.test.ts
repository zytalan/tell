import { describe, expect, it } from 'vitest';
import { makePlanet } from '../src/planet/index.ts';
import type { Planet } from '../src/planet/types.ts';
import {
  Chronicle,
  EPOCH_YEARS,
  makeHistory,
  SNAPSHOT_YEARS,
  TECHS,
  type History,
  type HEvent,
  type NameSeed,
  type PersonId,
} from '../src/history/index.ts';
import { makeToyPlanet } from './fixtures/toy-planet.ts';

/** Everything in a history as text, typed arrays included. */
function print(h: History): string {
  return JSON.stringify(h, (_, v: unknown) => (ArrayBuffer.isView(v) ? Array.from(v as unknown as ArrayLike<number>) : v));
}

/** Run a check over many things and report the first few that fail, not ten thousand assertions. */
function faults<T>(things: Iterable<T>, what: (x: T) => string | false | undefined): string[] {
  const out: string[] = [];
  for (const x of things) {
    const bad = what(x);
    if (bad) out.push(bad);
    if (out.length >= 5) break;
  }
  return out;
}

const sorted = (xs: readonly { from: number }[]): boolean => xs.every((x, i) => i === 0 || xs[i - 1]!.from < x.from);

const worlds: { name: string; planet: Planet }[] = [
  { name: 'toy a', planet: makeToyPlanet('a', 20) },
  { name: 'toy b', planet: makeToyPlanet('b', 22) },
  { name: 'small real', planet: makePlanet('small', { freq: 24 }) },
];
const made = worlds.map((w) => ({ ...w, h: makeHistory(w.planet) }));

describe('a history', () => {
  it('is the same every time', () => {
    const planet = makeToyPlanet('twice', 14);
    const a = print(makeHistory(planet));
    const b = print(makeHistory(planet));
    expect(a.length).toBeGreaterThan(100_000);
    expect(a === b).toBe(true);
    expect(print(makeHistory(makeToyPlanet('other', 14))) === a).toBe(false);
  }, 60_000);

  it('reports its progress and keeps to the years it was given', () => {
    const seen: number[] = [];
    const h = makeHistory(makeToyPlanet('years', 12), { endYear: 3000, founders: 7 }, (r) => seen.push(r.frac));
    expect(h.options.endYear).toBe(3000);
    expect(h.options.presentYear).toBeGreaterThan(3000);
    expect(h.climate.length).toBe(3001);
    expect(h.communities.filter((c) => c.parent < 0).length).toBeLessThanOrEqual(7);
    expect(seen.length).toBeGreaterThan(20);
    expect(seen.every((f, i) => i === 0 || f >= seen[i - 1]!)).toBe(true);
    expect(seen[seen.length - 1]).toBe(1);
  }, 60_000);
});

for (const { name, planet, h } of made) {
  const c = new Chronicle(planet, h);
  const { endYear, presentYear } = h.options;
  const has = {
    comm: (x: number) => Number.isInteger(x) && x >= 0 && x < h.communities.length,
    town: (x: number) => Number.isInteger(x) && x >= 0 && x < h.settlements.length,
    state: (x: number) => Number.isInteger(x) && x >= 0 && x < h.polities.length,
    person: (x: number) => Number.isInteger(x) && x >= 0 && x < h.persons.length,
    god: (x: number) => Number.isInteger(x) && x >= 0 && x < h.deities.length,
    cell: (x: number) => Number.isInteger(x) && x >= 0 && x < planet.grid.count,
    event: (x: number) => Number.isInteger(x) && x >= 0 && x < h.events.length,
    mark: (x: number) => Number.isInteger(x) && x >= 0 && x < planet.landmarks.length,
  };
  const none = (f: (x: number) => boolean) => (x: number) => x === -1 || f(x);
  const commThen = (id: number, year: number): boolean => {
    const x = h.communities[id]!;
    return x.born <= year && (x.died < 0 || x.died >= year);
  };
  const townThen = (id: number, year: number): boolean => {
    const x = h.settlements[id]!;
    return x.founded <= year && (x.abandoned < 0 || x.abandoned >= year);
  };
  const stateThen = (id: number, year: number): boolean => {
    const x = h.polities[id]!;
    return x.founded <= year && x.ended >= year;
  };
  const aliveThen = (id: PersonId, year: number): boolean => {
    const x = h.persons[id]!;
    return x.born <= year && x.died >= year;
  };

  describe(`the history of ${name}`, () => {
    it('numbers everything by its position', () => {
      const books: { id: number }[][] = [h.communities, h.settlements, h.polities, h.persons, h.deities, h.traditions, h.routes, h.events];
      for (const list of books) expect(faults(list.entries(), ([i, x]) => x.id !== i && `${i} is ${x.id}`)).toEqual([]);
    });

    it('has events in order of time, each after its causes', () => {
      expect(
        faults(h.events, (e) => {
          const before = h.events[e.id - 1];
          if (e.year < 0 || e.year > endYear) return `${e.id} in ${e.year}`;
          if (before && before.year > e.year) return `${e.id} is earlier than ${before.id}`;
          if (!(e.weight >= 0 && e.weight <= 1)) return `${e.id} weighs ${e.weight}`;
          if (e.day !== -1 && !(e.day >= 0 && e.day < planet.sky.yearDays)) return `${e.id} on day ${e.day}`;
          const bad = e.causes.find((x) => !has.event(x) || x >= e.id || h.events[x]!.year > e.year);
          return bad !== undefined && `${e.id} caused by ${bad}`;
        }),
      ).toEqual([]);
    });

    it('refers in its events only to what is there', () => {
      const { comm, town, state, person, god, cell, mark } = has;
      const ok = (e: HEvent): boolean => {
        switch (e.t) {
          case 'migration':
            return comm(e.comm) && cell(e.from) && cell(e.to) && e.people > 0;
          case 'split':
            return comm(e.comm) && comm(e.from);
          case 'shift':
            return comm(e.comm) && comm(e.to);
          case 'absorbed':
            return comm(e.comm) && comm(e.by);
          case 'founding':
            return town(e.settlement) && comm(e.by) && none(person)(e.person) && none(town)(e.mother);
          case 'abandonment':
          case 'silence':
            return town(e.settlement);
          case 'state':
            return state(e.polity) && town(e.settlement) && none(person)(e.person) && none(state)(e.from);
          case 'state-end':
            return state(e.polity) && none(state)(e.by);
          case 'accession':
            return state(e.polity) && person(e.person) && none(person)(e.after);
          case 'death':
            return person(e.person) && none(town)(e.at);
          case 'marriage':
            return person(e.a) && person(e.b) && e.between.every(state);
          case 'war':
            return state(e.attacker) && state(e.defender) && e.attacker !== e.defender && e.endYear >= e.year;
          case 'battle':
            return cell(e.cell) && town(e.near) && state(e.winner) && state(e.loser) && e.dead >= 0 && e.commanders.every(none(person));
          case 'siege':
            return town(e.settlement) && state(e.by) && e.months >= 1;
          case 'sack':
            return town(e.settlement) && none(state)(e.by) && e.dead >= 0;
          case 'raid':
            return town(e.settlement) && comm(e.by);
          case 'conquest':
            return town(e.settlement) && state(e.by) && none(state)(e.from) && e.by !== e.from;
          case 'treaty':
            return (
              state(e.a) &&
              state(e.b) &&
              e.terms.every((x) => (x.t === 'border' ? mark(x.landmark) : x.t === 'tribute' ? state(x.payer) && x.amount > 0 : x.t === 'marriage' ? person(x.person) && person(x.to) : x.t === 'hostage' ? person(x.person) : true))
            );
          case 'tribute':
            return state(e.from) && state(e.to) && e.goods.length > 0 && e.goods.every((g) => g.amount > 0);
          case 'rebellion':
            return state(e.polity) && town(e.settlement) && none(person)(e.leader);
          case 'deportation':
            return comm(e.comm) && town(e.from) && town(e.to) && state(e.by) && e.people > 0;
          case 'building':
            return town(e.settlement) && none(person)(e.by) && h.settlements[e.settlement]!.works.some((w) => w.id === e.work && w.kind === e.what);
          case 'invention':
            return comm(e.comm) && none(town)(e.settlement) && TECHS.includes(e.tech);
          case 'adoption':
            return comm(e.comm) && comm(e.from) && TECHS.includes(e.tech);
          case 'writing':
            return h.traditions[e.tradition] !== undefined && town(e.settlement);
          case 'cult':
            return god(e.deity) && town(e.settlement) && comm(e.from) && none(god)(e.identifiedWith);
          case 'erasure':
            return person(e.of) && person(e.by) && e.of !== e.by && state(e.polity);
          case 'reform':
            return state(e.polity) && person(e.person);
          case 'famine':
            return e.cells.length > 0 && e.cells.every(cell);
          case 'plague':
            return e.settlements.length > 0 && e.settlements.every(town) && town(e.origin) && new Set(e.settlements).size === e.settlements.length;
          case 'flood':
          case 'quake':
          case 'eruption':
          case 'eclipse':
            return e.settlements.every(town);
          case 'comet':
            return planet.sky.comets[e.comet] !== undefined;
          case 'newstar':
            return e.index >= 0;
        }
      };
      expect(faults(h.events, (e) => !ok(e) && JSON.stringify(e).slice(0, 200))).toEqual([]);
    });

    it('lets nothing happen to towns that are not there', () => {
      expect(
        faults(h.events, (e) => {
          const towns = 'settlement' in e && e.settlement >= 0 ? [e.settlement] : 'settlements' in e ? e.settlements : [];
          // A plague is dated by its first town and takes a year from one to the next.
          const bad = towns.find((t, k) => !townThen(t, e.year) && !(e.t === 'plague' && townThen(t, e.year + k)));
          return bad !== undefined && `${e.t} in ${e.year} at town ${bad}, ${h.settlements[bad]!.founded} to ${h.settlements[bad]!.abandoned}`;
        }),
      ).toEqual([]);
    });

    it('lets people act only while they live', () => {
      expect(
        faults(h.events, (e) => {
          const who: PersonId[] = [];
          if (e.t === 'accession' || e.t === 'reform' || e.t === 'death') who.push(e.person);
          if (e.t === 'marriage') who.push(e.a, e.b);
          if (e.t === 'battle') who.push(...e.commanders);
          if (e.t === 'rebellion') who.push(e.leader);
          if (e.t === 'founding' || e.t === 'state') who.push(e.person);
          if (e.t === 'building' || e.t === 'erasure') who.push(e.by);
          if (e.t === 'treaty') for (const x of e.terms) if (x.t === 'hostage' || x.t === 'marriage') who.push(x.person);
          const bad = who.find((p) => p >= 0 && !aliveThen(p, e.year));
          return bad !== undefined && `${e.t} in ${e.year} by ${bad}, ${h.persons[bad]!.born} to ${h.persons[bad]!.died}`;
        }),
      ).toEqual([]);
    });

    it('gives every state a ruler for as long as it lasts', () => {
      expect(
        faults(h.polities, (p) => {
          if (p.founded < 0 || p.ended < p.founded || p.ended > endYear || !p.end) return `${p.id} from ${p.founded} to ${p.ended}`;
          const { reigns } = p;
          if (reigns.length === 0) return `${p.id} has no rulers`;
          if (reigns[0]!.from !== p.founded || reigns[reigns.length - 1]!.to !== p.ended) return `${p.id} ${p.founded}-${p.ended} is ruled ${reigns[0]!.from}-${reigns[reigns.length - 1]!.to}`;
          for (const [i, r] of reigns.entries()) {
            if (r.to < r.from || (i > 0 && r.from !== reigns[i - 1]!.to)) return `${p.id} reign ${i}`;
            const who = h.persons[r.person]!;
            if (!aliveThen(r.person, r.from) || !aliveThen(r.person, r.to)) return `${p.id} is ruled by the dead ${r.person}`;
            if (r.to - who.born > 99) return `${p.id} is ruled by ${r.person} aged ${r.to - who.born}`;
            if (!who.roles.some((x) => x.role === 'ruler' && x.polity === p.id && x.from <= r.from && x.to >= r.to)) return `${p.id} reign ${i} is not in the life of ${r.person}`;
            if (['died', 'killed', 'battle', 'plague', 'assassinated'].includes(r.end) && who.died !== r.to) return `${p.id} reign ${i} ends by ${r.end} but ${r.person} lives on`;
            if (r.erasedBy && (r.erasedBy.year < r.to || !aliveThen(r.erasedBy.person, r.erasedBy.year))) return `${p.id} reign ${i} erased too early`;
          }
          return false;
        }),
      ).toEqual([]);
    });

    it('keeps the books of each state in order', () => {
      expect(
        faults(h.polities, (p) => {
          for (const list of [p.kind, p.people, p.capital, p.overlord]) if (list.length === 0 || list[0]!.from !== p.founded || !sorted(list) || list[list.length - 1]!.from > p.ended) return `${p.id}: ${JSON.stringify(list).slice(0, 120)}`;
          if (!p.overlord.every((o) => o.polity === -1 || (o.polity !== p.id && stateThen(o.polity, o.from)))) return `${p.id} has a lord who is gone`;
          if (!p.people.every((x) => commThen(x.comm, x.from))) return `${p.id} is ruled by a people that is gone`;
          if (!p.writing.every((x) => x.to >= x.from && h.traditions[x.tradition]!.year <= x.from && x.from >= p.founded && x.to <= p.ended)) return `${p.id} writes ${JSON.stringify(p.writing)}`;
          if (p.heirOf !== -1 && !(has.state(p.heirOf) && h.polities[p.heirOf]!.founded <= p.founded && p.heirOf !== p.id)) return `${p.id} is heir of ${p.heirOf}`;
          for (const x of p.capital) if (x.from < p.ended && c.stateOf(x.settlement, x.from) !== p.id) return `${p.id} does not hold its capital ${x.settlement} in ${x.from}`;
          return false;
        }),
      ).toEqual([]);
    });

    it('has families that nature allows', () => {
      expect(
        faults(h.persons, (p) => {
          if (p.died < p.born || p.died - p.born > 99) return `${p.id} lives ${p.born} to ${p.died}`;
          const { father, mother } = p;
          if (father !== -1) {
            const f = h.persons[father]!;
            if (f.sex !== 'm' || p.born - f.born < 14 || p.born - f.born > 75 || f.died < p.born - 1) return `${p.id} born ${p.born} to father ${father}, ${f.born}-${f.died}`;
          }
          if (mother !== -1) {
            const m = h.persons[mother]!;
            if (m.sex !== 'f' || p.born - m.born < 14 || p.born - m.born > 50 || m.died < p.born) return `${p.id} born ${p.born} to mother ${mother}, ${m.born}-${m.died}`;
          }
          for (const s of p.spouses) {
            const q = h.persons[s]!;
            if (s === p.id || q.sex === p.sex || !q.spouses.includes(p.id) || q.died < p.born || q.born > p.died || s === father || s === mother) return `${p.id} married to ${s}`;
            if (father !== -1 && q.father === father) return `${p.id} married to a sibling`;
          }
          for (const r of p.roles) if (r.from < p.born || r.to < r.from || (r.to > p.died && r.to > r.from)) return `${p.id} is ${r.role} ${r.from}-${r.to}, lives ${p.born}-${p.died}`;
          const x = Object.values(p.traits);
          return !x.every((v) => v >= 0 && v <= 1) && `${p.id} has odd traits`;
        }),
      ).toEqual([]);
    });

    it('keeps the books of each town in order', () => {
      expect(
        faults(h.settlements, (t) => {
          const last = t.abandoned < 0 ? endYear : t.abandoned;
          if (!has.cell(t.cell) || planet.land[t.cell] !== 1) return `${t.id} stands in the sea`;
          for (const list of [t.people, t.rule]) if (list[0]?.from !== t.founded || !sorted(list) || list[list.length - 1]!.from > last) return `${t.id}: ${JSON.stringify(list).slice(0, 140)}`;
          if (!t.people.every((x) => commThen(x.comm, x.from))) return `${t.id} belongs to a people that is gone`;
          if (!t.rule.every((x) => x.polity === -1 || stateThen(x.polity, x.from))) return `${t.id} belongs to a state that is gone`;
          for (const [i, x] of t.rule.entries()) if (x.polity >= 0 && h.polities[x.polity]!.ended < (t.rule[i + 1]?.from ?? last) && h.polities[x.polity]!.ended < last) return `${t.id} is ruled by ${x.polity} after its end`;
          const samples = Math.floor((last - t.founded) / EPOCH_YEARS) + 1;
          if (Math.abs(t.population.length - samples) > 1) return `${t.id} has ${t.population.length} counts for ${last - t.founded} years`;
          if ((t.abandoned >= 0) !== (t.population[t.population.length - 1] === 0)) return `${t.id} ends with ${t.population[t.population.length - 1]}`;
          for (const w of t.works) {
            if (w.built < t.founded || w.built > last || !none(has.person)(w.by)) return `${t.id} work ${w.id} built ${w.built}`;
            if (w.history.some((e, i) => e.year < (w.history[i - 1]?.year ?? w.built) || e.year > last)) return `${t.id} work ${w.id} ${JSON.stringify(w.history)}`;
          }
          for (const q of t.quarters) if (q.from < t.founded || (q.to >= 0 && q.to < q.from) || !townThen(q.home, q.from) || q.home === t.id) return `${t.id} quarter ${JSON.stringify(q)}`;
          return false;
        }),
      ).toEqual([]);
      const ids = h.settlements.flatMap((t) => t.works.map((w) => w.id));
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('keeps the books of each people in order', () => {
      expect(
        faults(h.communities, (x) => {
          if (x.parent >= x.id || (x.parent >= 0 && !commThen(x.parent, x.born))) return `${x.id} comes from ${x.parent}`;
          if ((x.fate === 'alive') !== (x.died < 0)) return `${x.id} is ${x.fate}, died ${x.died}`;
          if (x.fate === 'absorbed' && !(has.comm(x.absorbedBy ?? -1) && commThen(x.absorbedBy!, x.died))) return `${x.id} absorbed by ${x.absorbedBy}`;
          if (x.speech[0]?.t !== 'own' || x.speech[0].from !== x.born || !sorted(x.speech)) return `${x.id} speaks ${JSON.stringify(x.speech)}`;
          for (const s of x.speech) if (s.t === 'shift' && !(has.comm(s.of ?? -1) && s.of !== x.id && commThen(s.of!, s.from) && s.substrate! >= 0 && s.substrate! <= 1)) return `${x.id} shifts to ${s.of} in ${s.from}`;
          if (x.lifeways.length === 0 || x.lifeways[0]!.from !== x.born || !sorted(x.lifeways)) return `${x.id} lives ${JSON.stringify(x.lifeways)}`;
          if (x.pantheon.length === 0 || !x.pantheon.every((g) => g.gods.length > 0 && g.gods.every(has.god) && new Set(g.gods).size === g.gods.length)) return `${x.id} has odd gods`;
          if (x.calendar.monthNames.length !== x.calendar.months) return `${x.id} has ${x.calendar.monthNames.length} names for ${x.calendar.months} months`;
          return false;
        }),
      ).toEqual([]);
    });

    it('draws maps of the living', () => {
      expect(h.snapshots.length).toBe(Math.floor(endYear / SNAPSHOT_YEARS) + 1);
      expect(
        faults(h.snapshots.entries(), ([k, s]) => {
          if (s.year !== k * SNAPSHOT_YEARS || s.comm.length !== h.landCells.length) return `map ${k}`;
          const seen = new Set<number>();
          for (let i = 0; i < s.comm.length; i++) {
            const m = s.comm[i]!;
            if (m >= 0) seen.add(m);
            if ((m >= 0) !== s.pop[i]! > 0) return `map ${s.year} cell ${i}: people ${m}, ${s.pop[i]} heads`;
            if (s.polity[i]! >= 0 && !stateThen(s.polity[i]!, s.year)) return `map ${s.year} shows the state ${s.polity[i]}`;
          }
          const bad = [...seen].find((m) => !commThen(m, s.year));
          if (bad !== undefined) return `map ${s.year} shows the people ${bad}`;
          // Maps are drawn at the start of a year, and a people that has lost its last land is struck off at the next count.
          const missing = h.communities.find((x) => x.born < s.year && (x.died < 0 || x.died > s.year + EPOCH_YEARS) && !seen.has(x.id));
          return missing !== undefined && `map ${s.year} does not show the people ${missing.id}`;
        }),
      ).toEqual([]);
    });

    it('records contact between living peoples only', () => {
      expect(h.contacts.length).toBe(Math.floor(endYear / EPOCH_YEARS) + 1);
      expect(
        faults(h.contacts.entries(), ([k, epoch]) => {
          if (epoch.year !== k * EPOCH_YEARS) return `epoch ${k} is ${epoch.year}`;
          const bad = epoch.contacts.find((x) => x.a === x.b || !commThen(x.a, epoch.year) || !commThen(x.b, epoch.year) || !(x.intensity > 0 && x.intensity <= 1) || !(x.prestige >= -1 && x.prestige <= 1));
          return bad !== undefined && `${epoch.year}: ${JSON.stringify(bad)}`;
        }),
      ).toEqual([]);
    });

    it('teaches each people an art once, after what it needs', () => {
      const known = new Set<string>();
      expect(
        faults(h.techs, (g) => {
          const key = `${g.comm} ${g.tech}`;
          if (known.has(key)) return `${key} twice`;
          known.add(key);
          if (!commThen(g.comm, g.year) || (g.from !== -1 && (!commThen(g.from, g.year) || g.from === g.comm))) return `${key} in ${g.year} from ${g.from}`;
          return false;
        }),
      ).toEqual([]);
    });

    it('has roads between towns that stand', () => {
      expect(
        faults(h.routes, (r) => {
          if (r.a === r.b || r.to < r.from || !townThen(r.a, r.from) || !townThen(r.b, r.from) || !townThen(r.a, r.to) || !townThen(r.b, r.to)) return `route ${r.id} ${r.from}-${r.to}`;
          if (r.path[0] !== h.settlements[r.a]!.cell || r.path[r.path.length - 1] !== h.settlements[r.b]!.cell) return `route ${r.id} leads nowhere`;
          return (r.goods.length === 0 || !(r.volume > 0 && r.volume <= 1)) && `route ${r.id} carries nothing`;
        }),
      ).toEqual([]);
    });

    it('knows where each writing comes from', () => {
      expect(
        faults(h.traditions, (t) => {
          if (t.parent >= t.id || (t.how === 'invented') !== (t.parent < 0)) return `${t.id} is ${t.how} from ${t.parent}`;
          if (t.year < 2500 || t.ended < t.year || t.ended > endYear || !townThen(t.at, t.year) || !commThen(t.comm, t.year)) return `${t.id} ${t.year}-${t.ended} at ${t.at}`;
          if (t.inventor !== undefined && !aliveThen(t.inventor, t.year)) return `${t.id} is invented by the dead`;
          return h.traditions[t.parent] !== undefined && h.traditions[t.parent]!.year >= t.year && `${t.id} is older than its parent`;
        }),
      ).toEqual([]);
    });

    it('has a reason for every name', () => {
      const bad: string[] = [];
      const check = (what: string, n: NameSeed): void => {
        const m = n.motive;
        const ref = 'name' in m ? m.name : 'of' in m ? m.of : undefined;
        const there = !ref || (ref.t === 'person' ? has.person(ref.id) : ref.t === 'settlement' ? has.town(ref.id) : ref.t === 'polity' ? has.state(ref.id) : ref.t === 'people' ? has.comm(ref.id) : ref.t === 'deity' ? has.god(ref.id) : ref.t === 'landmark' ? has.mark(ref.id) : true);
        const said = (m.t !== 'describe' && m.t !== 'epithet') || m.concepts.length > 0;
        if (!has.comm(n.by) || !there || !said || (m.t === 'theophoric' && !has.god(m.deity))) bad.push(`${what}: ${JSON.stringify(n)}`);
      };
      for (const x of h.communities) {
        check(`people ${x.id}`, x.name);
        x.calendar.monthNames.forEach((m) => check(`month of ${x.id}`, m));
      }
      for (const x of h.settlements) check(`town ${x.id}`, x.name);
      for (const x of h.polities) check(`state ${x.id}`, x.name);
      for (const x of h.deities) check(`god ${x.id}`, x.name);
      for (const x of h.persons) {
        check(`person ${x.id}`, x.name);
        if (x.throneName) check(`king ${x.id}`, x.throneName);
      }
      expect(bad.slice(0, 5)).toEqual([]);
    });

    it('ends with one people that still has its own language', () => {
      const alive = h.communities.filter((x) => x.died < 0).map((x) => x.id);
      expect(alive).toContain(h.last);
      expect([...h.silence.map((x) => x.comm), h.last].sort((a, b) => a - b)).toEqual(alive);
      expect(faults(h.silence.entries(), ([i, x]) => (x.lost <= endYear || x.lost >= presentYear || (i > 0 && h.silence[i - 1]!.lost > x.lost)) && JSON.stringify(x))).toEqual([]);
      expect(h.doom.to).toBe(endYear);
      expect(h.doom.from).toBeLessThan(endYear - 90);
      expect(c.statesAt(endYear)).toEqual([]);
    });
  });

  describe(`the chronicle of ${name}`, () => {
    it('agrees with the books', () => {
      expect(
        faults(h.settlements, (t) => {
          for (const year of [t.founded, t.founded + 137, t.founded + 1001]) {
            if (!c.inhabited(t.id, year)) continue;
            const polity = c.stateOf(t.id, year);
            const ruler = c.rulerOf(t.id, year);
            if (polity < 0 ? ruler !== -1 : !aliveThen(ruler, year)) return `town ${t.id} in ${year}: state ${polity}, ruler ${ruler}`;
            if (polity >= 0 && !c.townsOf(polity, year).includes(t.id)) return `town ${t.id} in ${year} is missing from the state ${polity}`;
            if (!c.townsAt(year).includes(t.id) || c.populationOf(t.id, year) < 0) return `town ${t.id} in ${year} is missing`;
          }
          return false;
        }),
      ).toEqual([]);
      const long = h.polities.reduce((a, b) => (b.ended - b.founded > a.ended - a.founded ? b : a));
      const n = c.regnalYear(long.id, long.founded + 5)!;
      expect(n.n).toBeGreaterThan(0);
      expect(c.living(n.ruler, long.founded + 5)).toBe(true);
      expect(c.dynasties(long.id).reduce((k, d) => k + d.reigns.length, 0)).toBe(long.reigns.length);
    });

    it('lets news travel no faster than people do', () => {
      const town = h.settlements.find((t) => (t.abandoned < 0 ? endYear : t.abandoned) - t.founded > 2500)!;
      const year = Math.min(town.founded + 2400, endYear - 10);
      const heard = c.eventsKnownAt(town.id, year, 200);
      expect(heard.length).toBeGreaterThan(0);
      expect(faults(heard, (x) => (x.heard < x.event.year || x.heard > year || x.event.year < year - 200 || !(x.vivid > 0 && x.vivid <= 1)) && `${x.event.id} heard ${x.heard}`)).toEqual([]);
    });

    it('can say the date', () => {
      const p = h.polities.reduce((a, b) => (b.reigns.length > a.reigns.length ? b : a));
      const comm = c.rulingPeopleOf(p.id, p.founded + 10);
      const seen = new Set<string>();
      for (let day = 0; day < Math.floor(planet.sky.yearDays); day += 7) {
        const d = c.dateOf(comm, p.id, p.founded + 10, day);
        expect(d.month).toBeGreaterThanOrEqual(1);
        expect(d.month).toBeLessThanOrEqual(h.communities[comm]!.calendar.months);
        expect(d.day).toBeGreaterThanOrEqual(1);
        seen.add(`${d.month}/${d.day}`);
      }
      expect(seen.size).toBeGreaterThan(40);
    });
  });
}

describe('small worlds', () => {
  it('are as full of life as they should be', () => {
    for (const { name, planet, h } of made) {
      const c = new Chronicle(planet, h);
      // Towns, and what happens in them, do not thin out as fast as cells do.
      const share = Math.max(...[3500, 4500, 5500].map((y) => c.townsAt(y).length)) / 230;
      const at = [3500, 4500, 5300].map((y) => ({ peoples: c.peoplesAt(y).length, towns: c.townsAt(y).length, states: c.statesAt(y).length }));
      const peak = (k: 'peoples' | 'towns' | 'states'): number => Math.max(...at.map((x) => x[k]));
      expect(h.communities.length, name).toBeGreaterThan(h.options.founders);
      expect(h.communities.length, name).toBeLessThan(330);
      expect(peak('towns'), name).toBeGreaterThan(8);
      expect(peak('towns'), name).toBeLessThanOrEqual(230);
      expect(peak('states'), name).toBeGreaterThan(1);
      expect(h.persons.length, name).toBeLessThan(4000 + 14_000 * share);
      expect(h.events.length, name).toBeLessThan(10_000 + 40_000 * share);
      expect(h.techs.some((g) => g.tech === 'farming'), name).toBe(true);
      // Most towns are empty when the record stops.
      expect(c.townsAt(h.options.endYear).length, name).toBeLessThan(0.75 * peak('towns') + 5);
    }
  });
});

describe('a world of full size', () => {
  // Takes a quarter of a minute: run with TELL_SLOW=1.
  it.skipIf(!process.env['TELL_SLOW'])(
    'stays within its budget and its proportions',
    () => {
      const planet = makePlanet('budget');
      const start = process.cpuUsage().user;
      const h = makeHistory(planet);
      const seconds = (process.cpuUsage().user - start) / 1e6;
      const c = new Chronicle(planet, h);
      expect(seconds).toBeLessThan(25);
      expect(h.communities.length).toBeGreaterThan(130);
      expect(h.communities.length).toBeLessThan(330);
      expect(h.settlements.length).toBeLessThan(800);
      expect(h.persons.length).toBeLessThan(12_000);
      expect(h.traditions.length).toBeGreaterThanOrEqual(3);
      expect(h.traditions.length).toBeLessThanOrEqual(12);
      for (let y = 0; y <= h.options.endYear; y += 250) {
        expect(c.townsAt(y).length).toBeLessThanOrEqual(250);
        expect(c.statesAt(y).length).toBeLessThanOrEqual(120);
      }
      expect(c.peoplesAt(4500).length).toBeGreaterThan(50);
      expect(c.peoplesAt(4500).length).toBeLessThan(180);
    },
    120_000,
  );
});
