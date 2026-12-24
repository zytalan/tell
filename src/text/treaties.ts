/**
 * Treaties. Each side keeps one, in both languages, and each has it that the other came first. What was agreed is short; what
 * will happen to whoever breaks it is long, because both knew each other.
 */
import type { CommId, HEvent, PersonId, PolityId, SettlementId, TreatyTerm } from '../history/types.ts';
import { supplicant } from './courts.ts';
import type { Desk, Scene } from './desk.ts';
import type { God } from './gods.ts';
import type { Line } from './letters.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import { kingOf } from './past.ts';
import type { NP } from './say.ts';
import {
  I, a, against, along, and, as, at, before, between, c, did, do_, does, dont, for_, gap, he, if_, is, it, item, may, mayBe, my, named, not, of, on, over, pl, r, rel, some, the, thepl, they, this1, to, when, while_, will, with_, without, you, your,
} from './say.ts';
import { feature, giftSize, stateName, stuff, townName } from './tidings.ts';

type Treaty = Extract<HEvent, { t: 'treaty' }>;
const nobody = some('no', 'person');
const people = (p: PolityId): NP => pl('man', { of: stateName(p), def: true });

interface Sides {
  e: Treaty;
  /** Kings of the two sides at the time, by the order of the event. */
  a: PersonId;
  b: PersonId;
  A: NP;
  B: NP;
}

function sides(lore: Lore, e: Treaty): Sides | undefined {
  const x = lore.ch.reignAt(e.a, e.year)?.person;
  const y = lore.ch.reignAt(e.b, e.year)?.person;
  if (x === undefined || y === undefined || x === y) return undefined;
  return { e, a: x, b: y, A: named(lore.great(x)), B: named(lore.great(y)) };
}

/** What was agreed, each point in one or two sentences. */
function terms(p: Page, s: Scene, x: Sides, t: TreatyTerm): void {
  const { lore } = s;
  const { ch } = lore;
  const { e, A, B } = x;
  const kingOfSide = (q: PolityId): NP => (q === e.a ? A : B);
  switch (t.t) {
    case 'border': {
      const l = lore.planet.landmarks[t.landmark];
      if (!l) return;
      p.say(is(feature(l), the('boundary', { of: and(stateName(e.a), stateName(e.b)) }))).true('event', { event: e.id });
      p.say(...s.f.one<() => Line[]>('treaty-border', [() => [will('cross', nobody, it, with_(pl('weapon')))], () => [will('march', of('army', A), not, over(it)), will('march', of('army', B), not, over(it))], () => [will('go', nobody, over(it), without(the('messenger')))]])());
      return;
    }
    case 'tribute':
      p.say(will('bring', kingOfSide(t.payer), giftSize(t.good, t.amount), r(kingOfSide(t.payer === e.a ? e.b : e.a)), on(c('year', { count: 'every' })))).true('quantity', { event: e.id });
      return;
    case 'marriage': {
      const bride = ch.person(t.person);
      const groom = ch.person(t.to);
      const father = bride.father === x.a ? A : bride.father === x.b ? B : undefined;
      const girl = named(lore.great(t.person));
      p.say(father ? does('give', father, named(lore.great(t.person), { appos: [c('daughter', { of: he(lore.great(bride.father)) })] }), r(named(lore.great(t.to))), as(c('wife'))) : will('marry', named(lore.great(groom.id)), girl)).true('kinship', { event: e.id, person: t.person });
      return;
    }
    case 'hostage': {
      const { father } = ch.person(t.person);
      const host = father === x.a ? e.b : e.a;
      const who = named(lore.great(t.person), father >= 0 ? { appos: [c(ch.person(t.person).sex === 'f' ? 'daughter' : 'son', { of: named(lore.great(father)) })] } : {});
      p.say(will('dwell', who, at(townName(ch.capitalOf(host, e.year)))), will('to-hurt', nobody, he(lore.great(t.person)))).true('event', { event: e.id, person: t.person });
      return;
    }
    case 'return-captives':
      p.say(will('go', thepl('captive'), to(of('home', they)))).true('event', { event: e.id });
      return;
    case 'free-passage':
      p.say(is(the('road'), 'free', for_(thepl('merchant', rel(does('carry', gap(), stuff(t.good))))))).true('event', { event: e.id });
      return;
    case 'mutual-aid':
      p.say(...s.f.one<() => Line[]>('treaty-aid', [() => [is(of('enemy', A), of('enemy', B))], () => [will('to-help', B, A, if_(does('come', a('enemy'), against(A)))), will('to-help', A, B, if_(does('come', a('enemy'), against(B))))], () => [will('come', of('army', B), when(does('call', A))), will('come', of('army', A), when(does('call', B)))]])()).true('event', { event: e.id });
      return;
    case 'years':
      p.say(is(this1('treaty'), for_(some(t.n, 'year')))).true('quantity', { event: e.id });
  }
}

