/**
 * What a people has, where it lives and whom it meets, epoch by epoch: read off the history and the planet, and all that
 * the languages learn about the world.
 */
import { EPOCH_YEARS, POP_UNIT, SNAPSHOT_YEARS, TECHS, type CommId, type ContactKind, type History } from '../history/types.ts';
import { BIOMES, type Planet } from '../planet/types.ts';
import { COUNTRIES, INSTITUTIONS, type Country, type Institution } from './concepts/index.ts';
import { NEEDS } from './tables.ts';

/** One people seen from another. */
export interface Link {
  other: CommId;
  kind: ContactKind;
  intensity: number;
  /** -1..1, how much this people looks up to the other. */
  respect: number;
  /** 1 if the other rules this one, -1 if it is the other way round, 0 between equals. */
  yoke: -1 | 0 | 1;
  topics: readonly string[];
}

const TECH_BIT = Object.fromEntries(TECHS.map((t, i) => [t, i])) as Record<string, number>;
const INSTITUTION_BIT = Object.fromEntries(INSTITUTIONS.map((t) => [t, NEEDS.indexOf(t)])) as Record<Institution, number>;
/** Techniques that need towns with workshops, schools or mints: where these are gone they are forgotten. */
const TOWN_ARTS = ['writing', 'coinage', 'aqueduct', 'glass', 'chariot'] as const;

export class Circumstances {
  /** Number of epochs of the history, and the first year after it. */
  readonly epochs: number;
  readonly end: number;
  private readonly history: History;
  private readonly needs: Int32Array;
  private readonly country: Int32Array;
  private readonly heads: Float64Array;
  /** By community and technique: from whom it was learnt; -1 for an own invention, -2 for never. */
  private readonly teachers: Int32Array;
  private readonly unrest: number[][];

  constructor(planet: Planet, history: History) {
    this.history = history;
    this.epochs = history.contacts.length;
    this.end = history.options.endYear;
    const n = history.communities.length;
    this.needs = new Int32Array(n * this.epochs);
    this.country = new Int32Array(n * this.epochs);
    this.heads = new Float64Array(n * this.epochs);
    this.teachers = new Int32Array(n * TECHS.length).fill(-2);
    this.unrest = history.communities.map(() => []);
    this.readTechniques();
    this.readMaps(planet);
    this.readTowns();
    this.readUnrest();
  }

  private epochAt(year: number): number {
    return Math.max(0, Math.min(this.epochs - 1, Math.floor(year / EPOCH_YEARS)));
  }

  /** Mask over `NEEDS`. After the end of the towns only what villages keep up. */
  needsOf(comm: CommId, year: number): number {
    if (year < 0) return 0;
    const mask = this.needs[comm * this.epochs + this.epochAt(year)]!;
    return year < this.end ? mask : mask & VILLAGE;
  }

  /** Mask over `COUNTRIES`. */
  countryOf(comm: CommId, year: number): number {
    return this.country[comm * this.epochs + this.epochAt(Math.max(year, this.history.communities[comm]!.born))]!;
  }

  headsOf(comm: CommId, year: number): number {
    return this.heads[comm * this.epochs + this.epochAt(year)]!;
  }

  /** From whom a people learnt a technique (by its bit in the mask); -1 if from nobody. */
  teacherOf(comm: CommId, need: number): CommId | -1 {
    return need < TECHS.length ? Math.max(-1, this.teachers[comm * TECHS.length + need]!) : -1;
  }

  /** Years since the last migration, conquest or change of language; large if there was none. */
  calmOf(comm: CommId, year: number): number {
    let calm = 9999;
    for (const y of this.unrest[comm]!) if (y <= year) calm = Math.min(calm, year - y);
    return calm;
  }

  /**
   * Who meets whom in the 25 years from `year`, by community. After the history ends the villages still have the neighbours
   * they had, but nothing else.
   */
  linksAt(year: number): Map<CommId, Link[]> {
    const out = new Map<CommId, Link[]>();
    if (year < 0) return out;
    const over = year >= this.end;
    const add = (comm: CommId, link: Link): void => {
      const list = out.get(comm);
      if (list) list.push(link);
      else out.set(comm, [link]);
    };
    for (const c of this.history.contacts[this.epochAt(year)]!.contacts) {
      if (over && c.kind !== 'neighbour') continue;
      const topics = over ? [] : (c.topics ?? []);
      const intensity = over ? 0.6 * c.intensity : c.intensity;
      const rules = c.kind === 'rule' && !over;
      add(c.b, { other: c.a, kind: c.kind, intensity, respect: over ? 0 : c.prestige, yoke: rules ? 1 : 0, topics });
      add(c.a, { other: c.b, kind: c.kind, intensity, respect: over ? 0 : -c.prestige, yoke: rules ? -1 : 0, topics });
    }
    return out;
  }

