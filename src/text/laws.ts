/**
 * Laws, and the stones between fields. A code belongs to a people more than to a king: most paragraphs are those of his
 * predecessors, with new prices. What is forbidden in it is what people did.
 */
import type { HEvent, PersonId, PolityId } from '../history/types.ts';
import type { Desk, Scene } from './desk.ts';
import { neat } from './economy.ts';
import { rivalOf, type House, type Small } from './folk.ts';
import type { Line } from './letters.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import type { Clause, ConceptId, NP } from './say.ts';
import {
  I, a, about, along, and, as, at, before, by, c, can, did, does, dont, during, for_, from, gap, has, he, if_, is, it, item, may, mayBe, my, named, not, of, on, pl, pro, r, rel, some, soThat, the, the_, thepl, they, this1, this_, to, was,
  where, while_, will, you,
} from './say.ts';
import { feature, stateName } from './tidings.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

const nobody = some('no', 'person');
const man = he({ sex: 'm' });
const she = he({ sex: 'f' });
const his = (id: ConceptId): NP => of(id, man);
const neighbours = (id: ConceptId): NP => of(id, his('neighbour'));

/** What the paragraphs need to know of the people they are for. */
interface Code {
  s: Scene;
  /** Whether an eye costs an eye, or silver. */
  harsh: boolean;
  /** So much of what people pay with, for something worth so many ounces; every people has its own idea of what a tooth is worth. */
  fine(id: string, value: number): NP;
  number(id: string, from: number, to: number): number;
}

/** A deed and what follows from it. `who` is the one who did it: the same words do for "if a man ..." and "whoever ...". */
interface Paragraph {
  id: string;
  deed?(who: NP): Clause;
  then?(who: NP, x: Code): Clause;
  /** For what is not about one man's deed. */
  whole?(x: Code): Line[];
  /** A people that never kept such a thing has no law about it. */
  needs?: ConceptId;
}