/** The gods who have heard it, and whatever else is always there. */
function heard(p: Page, s: Scene, gods: readonly God[]): void {
  const nature = s.f.one<NP | undefined>('treaty-nature', [undefined, and(thepl('mountain'), thepl('river'), the('sea')), undefined, and(the('sky'), the('earth')), and(thepl('wind'), thepl('cloud'))]);
  const all = [...gods.map((g) => named(g)), ...(nature ? [nature] : [])];
  s.f.one<() => void>('treaty-gods', [
    () => {
      p.line(pl('witness'));
      for (const g of all) p.line(g);
    },
    () => void p.say(is(and(...all.flatMap(flat)), pl('witness'))),
    () => void p.say(did('hear', and(...all.flatMap(flat)), this1('oath'))),
  ])();
}
/** "the sky and the earth" as two of a longer list. */
const flat = (x: NP): NP[] => (x.and ? [{ ...x, and: undefined }, ...x.and] : [x]);

const longLife = c('life', { adj: ['long'] });

/** Between two who call each other brother. `side` is the one whose copy this is. */
function equal(p: Page, s: Scene, x: Sides, side: PolityId, gods: readonly God[]): void {
  const { lore } = s;
  const { e, A, B } = x;
  const a_ = kingOf(lore, x.a, e.a);
  const b_ = kingOf(lore, x.b, e.b);
  const mine = side === e.a ? A : B;
  const theirs = side === e.a ? B : A;
  p.say(...s.f.one<() => Line[]>('treaty-head', [() => [item(the('treaty'), between(and(a_, b_)))], () => [did('make', and(a_, b_), this1('treaty'))], () => [item(the('treaty', { of: and(a_, b_) }))], () => [did('swear', and(a_, b_), before(thepl('god')))]])()).true('event', { event: e.id });
  if (e.kind === 'peace') {
    const asked = supplicant(lore, e);
    const him = he(lore.great(side === e.a ? x.b : x.a));
    p.say(did('request', theirs, c('peace'), r(mine)), did('give', mine, it, r(him)));
    p.claim('event', asked === side ? 'false' : 'true', asked === side ? `It was ${s.call(mine)} who had asked.` : undefined, { event: e.id });
  } else p.say(...s.f.one<() => Line[]>('treaty-friends', [() => [is(and(A, B), pl('brother'))], () => [is(c('house', { def: true, of: A }), along(the('house', { of: B })))], () => [mayBe(c('peace'), between(and(stateName(e.a), stateName(e.b))))]])());
  for (const t of e.terms) if (t.t !== 'years') terms(p, s, x, t);
  const usual: Line[] = [will('give-back', and(A, B), c('fugitive', { count: 'every' })), will('kill', nobody, a('messenger')), will('keep', and(of('son', A), of('son', B)), this1('treaty'), 'also')];
  const rng = s.rng.fork('usual');
  usual.forEach((y, i) => rng.fork(i).chance(0.55) && p.say(y));
  const years = e.terms.find((t) => t.t === 'years');
  if (years) terms(p, s, x, years);
  else p.say(...s.f.one<() => Line[]>('treaty-forever', [() => [will('stand', this1('treaty'), 'forever')], () => [will('stand', this1('treaty'), while_(does('rise', the('sun'))))], () => [will('stand', this1('treaty'), while_(does('flow', the('river'))))]])());
  heard(p, s, gods);
}

