/**
 * Set phrases. Scribes learn them with the signs, and nobody in one school at one time says them any other way: that is how
 * unknown writing gets read. Over the centuries one phrase after the other changes, so that a tablet can be dated by its
 * greeting. A people that takes over a way of writing takes the phrases along, and then goes its own way.
 */
import type { CalendarDate } from '../history/query.ts';
import type { CommId, PersonId, PolityId, SettlementId } from '../history/types.ts';
import type { Folk, Small } from './folk.ts';
import { called } from './folk.ts';
import { curses, type God } from './gods.ts';
import type { Rng } from '../kernel/index.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import type { Clause, NP, Named, Oblique, Utterance } from './say.ts';
import {
  I, and, at, before, both, by, c, cry, did, do_, does, dont, for_, from, gap, got, has, he, if_, is, isit, item, line, may, mayBe, my, named, nm, of, on, pl, r, s, some, someone, the, thepl, this1, this_, to, under, voc, we, will, with_, you, your,
} from './say.ts';
import { tale, yearWhen } from './tidings.ts';

/** "beloved of Hadad" */
const the_beloved = (g: NP): NP => ({ t: 'np', head: { t: 'adj', id: 'beloved' }, num: 'sg', def: true, of: g });

interface Turn {
  from: number;
  v: number;
}

/** Which of its variants each phrase has, by tradition, people and year. */
export class Usage {
  private readonly lore: Lore;
  private readonly cache = new Map<string, Turn[]>();

  constructor(lore: Lore) {
    this.lore = lore;
  }

  variant(slot: string, tradition: number, comm: CommId, year: number, n: number): number {
    return at_(this.turns(slot, tradition, comm, n), year);
  }

  private turns(slot: string, tradition: number, comm: CommId, n: number): Turn[] {
    const { lore } = this;
    const t = lore.tradition(tradition);
    const own = comm === t.comm;
    const key = `${slot}/${tradition}/${own ? '' : comm}/${n}`;
    let out = this.cache.get(key);
    if (out) return out;
    const rng = lore.rng.fork('usage', key);
    const start = own ? t.year : Math.max(t.year, lore.comm(comm).born);
    // From whom the phrase was learnt: the school the letters came from, or the clerks of the neighbours.
    const model = own ? (t.parent >= 0 ? this.turns(slot, t.parent, lore.tradition(t.parent).comm, n) : undefined) : this.turns(slot, tradition, t.comm, n);
    let v = model && rng.chance(own ? 0.7 : 0.85) ? at_(model, start) : rng.int(n);
    out = [{ from: start, v }];
    for (let y = start + rng.exponential(260); y < lore.h.options.endYear; y += rng.exponential(260)) {
      v = (v + 1 + rng.int(Math.max(1, n - 1))) % n;
      out.push({ from: Math.round(y), v });
    }
    this.cache.set(key, out);
    return out;
  }
}
function at_(turns: readonly Turn[], year: number): number {
  let v = turns[0]!.v;
  for (const t of turns) if (t.from <= year) v = t.v;
  return v;
}

/** Standing of the writer towards the reader. */
export type Rank = 'up' | 'equal' | 'down';

export class Formulary {
  private readonly lore: Lore;
  private readonly folk: Folk;
  private readonly usage: Usage;
  readonly tradition: number;
  readonly comm: CommId;
  readonly polity: PolityId | -1;
  readonly year: number;

  constructor(lore: Lore, folk: Folk, usage: Usage, tradition: number, comm: CommId, polity: PolityId | -1, year: number) {
    this.lore = lore;
    this.folk = folk;
    this.usage = usage;
    this.tradition = tradition;
    this.comm = comm;
    this.polity = polity;
    this.year = year;
  }

  /** The variant of a phrase that is usual here and now. */
  one<T>(slot: string, xs: readonly T[]): T {
    return xs[this.usage.variant(slot, this.tradition, this.comm, this.year, xs.length)]!;
  }

  // -- Kings ----------------------------------------------------------------------------------------------------------