  private readTechniques(): void {
    const { communities, techs } = this.history;
    const T = TECHS.length;
    const since = new Int32Array(communities.length * T).fill(1e6);
    // A daughter people knows what its mother knew when they parted; communities stand in the order of their birth.
    const gains = techs.slice().sort((a, b) => a.year - b.year);
    let g = 0;
    const learn = (until: number): void => {
      for (; g < gains.length && gains[g]!.year < until; g++) {
        const { comm, tech, year, from } = gains[g]!;
        const k = comm * T + TECH_BIT[tech]!;
        if (since[k]! <= year) continue;
        since[k] = year;
        this.teachers[k] = from;
      }
    };
    for (const c of communities.slice().sort((a, b) => a.born - b.born || a.id - b.id)) {
      learn(c.born);
      if (c.parent < 0) continue;
      for (let t = 0; t < T; t++) {
        const m = c.parent * T + t;
        if (since[m]! > c.born) continue;
        since[c.id * T + t] = c.born;
        this.teachers[c.id * T + t] = this.teachers[m]!;
      }
    }
    learn(Infinity);
    for (const c of communities)
      for (let e = 0; e < this.epochs; e++) {
        let mask = 0;
        for (let t = 0; t < T; t++) if (since[c.id * T + t]! <= e * EPOCH_YEARS) mask |= 1 << t;
        this.needs[c.id * this.epochs + e] = mask;
      }
  }

  /** Country, heads and rule of states, from the maps. */
  private readMaps(planet: Planet): void {
    const { landCells, snapshots, communities } = this.history;
    const kinds = Int32Array.from(landCells, (cell) => countryAt(planet, cell));
    const n = communities.length;
    const cells = new Int32Array(n);
    const ruled = new Int32Array(n);
    const of = new Int32Array(n * COUNTRIES.length);
    let last = -1;
    for (const snap of snapshots) {
      cells.fill(0);
      ruled.fill(0);
      of.fill(0);
      const heads = new Float64Array(n);
      for (let k = 0; k < landCells.length; k++) {
        const c = snap.comm[k]!;
        if (c < 0) continue;
        cells[c] = cells[c]! + 1;
        heads[c] = heads[c]! + snap.pop[k]! * POP_UNIT;
        if (snap.polity[k]! >= 0) ruled[c] = ruled[c]! + 1;
        const mask = kinds[k]!;
        for (let b = 0; b < COUNTRIES.length; b++) if ((mask & (1 << b)) !== 0) of[c * COUNTRIES.length + b] = of[c * COUNTRIES.length + b]! + 1;
      }
      const from = Math.floor(snap.year / EPOCH_YEARS);
      const to = Math.min(this.epochs, from + SNAPSHOT_YEARS / EPOCH_YEARS);
      for (let c = 0; c < n; c++) {
        if (cells[c] === 0) continue;
        let mask = 0;
        // People know a kind of country if some of them live there, not if one hamlet does.
        for (let b = 0; b < COUNTRIES.length; b++) if (of[c * COUNTRIES.length + b]! >= Math.max(1, 0.05 * cells[c]!)) mask |= 1 << b;
        for (let e = from; e < to; e++) {
          const k = c * this.epochs + e;
          this.country[k] = mask;
          this.heads[k] = heads[c]!;
          if (ruled[c]! >= 0.2 * cells[c]!) this.needs[k] = this.needs[k]! | (1 << INSTITUTION_BIT.state);
        }
      }
      last = Math.max(last, to);
    }
    // Between two maps, and before the first one that shows a young people, it lives where it is seen next or was seen last.
    for (let c = 0; c < n; c++) {
      const row = (e: number): number => c * this.epochs + e;
      for (let e = this.epochs - 2; e >= 0; e--) if (this.country[row(e)] === 0) this.country[row(e)] = this.country[row(e + 1)]!;
      for (let e = 1; e < this.epochs; e++) if (this.country[row(e)] === 0) this.country[row(e)] = this.country[row(e - 1)]!;
    }
  }