/** From a lord to a king who will bring him presents every year and look glad. */
function lordly(p: Page, s: Scene, x: Sides, gods: readonly God[]): void {
  const { lore } = s;
  const { e } = x;
  const rng = s.rng.fork('lordly');
  p.say(is(I, s.f.titled(x.a, s.gods, 3))).true('reign', { person: x.a, polity: e.a });
  const since = lore.ch.reignAt(e.b, e.year)!.from;
  p.say(did('put', I, you, at(your('throne')))).claim('authority', since < e.year ? 'false' : 'true', since < e.year ? `${s.call(x.B)} had sat on it for ${e.year - since === 1 ? 'a year' : `${e.year - since} years`} already.` : undefined, { person: x.b, polity: e.b });
  const bank: Line[][] = [
    [dont('look', c('king', { count: 'other', num: 'sg' }))],
    [is(my('enemy'), your('enemy')), is(my('friend'), your('friend'))],
    [do_('come', before(my('face')), on(c('year', { count: 'every' })))],
    [do_('write', it, r(I), if_(does('hear', you, c('word', { adj: ['bad'], def: false }), about_me)))],
    [do_('come', with_(your('army')), when(does('march', I)))],
    [dont('build', a('wall', { adj: ['high'] }))],
    [dont('to-hide', a('fugitive'))],
  ];
  rng
    .sample(bank.map((_, i) => i), rng.between(4, 6))
    .sort((y, z) => y - z)
    .forEach((i) => p.say(...bank[i]!));
  for (const t of e.terms) if (t.t !== 'mutual-aid') terms(p, s, { ...x, A: I, B: you }, t);
  p.say(will('sit', your('son'), at(your('throne')), if_(does('keep', you, this1('treaty')))));
  heard(p, s, gods);
}
const about_me = { role: 'about' as const, np: I };

function treaty(p: Page, s: Scene, x: Sides, side: PolityId): void {
  const { lore } = s;
  const { e } = x;
  p.title = `Treaty between ${s.call(kingOf(lore, x.a, e.a))}, and ${s.call(kingOf(lore, x.b, e.b))}`;
  const own = (q: PolityId): God[] => {
    const seat = lore.ch.capitalOf(q, e.year);
    const patron = lore.patron(seat);
    return [patron, ...lore.gods(lore.ch.rulingPeopleOf(q, e.year), e.year).filter((g) => g.deity.id !== patron.deity.id)].slice(0, 3);
  };
  // The gods of whoever wrote it come first.
  const first = own(side);
  const gods = [...first, ...own(side === e.a ? e.b : e.a).filter((g) => !first.some((y) => y.deity.id === g.deity.id))];
  if (e.kind === 'vassalage') lordly(p, s, x, gods);
  else equal(p, s, x, side, gods);
  s.f.curse(p, (w) => does('break', w, this1('treaty')), gods, s.rng.fork('curse'), s.rng.fork('curses').between(4, 6));
  p.say(may('give', thepl('god'), longLife, r(c('person', { count: 'every', rel: does('keep', gap(), this1('treaty')) }))));
  if (s.rng.fork('seal').chance(0.5)) p.line(the('seal', { of: x.A })).line(the('seal', { of: x.B }));
  s.f.dated(p, e.year, s.day);
}

export function treaties(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const states = [...new Set(ch.town(town).rule.map((x) => x.polity))].filter((x) => x >= 0 && ch.state(x).capital.some((y) => y.settlement === town));
  const done = new Set<number>();
  for (const polity of states)
    for (const e of ch.eventsOfState(polity)) {
      if (e.t !== 'treaty' || done.has(e.id) || ch.capitalOf(polity, e.year) !== town || ch.stateOf(town, e.year) !== polity || !d.allows('treaty', e.year)) continue;
      const x = sides(lore, e);
      const other = polity === e.a ? e.b : e.a;
      const there: SettlementId = ch.capitalOf(other, e.year);
      if (!x || there === town) continue;
      done.add(e.id);
      const rng = lore.rng.fork('treaty', e.id);
      // A frontier between two hamlets is settled by word of mouth.
      if (!rng.chance(e.kind === 'border' || e.kind === 'trade' ? 0.6 : 0.85)) continue;
      const both_ = d.allows('treaty', e.year, there);
      const speak = (q: PolityId): CommId => ch.rulingPeopleOf(q, e.year);
      const comm = speak(polity);
      const tongue = speak(other);
      const first = polity === e.a || !both_;
      d.add({
        key: first ? `x${e.id}` : `x${e.id}/b`, genre: 'treaty', year: e.year, day: lore.dayOf(e), place: rng.fork('place', polity).chance(0.45) ? 'temple' : 'palace', voice: lore.great(polity === e.a ? x.a : x.b), to: lore.great(polity === e.a ? x.b : x.a), events: [e.id],
        comm, ...(tongue !== comm ? { also: [{ comm: tongue }] } : {}),
        support: lore.knows(comm, 'bronze', e.year) && rng.fork('bronze').chance(0.12) ? 'bronze' : rng.fork('stone', polity).chance(0.18) ? 'stela' : undefined,
        ...(first ? {} : { copy: { at: there, key: `x${e.id}` } }),
        write: (p, s) => treaty(p, s, x, polity),
      });
    }
}
