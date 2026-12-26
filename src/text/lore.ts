/**
 * What the authors of this stage need to know again and again, asked of the history once and kept: when a town could write
 * and with what, which gods its people have, on which day a thing happened that the chronicle only dates by the year.
 */
import { Rng, clamp, clamp01 } from '../kernel/index.ts';
import { BIOMES, type CellId, type Landmark, type LandmarkKind, type Planet } from '../planet/types.ts';
import { Chronicle } from '../history/query.ts';
import type { CommId, Community, Deity, DeityId, Good, HEvent, History, Person, PersonId, PersonRole, PolityId, SettlementId, Tech, WritingTradition } from '../history/types.ts';
import type { God } from './gods.ts';
import type { Named } from './say.ts';
import type { Support } from './types.ts';

/** A stretch of years in which a town wrote within one tradition. */
export interface Span {
  tradition: number;
  from: number;
  /** First year without. */
  to: number;
}

/** What a tradition writes its everyday business on. */
export type Medium = 'clay' | 'papyrus' | 'skin' | 'wood' | 'leaf';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

const SHE = new Set<string>(['mother', 'lady', 'bride', 'sister']);
const HE = new Set<string>(['father', 'lord', 'king', 'bull']);
/** Whether people say "she" or "he" of a god. Nobody says "he" of a god who is called Mother. */
export function sexOf(d: Deity): 'f' | 'm' {
  const said = d.name.motive.t === 'epithet' || d.name.motive.t === 'describe' ? d.name.motive.concepts : [];
  return said.some((x) => SHE.has(x)) ? 'f' : said.some((x) => HE.has(x)) ? 'm' : d.sex === 'f' ? 'f' : 'm';
}

export class Lore {
  readonly planet: Planet;
  readonly h: History;
  readonly ch: Chronicle;
  readonly rng: Rng;
  readonly yearDays: number;
  private readonly spanCache = new Map<SettlementId, Span[]>();
  private readonly dayCache = new Map<number, number>();
  private readonly mediumCache = new Map<number, { main: Medium; second: Medium; turn: number }>();
  private readonly piousCache = new Map<CommId, number>();
  private tech?: Map<CommId, Map<Tech, number>>;
  private hunger?: Extract<HEvent, { t: 'famine' }>[];
  private burned?: Extract<HEvent, { t: 'sack' }>[];
  private dead?: Map<SettlementId, { who: Person; role: PersonRole; polity: PolityId }[]>;

  constructor(planet: Planet, history: History) {
    this.planet = planet;
    this.h = history;
    this.ch = new Chronicle(planet, history);
    this.rng = Rng.of(planet.seed, 'text');
    this.yearDays = Math.floor(planet.sky.yearDays);
  }

  cell(town: SettlementId): CellId {
    return this.h.settlements[town]!.cell;
  }

  // -- The land -------------------------------------------------------------------------------------------------------

  /** The river a town drinks from, as a landmark. */
  river(town: SettlementId): Landmark | undefined {
    const r = this.planet.riverAt[this.cell(town)]!;
    return r < 0 ? undefined : this.planet.landmarks.find((x) => x.river === r);
  }

  /** Features with a name around a place, nearest first. */
  features(cell: CellId, km: number, kinds: readonly LandmarkKind[]): Landmark[] {
    return this.planet.landmarks
      .filter((x) => kinds.includes(x.kind))
      .map((x) => ({ x, d: this.ch.km(cell, x.centre) }))
      .filter((y) => y.d <= km)
      .sort((p, q) => p.d - q.d || p.x.id - q.x.id)
      .map((y) => y.x);
  }

  /** Towns that burned, and those that were plundered so that nobody forgot it. */
  ashes(): readonly Extract<HEvent, { t: 'sack' }>[] {
    return (this.burned ??= this.h.events.filter((e): e is Extract<HEvent, { t: 'sack' }> => e.t === 'sack' && (e.burned || e.dead > 500)));
  }

  /** All famines, once for everybody who has to look through them. */
  dearths(): readonly Extract<HEvent, { t: 'famine' }>[] {
    return (this.hunger ??= this.h.events.filter((e): e is Extract<HEvent, { t: 'famine' }> => e.t === 'famine'));
  }

  // -- Persons and peoples --------------------------------------------------------------------------------------------

