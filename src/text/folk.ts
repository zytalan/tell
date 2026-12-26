/**
 * The people history takes no notice of. Each town that writes has households whose papers were kept: a family over two or
 * three generations with a trade, a god, neighbours who witness for them, one they cannot stand, and habits of speech by
 * which their letters can be told apart. All of it depends on the town alone.
 */
import { clamp, clamp01, ramp, type Rng } from '../kernel/index.ts';
import type { CommId, EventId, NameRef, NameSeed, PolityId, SettlementId } from '../history/types.ts';
import type { God } from './gods.ts';
import type { Lore } from './lore.ts';
import { nameFolk } from './names.ts';
import type { ConceptId, NP, Named, Sex } from './say.ts';
import { c, named, of } from './say.ts';

/** How somebody talks. All 0..1. */
export interface Tone {
  blunt: number;
  pious: number;
  anxious: number;
  dry: number;
  /** Which turn of phrase they cannot leave alone. */
  pet: number;
}

export interface Small extends Named {
  ref: Extract<NameRef, { t: 'small' }>;
  born: number;
  died: number;
  comm: CommId;
  town: SettlementId;
  trade: ConceptId;
  father?: Small;
  tone: Tone;
}

export interface House {
  key: string;
  town: SettlementId;
  comm: CommId;
  trade: ConceptId;
  /** Years between the first and the last paper that was kept. */
  from: number;
  to: number;
  /** 0..1 */
  wealth: number;
  father: Small;
  mother: Small;
  head: Small;
  wife: Small;
  brother: Small;
  sister: Small;
  sons: Small[];
  daughters: Small[];
  /** Wife of the eldest son. */
  bride: Small;
  slave: Small;
  /** Neighbours and friends, who appear as witnesses, buyers and debtors. */
  circle: Small[];
  rival: Small;
  god: God;
  /** Traders who live abroad: the town they come from. */
  home?: SettlementId;
  /** The sack in which the archive was buried. */
  end?: EventId;
  /** Skill of whoever writes in this house, 0..1. */
  training: number;
  hand: string;
}

/** Trades of those who had papers, with their weights in a town that has everything. */
const TRADES: [ConceptId, number][] = [
  ['merchant', 3], ['farmer', 2.6], ['scribe', 1.8], ['priest', 1.7], ['smith', 1.3], ['weaver', 1.2], ['brewer', 1.1], ['potter', 0.9], ['shepherd', 1], ['physician', 0.8], ['soldier', 1], ['carpenter', 0.6], ['baker', 0.6], ['sailor', 1.3], ['fisherman', 0.5], ['midwife', 0.35], ['overseer', 0.9],
];
/** Trades a neighbour may have as well. */
const NEIGHBOURS: ConceptId[] = ['farmer', 'smith', 'potter', 'weaver', 'baker', 'brewer', 'carpenter', 'shepherd', 'fisherman', 'builder', 'guard', 'elder', 'singer', 'messenger', 'physician', 'merchant', 'overseer', 'scribe', 'priest', 'interpreter'];

export const son = (w: { sex: Sex }): ConceptId => (w.sex === 'f' ? 'daughter' : 'son');

/** "Karu", "Karu the smith", "Karu, son of Tabal": as much as is needed to know him. */
export function called(w: Small, how: 'bare' | 'trade' | 'father' = 'bare', x: Partial<NP> = {}): NP {
  if (how === 'trade') return named(w, { appos: [c(w.trade)], ...x });
  if (how === 'father' && w.father) return named(w, { appos: [of(son(w), named(w.father))], ...x });
  return named(w, x);
}

export interface Birth {
  id: string;
  town: SettlementId;
  comm: CommId;
  sex: Sex;
  born: number;
  trade: ConceptId;
  father?: Small;
  forebears?: NameSeed[];
  taken?: NameSeed[];
  /** At least this old. */
  lives?: number;
}

/** Posts for which people of the place are taken. */
const LOCAL = new Set<ConceptId>(['governor', 'farmer']);