  /** The king as his chancery introduces him: the same titles in the same order for a century or two; `n` is the room there is. */
  titled(who: PersonId, gods: readonly God[], n = 4, father?: NP): NP {
    const { lore, polity, year } = this;
    const x = lore.h.persons[who]!;
    const king = x.sex === 'f' ? 'queen' : 'king';
    const g = named(gods[0]!);
    const born = father ?? (x.father < 0 ? undefined : c(x.sex === 'f' ? 'daughter' : 'son', { of: named(lore.great(x.father)) }));
    const land = c(king, { of: nm({ t: 'polity', id: polity }) });
    const wide = lore.ch.kindOf(polity, year) === 'empire';
    const sides = wide ? the(king, { of: c('side', { count: 4, def: true, of: the('world') }) }) : undefined;
    const holy = lore.comm(lore.ch.rulingPeopleOf(polity, year)).customs.kingship === 'divine' ? c(x.sex === 'f' ? 'daughter' : 'son', { of: g }) : undefined;
    const sets: (NP | undefined)[][] = [
      [c(king, { adj: ['great'] }), land, sides, born, the_beloved(g)],
      [land, born, sides],
      [c(king, { adj: ['strong'] }), sides, land, of('shepherd', the('people')), born],
      [c('servant', { of: g }), land, born, sides],
      [land, of('lord', c('land', { num: 'pl', def: true, count: 'many' })), the_beloved(g), born],
      [the_beloved(g), c(king, { adj: ['just'] }), land, born, sides],
      [land, c(king, { def: true, rel: did('call', g, gap(), by(of('name', { t: 'np', head: { t: 'pro', p: 3, sex: x.sex } }))) }), born],
    ];
    // The son of a god is not his servant as well.
    const ofGod = (y: NP): boolean => y.of !== undefined && y.of.head.t === 'name' && y.of.head.ref.t === 'deity';
    const list = this.one('royal-titles', sets).filter((y): y is NP => y !== undefined && !(holy && ofGod(y)));
    return named(lore.great(who), { appos: [...(holy ? [holy] : []), ...list].slice(0, n) });
  }

  // -- Dates ----------------------------------------------------------------------------------------------------------

  private date(year: number, day: number): CalendarDate {
    return this.lore.ch.dateOf(this.comm, this.polity, year, day);
  }

  /** "year 3 of Orun", "the year of Karu", "the year in which the wall was built"; undefined where years have no names. */
  yearNP(year: number): NP | undefined {
    const { lore } = this;
    if (lore.comm(this.comm).calendar.dating === 'eponym' && this.polity >= 0) return the('year', { of: named(this.folk.eponym(this.polity, year)) });
    const d = this.date(year, 0).year;
    if (d.t === 'era') return c('year', { ord: d.n });
    if (d.t === 'event') {
      // The year in which he became king is the one before; this is his first.
      const e = lore.ch.event(d.event);
      const x = e.t === 'accession' ? undefined : tale(lore, e, { rng: lore.rng.fork('yearname', d.event) });
      if (x) return yearWhen(x[0]);
    }
    // Where no king rules, years are not counted by kings.
    const k = this.polity < 0 ? undefined : lore.ch.regnalYear(this.polity, year);
    if (!k) return undefined;
    if (k.n === 0) return yearWhen(did('become', named(lore.great(k.ruler)), { obl: [{ role: 'as', np: c(lore.h.persons[k.ruler]!.sex === 'f' ? 'queen' : 'king') }] }));
    return c('year', { ord: k.n, of: named(lore.great(k.ruler)) });
  }

  monthNP(year: number, day: number): NP {
    const d = this.date(year, day);
    return nm({ t: 'month', id: d.month - 1, comm: this.comm });
  }
  dayNP(year: number, day: number): NP {
    return c('day', { ord: this.date(year, day).day, of: this.monthNP(year, day) });
  }