  great(id: PersonId): Named {
    return { ref: { t: 'person', id }, sex: this.h.persons[id]!.sex };
  }

  comm(id: CommId): Community {
    return this.h.communities[id]!;
  }

  /** The great who ended their days in a town, with the last office they held. */
  buried(town: SettlementId): readonly { who: Person; role: PersonRole; polity: PolityId }[] {
    if (!this.dead) {
      this.dead = new Map();
      for (const who of this.h.persons) {
        // Whoever ruled is remembered for that.
        const post = who.roles.filter((r) => r.role === 'ruler').pop() ?? who.roles[who.roles.length - 1];
        if (!post || post.polity < 0 || who.died < 0 || who.died > this.h.options.endYear) continue;
        const at = post.at >= 0 ? post.at : this.ch.capitalOf(post.polity, Math.max(post.from, Math.min(who.died, post.to < 0 ? who.died : post.to)));
        const list = this.dead.get(at);
        if (list) list.push({ who, role: post.role, polity: post.polity });
        else this.dead.set(at, [{ who, role: post.role, polity: post.polity }]);
      }
    }
    return this.dead.get(town) ?? [];
  }

  root(comm: CommId): CommId {
    let x = comm;
    while (this.comm(x).parent >= 0) x = this.comm(x).parent;
    return x;
  }

  /** Whether a people has a technique, by its own doing or from the people it comes from. */
  knows(comm: CommId, tech: Tech, year: number): boolean {
    if (!this.tech) {
      this.tech = new Map();
      for (const g of this.h.techs) {
        let m = this.tech.get(g.comm);
        if (!m) this.tech.set(g.comm, (m = new Map()));
        if (!m.has(g.tech)) m.set(g.tech, g.year);
      }
    }
    let x = comm;
    let until = year;
    while (x >= 0) {
      const y = this.tech.get(x)?.get(tech);
      if (y !== undefined && y <= until) return true;
      until = Math.min(until, this.comm(x).born);
      x = this.comm(x).parent;
    }
    return false;
  }

  /** Share of names that praise a god: read off the names history gave to the great of a people and its kin. */
  pious(comm: CommId): number {
    const root = this.root(comm);
    let share = this.piousCache.get(root);
    if (share === undefined) {
      let n = 0;
      let gods = 0;
      for (const p of this.h.persons) {
        if (p.name.motive.t === 'namesake' || this.root(p.comm) !== root) continue;
        n++;
        if (p.name.motive.t === 'theophoric') gods++;
      }
      share = n < 12 ? 0.25 : clamp(gods / n, 0.05, 0.6);
      this.piousCache.set(root, share);
    }
    return share;
  }

  /** The people whose language the clerks of a town write: in a capital, and all over an empire, that of the rulers. */
  chancery(town: SettlementId, year: number): CommId {
    const { ch } = this;
    const p = ch.stateOf(town, year);
    if (p < 0) return ch.peopleOf(town, year);
    return ch.capitalOf(p, year) === town || ch.kindOf(p, year) === 'empire' ? ch.rulingPeopleOf(p, year) : ch.peopleOf(town, year);
  }

  // -- Gods -----------------------------------------------------------------------------------------------------------

  god(id: DeityId, rank = 1): God {
    const deity = this.h.deities[id]!;
    return { ref: { t: 'deity', id }, sex: sexOf(deity), deity, domain: deity.domains[0]!, rank };
  }

  /** Gods of a people in order of rank. A people without a pantheon of its own has its forebears'. */
  gods(comm: CommId, year: number): God[] {
    for (let x = comm; x >= 0; x = this.comm(x).parent) {
      const ids = this.ch.godsOf(x, year);
      if (ids.length > 0) return ids.map((id, i) => this.god(id, i));
    }
    return [this.god(0, 0)];
  }

  patron(town: SettlementId): God {
    return this.god(this.h.settlements[town]!.patron, 0);
  }

  /** Whether two gods are one to whoever prays to them: a people and its daughters have them from the same forebears, under the same name. */
  sameGod(a: Deity, b: Deity): boolean {
    const first = (d: Deity): Deity => {
      let x = d;
      for (let m = x.name.motive; (m.t === 'inherited' || m.t === 'namesake') && m.of.t === 'deity'; m = x.name.motive) x = this.h.deities[m.of.id]!;
      return x;
    };
    const [p, q] = [first(a), first(b)];
    return p.id === q.id || (p.name.motive.t !== 'opaque' && JSON.stringify(p.name.motive) === JSON.stringify(q.name.motive));
  }