export class Folk {
  private readonly lore: Lore;
  private readonly houseCache = new Map<SettlementId, House[]>();
  private readonly officeCache = new Map<string, { to: number; who: Small }[]>();

  constructor(lore: Lore) {
    this.lore = lore;
  }

  make(b: Birth): Small {
    const rng = this.lore.rng.fork('folk', b.id);
    const seed = nameFolk(
      {
        comm: b.comm,
        sex: b.sex,
        born: b.born,
        pious: this.lore.pious(b.comm),
        gods: this.lore.gods(b.comm, b.born).map((g) => g.deity.id),
        ...(b.forebears ? { forebears: b.forebears } : {}),
        ...(b.taken ? { taken: b.taken } : {}),
      },
      rng.fork('name'),
    );
    const tone = rng.fork('tone');
    const age = Math.max(b.lives ?? 0, Math.round(rng.chance(0.2) ? rng.range(18, 42) : rng.range(42, 81)));
    return {
      ref: { t: 'small', id: b.id, seed },
      sex: b.sex,
      born: b.born,
      died: b.born + age,
      comm: b.comm,
      town: b.town,
      trade: b.trade,
      ...(b.father ? { father: b.father } : {}),
      tone: { blunt: tone.float(), pious: tone.float(), anxious: tone.float(), dry: tone.float(), pet: tone.int(12) },
    };
  }

  /** Who held a post in a town or a state in a given year. Terms follow each other without gaps. */
  officer(seat: string, office: ConceptId, town: SettlementId, year: number): Small {
    // Counted in blocks from a fixed year, so that nobody's term depends on who asks.
    const block = Math.floor(year / 400) * 400;
    const id = `${seat}/${office}/${block}`;
    let list = this.officeCache.get(id);
    if (!list) {
      list = [];
      const { ch } = this.lore;
      const { founded, abandoned } = ch.town(town);
      const rng = this.lore.rng.fork('office', id);
      // Men of the palace are of the people that rules there, men of the town of the people that lives there, whoever asks for them.
      const local = LOCAL.has(office) || seat.endsWith('/street');
      const people = (y: number): CommId => {
        const then = clamp(y, founded, Math.max(founded, abandoned < 0 ? y : abandoned - 1));
        return local ? ch.peopleOf(town, then) : this.lore.chancery(town, then);
      };
      for (let y = block; y < block + 400; ) {
        const before = list[list.length - 1]?.who;
        // A son follows his father only if he is old enough for it.
        const heir = before && rng.chance(0.4) && before.born + 41 <= y ? before : undefined;
        const born = Math.max(y - rng.between(26, 44), heir ? heir.born + 19 : 0);
        const to = y + rng.between(9, 27);
        list.push({ to, who: this.make({ id: `${id}/${list.length}`, town, comm: heir ? heir.comm : people(y), sex: 'm', born, trade: office, lives: to - born, ...(heir ? { father: heir } : {}) }) });
        y = to;
      }
      this.officeCache.set(id, list);
    }
    return (list.find((x) => year < x.to) ?? list[list.length - 1]!).who;
  }

  /** Whoever gives his name to a year, where years are named after officials. */
  eponym(polity: PolityId, year: number): Small {
    const comm = this.lore.ch.rulingPeopleOf(polity, year);
    return this.make({ id: `e/${polity}/${year}`, town: this.lore.ch.capitalOf(polity, year), comm, sex: 'm', born: year - 45, trade: 'governor', lives: 55 });
  }