  /**
   * The line with the date, as it stands at the end of an account or a deed. With a `town` it can say where that was: a king
   * who has several towns gets accounts from all of them, and a deed may have to be shown in another town than its own. The
   * clerks of such a king put the place beside the day, in accounts where that is the custom and in deeds always.
   */
  dated(p: Page, year: number, day: number, town: SettlementId = -1, deed = false): void {
    const y = this.yearNP(year);
    const d = this.dayNP(year, day);
    const custom = this.one('place', ['first', 'last', 'none'] as const);
    const named_ = town >= 0 && this.polity >= 0 && (deed || custom !== 'none') && this.lore.ch.kindOf(this.polity, this.year) !== 'chiefdom' && this.lore.ch.townsOf(this.polity, this.year).length > 1;
    const here = at(nm({ t: 'settlement', id: town }));
    const when = (...days: Oblique[]): Oblique[] => (!named_ ? days : custom === 'last' ? [...days, here] : [here, ...days]);
    const rest = y ? [on(y)] : [];
    p.say(
      this.one<() => Utterance>('date', [
        () => line(...when(on(d), ...rest)),
        () => line(...when(...rest, on(d))),
        () => line(...when(on(d), ...rest)),
        () => line(...(y ? when(on(c('month', { def: true, of: this.monthNP(year, day) })), on(y)) : when(on(d)))),
        () => s(got('write', this_, ...when(on(d), ...rest))),
      ])(),
    );
    p.true('date');
  }

  // -- Letters --------------------------------------------------------------------------------------------------------

  /** "Say to Karu: Thus says Isme:" */
  address(p: Page, from_: NP, to_: NP): void {
    const xs: (() => Utterance[])[] = [
      () => [s(do_('say', r(to_))), s(does('say', from_, 'thus'))],
      () => [line(to(to_), from(from_))],
      () => [s(does('say', from_, 'thus', r(to_)))],
      () => [item(the('letter', { of: from_ }), to(to_))],
      () => [voc(to_), s(do_('hear', the('word', { of: from_ })))],
      () => [line(from(from_)), s(does('greet', I, to_))],
      () => [item(the('word', { of: from_ }), to(to_))],
    ];
    p.say(...this.one('address', xs)());
  }

  /** The wish or question after the address. */
  greet(p: Page, gods: readonly God[], rank: Rank, lord: NP = you): void {
    const g = gods[0]!;
    const both_ = gods.length > 1 ? and(named(g), named(gods[1]!)) : named(g);
    if (rank === 'up') {
      const xs: (() => Clause[])[] = [
        () => [does('bow-down', I, before(lord))],
        () => [may('live', lord, 'forever')],
        () => [is(I, c('dust', { def: true, rel: is(gap(), under(your('foot', { num: 'pl' }))) }))],
        () => [may('give', both_, c('life', { adj: ['long'] }), r(lord))],
        () => [does('kiss', I, the('ground'), before(lord))],
        () => [does('pray', I, r(named(g)), 'daily', for_(of('life', lord)))],
      ];
      p.say(...this.one('greet-up', xs)());
      return;
    }
    const xs: (() => (Clause | Utterance)[])[] = [
      () => [may('protect', both_, you)],
      () => [both(is(I, 'healthy'), mayBe(you, 'healthy'))],
      () => [isit(you, 'healthy'), isit(your('house'), 'healthy')],
      () => [does('pray', I, r(named(g)), 'daily', for_(your('life')))],
      () => [may('live', you, 'forever')],
      () => [may('give', both_, and(c('life'), c('peace')), r(you))],
      () => [both(mayBe(your('table'), 'full'), mayBe(your('house'), 'quiet'))],
      () => [item(c('peace'), to(and(you, your('house'))))],
    ];
    p.say(...this.one('greet', xs)());
  }

  /** The last words of a letter. */
  close(p: Page, gods: readonly God[], rank: Rank): void {
    const g = named(gods[0]!);
    if (rank === 'up') {
      const xs: (() => Clause[])[] = [
        () => [may('know', the('king'), this_)],
        () => [may('live', the('king'), 'forever')],
        () => [does('wait', I, of('word', my('lord')))],
        () => [],
        () => [may('do', my('lord'), c('thing', { count: 'every', rel: is(gap(), 'good', at(of('eye', my('lord'), { num: 'pl' }))) }))],
      ];
      p.say(...this.one('close-up', xs)());
      return;
    }
    const xs: (() => (Clause | Utterance)[])[] = [
      () => [cry('farewell')],
      () => [may('hear', I, c('news', { adj: ['good'] }), from(you))],
      () => [dont('be-silent'), do_('write', r(I))],
      () => [do_('send', of('word', you), r(I), with_(this1('messenger')))],
      () => [may('keep', g, you)],
      () => [],
      () => [may('see', we, of('face', we, { num: 'pl' }), 'again')],
    ];
    p.say(...this.one('close', xs)());
  }