  /** The gods to whom one turns in a town, its own first, and nobody twice. */
  pantheon(town: SettlementId, comm: CommId, year: number): God[] {
    const out = [this.patron(town)];
    for (const g of this.gods(comm, year)) if (!out.some((x) => this.sameGod(x.deity, g.deity))) out.push(g);
    return out;
  }

  // -- States ---------------------------------------------------------------------------------------------------------

  /** Whether the ruler of the state lives here. */
  seat(town: SettlementId, year: number): boolean {
    const p = this.ch.stateOf(town, year);
    return p >= 0 && this.ch.capitalOf(p, year) === town;
  }

  ruler(polity: PolityId, year: number): Named | undefined {
    const r = polity >= 0 ? this.ch.reignAt(polity, year) : undefined;
    return r && this.great(r.person);
  }

  // -- Time -----------------------------------------------------------------------------------------------------------

  /** Whether a place lies on the southern half, where summer is in the other half of the year. */
  south(cell: CellId): boolean {
    return this.planet.grid.lat[cell]! < 0;
  }

  season(cell: CellId, day: number): Season {
    const x = (day / this.yearDays + (this.south(cell) ? 0.5 : 0)) % 1;
    return x < 0.22 || x >= 0.97 ? 'winter' : x < 0.47 ? 'spring' : x < 0.72 ? 'summer' : 'autumn';
  }

  /** A day in the given part of the farmer's year, 0 = midwinter. */
  dayIn(cell: CellId, part: number): number {
    return Math.floor((((part + (this.south(cell) ? 0.5 : 0)) % 1) + 1) % 1 * this.yearDays);
  }

  /**
   * The day of the year on which something happened. Where the chronicle gives none, one is fixed here: armies march in the
   * dry months, rivers rise in spring, and what follows from a thing of the same year comes after it.
   */
  dayOf(e: HEvent): number {
    if (e.day >= 0) return e.day;
    const known = this.dayCache.get(e.id);
    if (known !== undefined) return known;
    const rng = this.rng.fork('day', e.id);
    const cell = this.ch.placesOf(e)[0];
    let part = rng.float();
    if (['war', 'siege', 'sack', 'conquest', 'raid', 'rebellion'].includes(e.t)) part = rng.range(0.3, 0.62);
    else if (e.t === 'flood') part = rng.range(0.16, 0.36);
    else if (e.t === 'famine') part = rng.range(0.4, 0.55);
    let day = cell === undefined ? Math.floor(part * this.yearDays) : this.dayIn(cell, part);
    for (const id of e.causes) {
      const c = this.h.events[id]!;
      if (c.year === e.year) day = Math.max(day, this.dayOf(c) + rng.between(3, 25));
    }
    day = Math.min(day, this.yearDays - 1);
    this.dayCache.set(e.id, day);
    return day;
  }

  // -- The sky --------------------------------------------------------------------------------------------------------

  /** Eclipses of a year as they were seen from a place: exact to the day, for whoever wants to reckon from them. */
  eclipses(town: SettlementId, year: number): { kind: 'solar' | 'lunar'; day: number; seen: number }[] {
    const cell = this.cell(town);
    return this.planet.sky
      .eclipses(year, year)
      .map((e) => ({ kind: e.kind, day: e.day, seen: e.seenFrom(cell) }))
      .filter((e) => e.seen > 0.05);
  }

  // -- Writing --------------------------------------------------------------------------------------------------------

  tradition(id: number): WritingTradition {
    return this.h.traditions[id]!;
  }