  /** The households of a town whose papers were kept, in order of time. */
  houses(town: SettlementId): House[] {
    let out = this.houseCache.get(town);
    if (out) return out;
    out = [];
    const { lore } = this;
    const { ch } = lore;
    const rng = lore.rng.fork('houses', town);
    const peak = Math.max(1, ...ch.town(town).population);
    const sacks = ch.eventsOfTown(town).filter((e) => e.t === 'sack' && e.burned);
    for (const span of lore.spans(town)) {
      const t = lore.tradition(span.tradition);
      // Letters reach private people only after the clerks have had them for a while.
      const lag = { accounts: 110, letters: 25, display: 170, ritual: 220 }[t.purpose];
      const start = Math.max(span.from + 3, t.year + lag);
      for (let y = start; y < span.to; y += 20) {
        const step = Math.min(20, span.to - y);
        const pop = ch.populationOf(town, y);
        if (pop <= 0) continue;
        const good = 0.6 + 0.8 * (pop / peak);
        // Few start to keep papers in a place that is about to be given up.
        const late = ch.town(town).abandoned >= 0 && ch.town(town).abandoned - y < 45 ? 0.4 : 1;
        const n = rng.fork('n', y).poisson((step / 100) * Math.min(5, 0.24 + pop / 2500) * good * late);
        for (let k = 0; k < n; k++) out.push(this.house(town, `${town}/h${y}.${k}`, y + rng.fork('at', y, k).int(step), span.to, rng.fork('house', y, k)));
      }
      // What a fire buried under a roof was found again: every burned town has houses that end on that day.
      for (const e of sacks) {
        if (e.year <= start || e.year > span.to) continue;
        const n = 1 + rng.fork('sack', e.id).int(ch.populationOf(town, e.year - 1) > 4000 ? 3 : 2);
        for (let k = 0; k < n; k++) out.push(this.house(town, `${town}/s${e.id}.${k}`, Math.max(start, e.year - rng.fork('sack', e.id, k).between(6, 38)), e.year, rng.fork('house', 's', e.id, k), e.id));
      }
      // Traders from abroad write home, and are written to.
      for (const q of ch.town(town).quarters) {
        const a = Math.max(start, q.from);
        const b = Math.min(span.to, q.to);
        if (b - a < 8) continue;
        // `a` belongs to the name: a quarter that outlived one way of writing has other families in the next.
        const n = 1 + rng.fork('quarter', q.from, q.home, a).int(Math.min(3, 1 + Math.floor((b - a) / 50)));
        for (let k = 0; k < n; k++) {
          const h = this.house(town, `${town}/q${a}.${q.home}.${k}`, a + rng.fork('quarter', q.from, q.home, a, k).int(Math.max(1, b - a - 8)), b, rng.fork('house', 'q', q.from, q.home, a, k), undefined, q.comm);
          h.home = q.home;
          out.push(h);
        }
      }
    }
    out.sort((a, b) => a.from - b.from || (a.key < b.key ? -1 : 1));
    this.acquaint(town, out);
    this.houseCache.set(town, out);
    return out;
  }

  /** Neighbours: people of other houses of the time, filled up with some whose papers are lost. */
  private acquaint(town: SettlementId, houses: House[]): void {
    for (const h of houses) {
      const rng = this.lore.rng.fork('circle', h.key);
      // Two of one name do not do business with each other, or nobody would know from the deed who owes whom.
      const taken = [h.head.ref.seed];
      const other = (w: Small): boolean => JSON.stringify(w.ref.seed.motive) !== JSON.stringify(h.head.ref.seed.motive);
      const others = houses
        .filter((x) => x !== h && !x.home && x.from <= h.to && h.from <= x.to)
        .map((x) => (x.head.born <= h.from - 18 ? master(x, h.from) : x.father))
        .filter((w) => other(w) && alive(w, h.from, 18));
      const circle = rng.sample(others, 3);
      const half = (h.to - h.from) >> 1;
      for (let k = circle.length; k < 9; k++) {
        const sex: Sex = rng.fork('sex', k).chance(0.18) ? 'f' : 'm';
        // Half of them are friends of the father, the others grow up with the sons, so that the house is never without neighbours.
        const born = h.head.born + rng.fork('b', k).between(-10, 4) + (k % 2 === 0 ? half : 0);
        const father = rng.fork('father', k).chance(0.5) ? this.make({ id: `${h.key}/nf${k}`, town, comm: h.comm, sex: 'm', born: born - rng.fork('fb', k).between(28, 40), trade: 'farmer' }) : undefined;
        circle.push(this.make({ id: `${h.key}/n${k}`, town, comm: h.comm, sex, born, trade: sex === 'f' ? rng.fork('t', k).pick(['weaver', 'brewer', 'baker', 'midwife', 'singer']) : rng.fork('t', k).pick(NEIGHBOURS), lives: reach(born, h.to, 50), taken, ...(father ? { father } : {}) }));
        taken.push(circle[k]!.ref.seed);
      }
      h.circle = circle;
      const foes = circle.filter((x) => x.sex === 'm' && alive(x, h.from, 18));
      h.rival = foes[rng.fork('rival').int(Math.max(1, foes.length))] ?? circle[0]!;
    }
  }