const BANK: readonly Paragraph[] = [
  { id: 'ox', deed: (w) => does('steal', w, a('ox')), then: (w, x) => will('pay', w, some(x.number('ox', 2, 10), 'ox')), needs: 'ox' },
  { id: 'sheep', deed: (w) => does('steal', w, a('sheep')), then: (w, x) => will('pay', w, some(x.number('sheep', 2, 12), 'sheep')), needs: 'sheep' },
  { id: 'temple', deed: (w) => does('steal', w, a('thing'), from(the('temple'))), then: (w) => will('die', w) },
  { id: 'night', deed: (w) => does('enter', w, a('house'), on(c('night'))), then: (w) => can(the('owner'), 'kill', w) },
  { id: 'fugitive', deed: (w) => does('to-hide', w, a('slave', { rel: has('flee', gap()) })), then: (w, x) => will('pay', w, x.fine('fugitive', 20)) },
  { id: 'kill', deed: (w) => does('kill', w, a('man')), then: (w, x) => (x.harsh ? will('die', w) : will('pay', w, x.fine('kill', 90), r(the('family')))) },
  { id: 'eye', deed: (w) => does('destroy', w, the('eye', { of: a('man') })), then: (w, x) => (x.harsh ? will('lose', w, his('eye')) : will('pay', w, x.fine('eye', 40))) },
  { id: 'tooth', deed: (w) => does('break', w, the('tooth', { of: a('man') })), then: (w, x) => (x.harsh ? will('lose', w, his('tooth')) : will('pay', w, x.fine('tooth', 12))) },
  { id: 'bone', deed: (w) => does('break', w, the('bone', { of: a('man') })), then: (w, x) => will('pay', w, x.fine('bone', 20)) },
  { id: 'father', deed: (w) => does('strike', w, his('father')), then: (w) => will('lose', w, his('hand')) },
  { id: 'fire', deed: (w) => does('burn-down', w, neighbours('field')), then: (w) => will('give', w, his('field'), r(his('neighbour'))) },
  { id: 'ditch', deed: (w) => does('close', w, his('ditch'), not), then: (w) => will('pay', w, neighbours('harvest')) },
  { id: 'stone', deed: (w) => does('push', w, a('boundary-stone')), then: (w) => will('lose', w, his('field')) },
  { id: 'tree', deed: (w) => does('cut', w, a('tree'), at(neighbours('garden'))), then: (w, x) => will('pay', w, x.fine('tree', 8)) },
  { id: 'dog', deed: (w) => does('bite', of('dog', w), a('man')), then: (w, x) => will('pay', w, x.fine('dog', 5)) },
  { id: 'horn', deed: (w) => does('kill', of('bull', w), a('man')), then: (w, x) => (x.harsh ? will('lose', w, the('bull')) : will('pay', w, x.fine('horn', 30))), needs: 'bull' },
  { id: 'adultery', deed: (w) => does('lie-down', w, along(neighbours('wife'))), then: (w, x) => (x.harsh ? will('die', w) : will('pay', w, x.fine('adultery', 40), r(his('neighbour')))) },
  { id: 'divorce', deed: (w) => does('leave', w, his('wife')), then: (w) => will('give-back', w, the('dowry'), r(she)) },
  { id: 'weights', deed: (w) => does('have', w, pl('weight', { adj: ['false'] })), then: (w, x) => (x.harsh ? will('lose', w, his('hand')) : will('pay', w, x.fine('weights', 15))) },
  { id: 'liar', deed: (w) => does('to-lie', w, before(the('judge'))), then: (w, x) => (x.harsh ? will('lose', w, his('tongue')) : will('pay', w, x.fine('liar', 25))) },
  { id: 'grave', deed: (w) => does('open', w, a('grave')), then: (w) => will('bury', nobody, w) },
  { id: 'well', deed: (w) => does('throw', w, a('corpse'), to(the('well'))), then: (w) => will('dig', w, a('well', { adj: ['new'] })) },
  { id: 'soldier', deed: (w) => does('send', w, his('slave'), to(the('war'))), then: (w) => will('give', w, his('field'), r(the('slave'))) },
  { id: 'king', deed: (w) => does('to-curse', w, the('king')), then: (w) => will('lose', w, his('tongue')) },
  // Not about one man's deed.
  { id: 'builder', whole: () => [will('die', the('builder'), if_(does('kill', a('house'), of('owner', it))))] },
  { id: 'brewer', whole: () => [will('throw', the('people'), man, to(the('river')), if_(does('fill', a('brewer'), the('cup'), not)))] },
  { id: 'beast', whole: ({ s }) => [will('lose', the('owner'), it, if_(does('kill', a(s.eco.beast), c('ox', { def: false, rel: has('hire', a('man'), gap()) }))))], needs: 'ox' },
  { id: 'magic', whole: () => [will('leap', man, to(the('river')), if_(does('accuse', a('man'), other, about(c('magic'))))), is(man, 'innocent', if_(does('survive', man)))] },
  { id: 'judge', whole: () => [will('sit', a('judge', { rel: does('take', gap(), a('gift')) }), not, 'again', at(his('seat')))] },
  { id: 'interest', whole: (x) => [is(the('interest', { of: x.s.eco.amount(x.s.eco.staple, 10) }), some(x.number('interest', 2, 4), 'measure'))] },
  // A hired man gets what a man of the palace eats, or half as much again.
  { id: 'wage', whole: (x) => [will('receive', a('worker'), x.s.eco.amount(x.s.eco.staple, neat((x.s.eco.rations()[0] * x.number('wage', 10, 16)) / 10, x.s.eco.base)), for_(some(1, 'month')))] },
  {
    id: 'price',
    whole: ({ s }) => {
      const { eco, year } = s;
      // Where people pay with grain, grain has no price; an ox has.
      if (eco.money(year) === 'grain') return [is(the('price', { of: a(eco.beasts(year).includes('ox') ? 'ox' : 'house') }), eco.pay(eco.worth(eco.beasts(year).includes('ox') ? 'ox' : 'house', year), year, true))];
      return [is(the('price', { of: eco.amount(eco.staple, 300) }), eco.pay(300 * eco.worth(eco.staple, year), year))];
    },
  },
  { id: 'debt', whole: (x) => [will('serve', the('child'), the('master'), during(some(x.number('debt', 2, 6), 'year')), if_(does('give', a('man'), his('child'), for_(a('debt'))))), will('go', it, to(c('home')), on(c('year', { ord: x.number('debt', 2, 6) + 1, def: true })))] },
  { id: 'physician', whole: (x) => [will('receive', a('physician'), x.fine('physician', 6), if_(does('live', the_('sick')))), will('receive', man, some('no', 'thing'), if_(does('die', the_('sick'))))] },
  { id: 'guest', whole: () => [will('to-hurt', nobody, a('guest'))] },
  { id: 'corner', whole: () => [dont('reap', the('corner', { of: the('field') })), is(it, for_(the('widow')))] },
  { id: 'widow', whole: () => [will('dwell', a('widow'), at(of('house', her_husband)), while_(does('live', she)))] },
  { id: 'heirs', whole: ({ s }) => heirs(s) },
];
const other = c('man', { count: 'other', num: 'sg' });
const her_husband = of('husband', she);