  /** Towns and what stands in them. */
  private readTowns(): void {
    const { settlements, communities, polities } = this.history;
    const bit = (i: Institution): number => 1 << INSTITUTION_BIT[i];
    for (const s of settlements) {
      const until = s.abandoned < 0 ? this.end : s.abandoned;
      for (let y = Math.ceil(s.founded / EPOCH_YEARS) * EPOCH_YEARS; y < until; y += EPOCH_YEARS) {
        const people = lastOf(s.people, y);
        if (!people) continue;
        const k = people.comm * this.epochs + this.epochAt(y);
        let mask = 0;
        const size = s.population[Math.floor((y - s.founded) / EPOCH_YEARS)] ?? 0;
        if (size >= 400) mask |= bit('town');
        const polity = lastOf(s.rule, y)?.polity ?? -1;
        if (polity >= 0) {
          mask |= bit('state');
          const kind = lastOf(polities[polity]!.kind, y)?.what;
          if (kind && kind !== 'chiefdom') mask |= bit('army') | bit('law');
        }
        for (const w of s.works) {
          if (w.built > y) continue;
          if (w.kind === 'temple') mask |= bit('temple');
          else if (w.kind === 'market' || w.kind === 'harbour') mask |= bit('market');
        }
        if (size >= 1500) mask |= bit('market');
        this.needs[k] = this.needs[k]! | mask;
      }
    }
    // Arts of the town are gone when there has been no town for some generations.
    const arts = TOWN_ARTS.reduce((m, t) => m | (1 << TECH_BIT[t]!), 0);
    for (const c of communities) {
      let without = 0;
      for (let e = 0; e < this.epochs; e++) {
        const k = c.id * this.epochs + e;
        without = (this.needs[k]! & bit('town')) !== 0 ? 0 : without + 1;
        if (without > 8) this.needs[k] = this.needs[k]! & ~arts;
      }
    }
  }

  private readUnrest(): void {
    const { communities, events, settlements, polities } = this.history;
    for (const c of communities) {
      if (c.parent >= 0) this.unrest[c.id]!.push(c.born);
      for (const s of c.speech.slice(1)) this.unrest[c.id]!.push(s.from);
    }
    for (const e of events) {
      if (e.t === 'migration') this.unrest[e.comm]!.push(e.year);
      else if (e.t === 'conquest') {
        const under = lastOf(settlements[e.settlement]!.people, e.year)?.comm ?? -1;
        const over = lastOf(polities[e.by]!.people, e.year)?.comm ?? -1;
        if (under >= 0 && under !== over) this.unrest[under]!.push(e.year);
      }
    }
    for (const list of this.unrest) list.sort((a, b) => a - b);
  }
}

const VILLAGE = ~(INSTITUTIONS.reduce((m, i) => m | (1 << INSTITUTION_BIT[i]), 0) | TOWN_ARTS.reduce((m, t) => m | (1 << TECH_BIT[t]!), 0));

function lastOf<T extends { from: number }>(list: readonly T[], year: number): T | undefined {
  let out: T | undefined;
  for (const x of list) if (x.from <= year) out = x;
  return out;
}

/** What somebody who lives in a cell has before his eyes. */
function countryAt(p: Planet, cell: number): number {
  const biome = BIOMES[p.biome[cell]!]!;
  const cold = p.temp[cell]! - p.tempSwing[cell]!;
  const has: Record<Country, boolean> = {
    sea: p.coastal[cell] === 1,
    river: p.riverAt[cell]! >= 0,
    mountain: p.elevation[cell]! > 1100 || biome === 'alpine',
    desert: biome === 'desert' || biome === 'cold-desert',
    steppe: biome === 'steppe' || biome === 'savanna',
    forest: biome === 'taiga' || biome.includes('forest'),
    marsh: biome === 'wetland',
    snow: cold < -1,
    warm: p.temp[cell]! > 16,
    cold: p.temp[cell]! < 7,
  };
  return COUNTRIES.reduce((m, c, b) => (has[c] ? m | (1 << b) : m), 0);
}