  private house(town: SettlementId, key: string, from: number, end: number, rng: Rng, sack?: EventId, foreign?: CommId): House {
    const { lore } = this;
    const { ch } = lore;
    const comm = foreign ?? (rng.chance(0.08) && ch.stateOf(town, from) >= 0 ? ch.rulingPeopleOf(ch.stateOf(town, from), from) : ch.peopleOf(town, from));
    const trade = foreign !== undefined ? 'merchant' : this.trade(town, from, rng.fork('trade'));
    const to = sack === undefined ? Math.min(end - 1, from + Math.round(rng.chance(0.3) ? rng.range(2, 14) : rng.range(12, 62))) : end;
    const person = (id: string, sex: Sex, born: number, x: Partial<Birth> = {}): Small => this.make({ id: `${key}/${id}`, town, comm, sex, born, trade, ...x });
    const headBorn = from - rng.between(22, 38);
    // The archive that burned was still in use, so somebody lived there to the end.
    const till = (born: number, least: number): number => (sack === undefined ? least : reach(born, to, least));
    const grandfather = person('grandfather', 'm', headBorn - rng.between(44, 62));
    const father = person('father', 'm', headBorn - rng.between(20, 34), { father: grandfather, lives: 40 });
    const mother = person('mother', 'f', headBorn - rng.between(16, 26), { trade: 'weaver', lives: 40 });
    const old = [grandfather.ref.seed];
    const head = person('head', trade === 'midwife' ? 'f' : 'm', headBorn, { father, forebears: old, lives: till(headBorn, Math.min(70, 42 + ((to - from) >> 1))) });
    const taken = [head.ref.seed];
    const later = headBorn + rng.between(2, 9);
    const brother = person('brother', 'm', later, { father, taken, lives: till(later, 40) });
    const sister = person('sister', 'f', headBorn + rng.between(-4, 11), { father, trade: 'weaver', lives: 40 });
    const wife = person('wife', head.sex === 'm' ? 'f' : 'm', headBorn + rng.between(1, 11), { trade: head.sex === 'm' ? 'weaver' : 'farmer', lives: 38 });
    const sons: Small[] = [];
    const daughters: Small[] = [];
    let born = Math.max(headBorn, wife.born) + rng.between(17, 23);
    const seeds: NameSeed[] = [];
    for (let k = 0, n = rng.between(2, 6); k < n; k++) {
      const sex: Sex = rng.chance(0.5) ? 'm' : 'f';
      const child = person(`child${k}`, sex, born, { father: head.sex === 'm' ? head : wife, forebears: sex === 'm' ? [father.ref.seed] : [mother.ref.seed], taken: seeds.slice(), trade: sex === 'm' ? trade : 'weaver' });
      seeds.push(child.ref.seed);
      (sex === 'm' ? sons : daughters).push(child);
      born += rng.between(2, 5);
    }
    if (sons.length === 0) sons.push(person('child9', 'm', born, { father: head.sex === 'm' ? head : wife, forebears: [father.ref.seed], taken: seeds.slice() }));
    const bride = person('bride', 'f', sons[0]!.born + rng.between(0, 6), { trade: 'weaver', lives: 45, father: person('bridefather', 'm', sons[0]!.born - 28, { lives: reach(sons[0]!.born - 28, to, 50) }) });
    const strangers = lore.ch.contactsOf(comm, from).filter((x) => x.kind === 'rule' || x.kind === 'neighbour');
    const other = strangers.length > 0 ? strangers[rng.int(strangers.length)]! : undefined;
    const slave = person('slave', rng.chance(0.5) ? 'f' : 'm', from - rng.between(12, 24), { comm: other ? (other.a === comm ? other.b : other.a) : comm, trade: 'slave', lives: 45 });
    const gods = [lore.patron(town), ...lore.gods(comm, from)];
    return {
      // Whoever keeps the papers dies one day, and if nobody grown is left they are not added to.
      key, town, comm, trade, from, to: Math.max(from, sack !== undefined ? to : Math.min(to, Math.max(head.died, ...sons.filter((x) => x.died >= x.born + 16).map((x) => x.died)))), wealth: clamp01(rng.range(0.1, 0.8) + (trade === 'merchant' || trade === 'priest' || trade === 'overseer' ? 0.2 : 0)), father, mother, head, wife, brother, sister, sons, daughters, bride, slave,
      circle: [], rival: brother, god: foreign !== undefined ? gods[1]! : gods[Math.min(gods.length - 1, Math.floor(rng.exponential(1)))]!, ...(sack !== undefined ? { end: sack } : {}),
      training: clamp01(rng.range(0.25, 0.75) + (trade === 'scribe' ? 0.3 : trade === 'priest' ? 0.15 : 0)), hand: `${key}/hand`,
    };
  }