  // -- Deeds ----------------------------------------------------------------------------------------------------------

  /** "Before Karu the smith and Isme, son of Tabal." In a place with a handful of people there may be nobody to ask. */
  witnesses(p: Page, ws: readonly Small[]): void {
    if (ws.length === 0) return;
    const list = ws.map((w) => called(w, w.father ? 'father' : 'trade'));
    const xs: (() => void)[] = [
      () => void p.line(undefined, before(and(...list))),
      () => list.forEach((w) => p.line(c('witness', { appos: [w] }))),
      () => list.forEach((w) => p.line(undefined, before(w))),
      () => void p.say(does('know', and(...list), this_)),
      () => {
        p.line(pl('witness'));
        list.forEach((w) => p.line(w));
      },
    ];
    this.one('witness', xs)();
  }

  /** `own` takes up whoever swears: they lift their hands. */
  oath(p: Page, who: NP, own: NP, gods: readonly God[], king?: Named): void {
    const by_ = king ? and(named(gods[0]!), named(king)) : named(gods[0]!);
    const xs: (() => Clause)[] = [
      () => did('swear', who, by(by_)),
      () => did('swear', who, by(of('life', king ? named(king) : named(gods[0]!)))),
      () => did('lift', who, of('hand', own, { num: 'pl' }), before(by_)),
      () => (king ? is(by_, pl('witness')) : is(by_, c('witness'))),
    ];
    p.say(this.one('oath', xs)());
  }

  /** What makes a sale a sale in the eyes of the neighbours. */
  gesture(p: Page, seller: Named, buyer: Named): void {
    const xs: (() => Clause[])[] = [
      () => [has('receive', named(seller), the('silver')), is(of('heart', he(seller)), 'glad')],
      () => [did('throw', named(seller), c('piece', { def: false, of: c('earth') }), to(the('river')))],
      () => [did('loosen', named(seller), of('sandal', he(seller)))],
      () => [did('drink', and(named(seller), named(buyer)), from(some(1, 'cup')))],
      () => [did('break', and(named(seller), named(buyer)), c('bread'), 'together')],
      () => [has('receive', named(seller), the('silver', { adj: ['whole'] }))],
    ];
    p.say(...this.one('gesture', xs)());
  }

  /** What it costs to go back on one's word. */
  breach(p: Page, fine: NP, gods: readonly God[]): void {
    const who = c('person', { count: 'every', rel: does('break', gap(), this1('agreement')) });
    const xs: (() => Clause[])[] = [
      () => [will('pay', c('person', { count: 'every', rel: does('complain', gap()) }), fine)],
      () => [will('pay', who, fine)],
      () => [will('eat', who, c('wool', { count: 1, unit: 'pound' })), will('pay', someone('m'), fine)],
      () => [will('pay', who, fine, r(of('temple', named(gods[0]!))))],
      () => [],
    ];
    p.say(...this.one('breach', xs)());
  }

  // -- Curses ---------------------------------------------------------------------------------------------------------

  /** "Whoever opens this grave, may Hadad ...". Kings are afraid of later kings, others of anybody. */
  curse(p: Page, deed: (who: NP) => Clause, gods: readonly God[], rng: Rng, n: number, royal = false): void {
    const man = royal ? 'king' : 'man';
    const him = someone('m');
    const all = curses(gods, him, rng, n);
    const xs: (() => void)[] = [
      () => {
        p.line(c(man, { count: 'every', rel: deed(gap()) }));
        p.say(...all);
      },
      () => {
        const [first, ...more] = all;
        const x = if_(deed(c(man, { def: false })));
        p.say(first && { ...first, sub: [x] }, ...more);
      },
      () => {
        p.say(voc(c(man, { def: true, rel: deed(gap()) })), ...curses(gods, you, rng, n));
      },
    ];
    this.one('breaker', xs)();
  }
}