  /** The years in which somebody in this town could have written something down. */
  spans(town: SettlementId): Span[] {
    let out = this.spanCache.get(town);
    if (out) return out;
    out = [];
    const t = this.h.settlements[town]!;
    const end = t.abandoned < 0 ? this.h.options.endYear : t.abandoned;
    for (let i = 0; i < t.rule.length; i++) {
      const { from, polity } = t.rule[i]!;
      if (polity < 0) continue;
      const to = Math.min(end, t.rule[i + 1]?.from ?? end, this.h.polities[polity]!.ended < 0 ? end : this.h.polities[polity]!.ended);
      for (const w of this.h.polities[polity]!.writing) {
        const a = Math.max(from, w.from);
        const b = Math.min(to, Math.max(w.to, w.from + 1));
        if (b <= a) continue;
        const last = out[out.length - 1];
        // A change of masters is no break if the clerks stay.
        if (last && last.tradition === w.tradition && a - last.to <= 6) last.to = Math.max(last.to, b);
        else out.push({ tradition: w.tradition, from: a, to: b });
      }
    }
    out.sort((x, y) => x.from - y.from || x.tradition - y.tradition);
    this.spanCache.set(town, out);
    return out;
  }

  /** The tradition a tradition ultimately goes back to, and those between, youngest first. */
  lineage(tradition: number): WritingTradition[] {
    const out: WritingTradition[] = [];
    for (let x = tradition; x >= 0; x = this.tradition(x).parent) out.push(this.tradition(x));
    return out;
  }

  /**
   * The language of the old books. Learned traditions keep hymns, laws and word lists in the speech of those from whom they
   * had their letters, or in what their own grandfathers spoke when the letters were new.
   */
  classical(tradition: number, year: number): { comm: CommId; asOf: number } | undefined {
    const line = this.lineage(tradition);
    for (const t of [line[1], line[0]]) {
      if (!t) continue;
      const c = this.comm(t.comm);
      const asOf = Math.min(t.year + 220, c.died < 0 ? Infinity : c.died - 1, year - 180);
      if (asOf >= t.year && asOf >= c.born) return { comm: t.comm, asOf };
    }
    return undefined;
  }

  private media(tradition: number): { main: Medium; second: Medium; turn: number } {
    let m = this.mediumCache.get(tradition);
    if (m) return m;
    const t = this.tradition(tradition);
    const cell = this.cell(t.at);
    const rng = this.rng.fork('medium', tradition);
    const biome = BIOMES[this.planet.biome[cell]!]!;
    const temp = this.planet.temp[cell]!;
    const score: Record<Medium, number> = {
      clay: 0.35 + this.planet.clay[cell]! + (t.purpose === 'accounts' ? 0.6 : 0),
      papyrus: temp > 17 && (biome === 'wetland' || this.planet.riverAt[cell]! >= 0) ? 0.75 : 0.05,
      skin: biome === 'steppe' || biome === 'desert' || biome === 'cold-desert' ? 0.8 : 0.45,
      wood: temp < 12 ? 0.85 : 0.3,
      leaf: temp > 23 && ['rainforest', 'savanna', 'dry-forest'].includes(biome) ? 0.8 : 0.02,
    };
    if (t.parent >= 0) score[this.media(t.parent).main] += 0.6;
    const order = (Object.keys(score) as Medium[]).sort((a, b) => score[b] + rng.fork(b).range(0, 0.4) - score[a] - rng.fork(a).range(0, 0.4) || (a < b ? -1 : 1));
    m = { main: order[0]!, second: order[1]!, turn: t.year + rng.between(500, 1500) };
    this.mediumCache.set(tradition, m);
    return m;
  }

  /** What an ordinary letter or account of these clerks is written on. Another stuff comes up beside the first with time. */
  medium(tradition: number, year: number, rng: Rng): Medium {
    const m = this.media(tradition);
    return rng.chance(clamp01((year - m.turn) / 900) * 0.65 + 0.04) ? m.second : m.main;
  }

  /** The object for everyday writing: notes on the cheapest stuff, letters on the proper one. */
  sheet(tradition: number, year: number, rng: Rng, note = false): Support {
    const m = this.medium(tradition, year, rng);
    if (m === 'clay') return 'tablet';
    if (note && rng.chance(m === 'papyrus' || m === 'skin' ? 0.7 : 0.4)) return rng.chance(0.85) ? 'potsherd' : 'bone';
    return m;
  }

  /** Goods that pass through a town in a year, those that arrive and those that leave. */
  goods(town: SettlementId, year: number): { into: Good[]; out: Good[] } {
    const into: Good[] = [];
    const out: Good[] = [];
    for (const r of this.ch.routesOf(town, year))
      for (const g of r.goods) {
        const list = (g.toward === 'a' ? r.a : r.b) === town ? into : out;
        if (!list.includes(g.good)) list.push(g.good);
      }
    return { into, out };
  }
}