  private trade(town: SettlementId, year: number, rng: Rng): ConceptId {
    const { lore } = this;
    const cell = lore.cell(town);
    const busy = ramp(lore.ch.routesOf(town, year).length, 0, 4);
    const works = new Set(lore.ch.worksOf(town, year).map((w) => w.work.kind));
    const sea = lore.planet.coastal[cell] === 1;
    const age = year - lore.tradition(lore.ch.writingAt(town, year) >= 0 ? lore.ch.writingAt(town, year) : 0).year;
    const comm = lore.ch.peopleOf(town, year);
    const factor = (t: ConceptId): number => {
      switch (t) {
        case 'merchant':
          return busy === 0 ? 0 : 0.6 + busy;
        case 'scribe':
          return age < 80 ? 0.2 : 1;
        case 'priest':
          return works.has('temple') ? 1 : 0.2;
        case 'smith':
          return lore.knows(comm, 'copper', year) ? 1 : 0;
        case 'sailor':
          return sea && lore.knows(comm, 'sail', year) ? 1 : 0;
        case 'fisherman':
          return sea || lore.planet.riverAt[cell]! >= 0 ? 1 : 0;
        case 'overseer':
          return lore.seat(town, year) ? 1.6 : 0.3;
        default:
          return 1;
      }
    };
    return rng.pickWeighted(TRADES, ([t, w]) => w * factor(t))![0];
  }
}

/** Whoever speaks for the house in a year: the father while he can, then the son. */
export const master = (h: House, year: number): Small => (year <= h.head.died ? h.head : (h.sons.find((x) => x.born + 16 <= year && year <= x.died) ?? h.wife));

export const alive = (w: Small, year: number, age = 0): boolean => w.born + age <= year && year <= w.died;

/** So many years as it takes to be there until `year`, but no more than people get. */
export const reach = (born: number, year: number, least: number): number => Math.max(least, Math.min(80, year - born + 1));

/** Neighbours who can be dealt with in a year. */
export const friends = (h: House, year: number, not: readonly Small[] = []): Small[] => h.circle.filter((w) => alive(w, year, 18) && !not.includes(w));

/** The one they cannot stand. When he is dead there is another. */
export const rivalOf = (h: House, year: number): Small => (alive(h.rival, year, 18) ? h.rival : (friends(h, year).find((w) => w.sex === 'm') ?? friends(h, year)[0] ?? h.rival));