/** Who gets the house. By this one paragraph peoples can be told apart. */
function heirs(s: Scene): Line[] {
  switch (s.lore.comm(s.comm).customs.descent) {
    case 'patrilineal':
      return [will('divide', the('son', { num: 'pl' }), of('property', of('father', they))), will('take', the('son', { ord: 1 }), some(2, 'share'))];
    case 'matrilineal':
      return [will('inherit', the('nephew'), of('house', his('mothers-brother')))];
    case 'bilateral':
      return [will('divide', and(thepl('son'), thepl('daughter')), of('property', of('father', they))), mayBe(thepl('share'), 'equal')];
  }
}

/** The paragraphs of a code: those the people has had since anybody can remember, and here and there one that comes or goes. */
function chosen(lore: Lore, root: number, polity: PolityId, year: number): Paragraph[] {
  return BANK.filter(({ id }) => {
    const old = lore.rng.fork('law', root, id).chance(id === 'heirs' ? 0.95 : 0.4);
    return lore.rng.fork('law', polity, year, id).chance(0.14) ? !old : old;
  });
}

/** Why there are laws now. There had been laws before. */
const PROLOGUES: readonly ((g: NP) => Line[])[] = [
  (g) => [did('call', g, I, by(my('name')), soThat(does('eat', the_('strong'), the_('weak'), not)))],
  (g) => [did('give', g, the('throne'), r(I)), did('give', I, c('justice'), r(the('land')))],
  (g) => [did('look', g, the('land')), was(it, 'crooked'), did('call', g, I)],
  (g) => [did('ask', the_('poor'), { comp: where(c('justice')) }), did('say', g, r(I), { comp: { t: 'clause', v: 'write', a: you, p: it, mood: 'imp' } })],
];

function code(p: Page, s: Scene, king: PersonId, polity: PolityId, year: number): void {
  const { lore } = s;
  const root = lore.root(s.comm);
  const people = lore.rng.fork('fines', root);
  const x: Code = {
    s,
    harsh: people.fork('harsh').chance(0.45),
    fine: (id, value) => s.eco.pay(value * people.fork('fine', id).range(0.4, 2.2), year, true),
    number: (id, from_, to_) => people.fork('number', id).between(from_, to_),
  };
  const K = named(lore.great(king));
  p.title = `Laws of ${s.call(K)}`;
  p.say(is(I, s.f.titled(king, s.gods, 4))).true('reign', { person: king, polity });
  p.say(...s.f.one('law-prologue', PROLOGUES)(named(s.gods[0]!)));
  p.say(...s.f.one<() => Line[]>('law-head', [() => [is(pro(3, 'pl', { dem: 'this' }), thepl('law', rel(did('give', I, gap(), r(the('land'))))))], () => [item(thepl('law', { of: K }))], () => [did('write', I, this1('law', { num: 'pl' }), at(a('stone')))]])());
  const list = chosen(lore, root, polity, year).slice(0, 18);
  const form = s.f.one('law-form', [0, 1, 2, 0]);
  for (const y of list) {
    if (y.needs && !s.eco.known(y.needs, year)) continue;
    if (y.whole) {
      p.say(...y.whole(x));
      if (y.id === 'price' && s.eco.money(year) !== 'grain') {
        const usual = s.eco.dearth(year);
        if (usual > 0.3) p.claim('quantity', 'false', 'Nobody could buy it at that price that year.');
      }
      continue;
    }
    const the_man = c('man', { def: true, rel: y.deed!(gap()) });
    if (form === 0) p.say({ ...y.then!(man, x), sub: [if_(y.deed!(a('man')))] });
    else if (form === 1) p.say(y.then!(the_man, x));
    else p.line(the_man).say(y.then!(man, x));
  }
  p.say(...s.f.one<() => Line[]>('law-end', [() => [may('come', c('person', { count: 'every', rel: does('suffer', gap()) }), before(this1('stela')))], () => [may('read', the('scribe'), it, r(the_('poor')))], () => []])());
  s.f.curse(p, (w) => does('erase', w, this1('law', { num: 'pl' })), s.gods.slice(0, 4), s.rng.fork('curse'), 4, true);
}

// -- Between fields ---------------------------------------------------------------------------------------------------

/** A frontier, as the king had it set in stone. */
function frontier(p: Page, s: Scene, e: Of<'treaty'>, landmark: number, king: PersonId, polity: PolityId): void {
  const l = s.lore.planet.landmarks[landmark]!;
  const other_ = polity === e.a ? e.b : e.a;
  p.title = `Boundary stone of ${s.call(stateName(polity))} against ${s.call(stateName(other_))}`;
  const K = s.f.titled(king, s.gods, 2);
  p.say(...s.f.one<() => Line[]>('frontier', [() => [did('set-up', K, this1('stela')), is(this_, the('boundary', { of: stateName(polity) }))], () => [item(the('boundary', { of: stateName(polity) })), did('set-up', K, it)], () => [does('go', the('land', { of: K }), to(feature(l)))]])()).true('event', { event: e.id });
  p.say(is(feature(l), the('boundary', { of: and(stateName(polity), stateName(other_)) })));
  s.f.curse(p, (w) => does('push', w, this1('stone')), s.gods.slice(0, 3), s.rng.fork('curse'), 3, true);
  s.f.dated(p, s.year, s.day);
}

/** A field given by the king to a servant or to a god: its size, its four sides, and who will be cursed. */
function grant(p: Page, s: Scene, who: Small | undefined, king: PersonId): void {
  const { lore, eco } = s;
  const rng = s.rng.fork('grant');
  const K = named(lore.great(king));
  const to_ = who ? named(who, { appos: [c(who.trade, { def: true })] }) : named(s.gods[0]!);
  p.title = `${s.call(K)} gives a field to ${s.call(to_)}`;
  p.say(...s.f.one<() => Line[]>('grant', [() => [did('give', K, a('field'), r(to_))], () => [item(the('field', { of: to_ })), did('give', K, it)], () => [does('own', to_, this1('field')), did('give', K, it, r(who ? he(who) : it))]])()).true('ownership', { person: king });
  p.line(c('land', { count: rng.between(2, 40), unit: 'acre' })).true('quantity');
  const river = lore.river(s.town);
  const farmer = (k: number): NP => named(s.folk.officer(`${s.town}/field${k}`, 'farmer', s.town, s.year));
  const sides: NP[] = rng.shuffle([of('field', farmer(1)), of('garden', farmer(2)), river ? feature(river) : the('road'), of('field', of('temple', named(s.gods[1] ?? s.gods[0]!))), the('canal'), the('hill'), of('field', farmer(3)), c(eco.fruit[0]!, { def: false, num: 'pl' })]);
  (['north', 'east', 'south', 'west'] as const).forEach((side, k) => p.line(sides[k]!, at(the(side))));
  s.f.curse(p, (w) => does('take', w, this1('field')), s.gods.slice(0, 5), s.rng.fork('curse'), rng.between(3, 6));
  s.f.dated(p, s.year, s.day);
}

/** What a farmer puts at the corner of his field, and what he thinks of his neighbour. */
function ownStone(p: Page, s: Scene, h: House): void {
  const H = named(h.head);
  p.title = `Boundary stone of ${s.call(H)}`;
  p.say(...s.f.one<() => Line[]>('own-stone', [() => [is(this_, the('boundary', { of: of('field', H) }))], () => [item(the('boundary-stone', { of: H }))], () => [item(of('field', H))], () => [does('begin', the('field', { of: H }), 'here')]])()).true('ownership');
  const x = s.rng.fork('own').int(5);
  if (x === 0) p.say(dont('push', this1('stone')));
  else if (x === 1) p.say(does('see', named(h.god), you));
  else if (x === 2) p.say(does('know', named(rivalOf(h, s.year)), it));
  else if (x === 3) s.f.curse(p, (w) => does('push', w, this1('stone')), [h.god], s.rng.fork('curse'), 1);
}

export function laws(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const states = [...new Set(ch.town(town).rule.map((x) => x.polity))].filter((x) => x >= 0);
  const cell = lore.cell(town);
  for (const polity of states)
    for (const e of ch.eventsOfState(polity)) {
      if (e.t === 'reform' && e.what === 'law' && e.polity === polity) {
        const seat = ch.capitalOf(polity, e.year);
        if (ch.stateOf(seat, e.year) !== polity) continue;
        const day = lore.dayOf(e);
        const write = (p: Page, s: Scene): void => code(p, s, e.person, polity, e.year);
        const base = { genre: 'law' as const, voice: lore.great(e.person), events: [e.id], write };
        const key = `l${e.id}`;
        if (seat === town) {
          d.add({ ...base, key, year: e.year, day, place: 'gate', support: 'stela' });
          continue;
        }
        const x = d.rng('law', e.id);
        const copy = { at: seat, key };
        const model = { at: seat, year: e.year, day };
        if (ch.stateOf(town, e.year) === polity && x.fork('stone').chance(0.05)) d.add({ ...base, key: `${key}/stone`, year: e.year + x.fork('late').between(1, 3), day, place: 'gate', support: 'stela', copy, model });
        const year = e.year + x.fork('years').between(5, 150);
        if (x.fork('school').chance(0.03) && ch.stateOf(town, year) >= 0) d.add({ ...base, key: `${key}/school`, year, day: x.int(lore.yearDays), place: 'school', copy, model });
      } else if (e.t === 'treaty' && ch.stateOf(town, e.year) === polity) {
        const t = e.terms.find((y) => y.t === 'border');
        const l = t && lore.planet.landmarks[t.landmark];
        const king = ch.reignAt(polity, e.year)?.person;
        if (!l || king === undefined) continue;
        const near = ch.townsOf(polity, e.year).reduce((m, y) => (ch.km(lore.cell(y), l.centre) < ch.km(lore.cell(m), l.centre) ? y : m));
        if (near === town && ch.km(cell, l.centre) < 400) d.add({ key: `f${e.id}`, genre: 'boundary', year: e.year, day: Math.min(lore.yearDays - 1, lore.dayOf(e) + 30), place: 'open', voice: lore.great(king), events: [e.id], support: 'stela', write: (p, s) => frontier(p, s, e, l.id, king, polity) });
      }
    }
  for (const span of d.spans)
    for (let y = span.from; y < span.to; y++) {
      const x = d.rng('grant', y);
      if (!x.chance(0.0013)) continue;
      const polity = ch.stateOf(town, y);
      const king = polity < 0 ? undefined : ch.reignAt(polity, y)?.person;
      if (king === undefined) continue;
      const who = x.fork('god').chance(0.3) ? undefined : d.folk.officer(`${town}/${x.fork('place').pick(['palace', 'temple'])}`, x.fork('trade').pick(['scribe', 'physician', 'commander', 'priest', 'overseer', 'singer']), town, y);
      d.add({ key: `g${y}`, genre: 'boundary', year: y, day: x.fork('day').int(lore.yearDays), place: x.fork('where').chance(0.6) ? 'temple' : 'open', voice: lore.great(king), ...(who ? { to: who } : {}), support: 'stela', write: (p, s) => grant(p, s, who, king) });
    }
  for (const h of d.folk.houses(town)) {
    const x = d.rng('stone', h.key);
    if (!x.chance(h.trade === 'farmer' ? 0.09 : 0.03 * h.wealth)) continue;
    d.add({ key: `${h.key}/stone`, genre: 'boundary', year: x.between(h.from, Math.max(h.from, Math.min(h.to, h.head.died))), day: x.fork('day').int(lore.yearDays), place: 'open', voice: h.head, comm: h.comm, support: 'stela', care: 0.5, write: (p, s) => ownStone(p, s, h) });
  }
}
