/**
 * What temples tell about the time before anybody can remember. Under every one of these stories lies an event that is in the
 * chronicle, some hundred years down; on top of it lies the god who did it, and at the end stands the custom that proves it.
 */
import type { EventId, HEvent, History, PersonId, SettlementId } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import type { Planet } from '../planet/types.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { titles, type God } from './gods.ts';
import type { Names } from './english.ts';
import { eveningOf } from './evenings.ts';
import { GROUND, Memory, REASON, wordsOf, worn, wornKing, wornPeople, wornTown, type Legend } from './legend.ts';
import type { Line } from './letters.ts';
import { Lore } from './lore.ts';
import { plainNames } from './names.ts';
import type { Page } from './page.ts';
import type { Clause, ConceptId, NP, Oblique, Utterance } from './say.ts';
import {
  I, a, about, along, as, at, before, both, by, c, did, do_, does, during, ere, ever, for_, from, gap, he, if_, is, it, like, line, may, my, named, not, of, on, over, pl, r, rel, some, the, thepl, they, this1, this_, through, to, under, was, we, when, will,
  with_, you, your,
} from './say.ts';
import { learning } from './schoolhouse.ts';
import { crown, stateName, tale, townName } from './tidings.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

/** Who tells it, and where. */
interface Temple {
  town: SettlementId;
  gods: readonly God[];
  /** "In year 3 of Orun" and "on day 5 of the month of ...", where they still know. */
  date?: (year: number, day: number) => NP[];
}

const nobody = some('no', 'person');
const everyone = some('every', 'man');
const him = he({ sex: 'm' });
const she = he({ sex: 'f' });
const what = (np: NP): Clause => ({ t: 'clause', v: 'be', s: np, tense: 'pres', mood: 'q', ask: 'what' });
const item = (np: NP): Utterance => ({ t: 'item', np });
const his = (id: ConceptId, x: Partial<NP> = {}): NP => of(id, him, x);
const says = (who_: NP, to_?: NP): Clause => did('say', who_, 'thus', ...(to_ ? [r(to_)] : []));
const asked_ = (who_: NP, whom?: NP): Clause => did('ask', who_, 'thus', ...(whom ? [r(whom)] : []));
const talk = (m: Memory, who_: Clause, ...words: Line[]): Memory => m.say(who_).quote(...words);

/** The god of the storm, or whoever else of these is responsible. */
const lordOf = (m: Memory, t: Temple, ...domains: God['domain'][]): NP => {
  const g = domains.map((d) => t.gods.find((x) => x.domain === d)).find((x) => x) ?? t.gods[0]!;
  return m.years < 1200 ? named(g) : titles(g, m.rng.fork('title'), 1)[0]!;
};

/** A king by his name as long as somebody knows it, then by what the name said. */
function ruler(m: Memory, id: PersonId | undefined, town: SettlementId): { np: NP; how: string; sex: 'f' | 'm' } {
  if (id === undefined || id < 0) return { np: the('king', { of: townName(town) }), how: 'No king is recorded there for that year.', sex: 'm' };
  const sex = m.lore.h.persons[id]!.sex;
  if (m.years < 420) return { np: named(m.lore.great(id), { appos: [crown(m.lore, id)] }), how: '', sex };
  const x = wornKing(m, id);
  return { np: x.np, how: x.how, sex };
}
const rulerOf = (m: Memory, town: SettlementId, year: number): PersonId | undefined => {
  const p = m.lore.ch.stateOf(town, year);
  return p < 0 ? undefined : m.lore.ch.reignAt(p, year)?.person;
};
/** Towns lose their names later than kings. */
const placed = (m: Memory, id: SettlementId): { np: NP; how: string } => (m.years < 900 || m.lore.ch.inhabited(id, m.lore.h.options.endYear) ? { np: townName(id), how: '' } : wornTown(m, id));

/** Every people has its own way of telling a story: the same everywhere where it is at home, and another among strangers. */
const way = (m: Memory, plot: string): Rng => m.lore.rng.fork('canon', plot, m.lore.root(m.teller));

type Tale<T extends HEvent['t']> = (m: Memory, e: Of<T>, t: Temple) => string;

const sandal: Tale<'famine'> = (m, e, t) => {
  const G = lordOf(m, t, 'storm', 'sky', 'grain');
  const K = ruler(m, rulerOf(m, t.town, e.year), t.town);
  const king = the(K.sex === 'f' ? 'queen' : 'king');
  const [bird, thief] = [way(m, 'bird').pick<ConceptId>(['eagle', 'crow', 'dove', 'owl']), way(m, 'thief').pick<ConceptId>(['mouse', 'ant', 'mouse'])];
  m.say(did('sit', G, at(the('table', { of: thepl('god') }))), both(did('laugh', thepl('god')), did('strike', G, the('table'))), both(did('go-out', G), did('lose', G, a('sandal'))));
  m.say(ever('fall', c('rain'), when(ever('walk', G))), did('go-out', G, with_(some(1, 'sandal')), not));
  m.say(did('wait', thepl('cloud'), before(of('door', him))), did('wait', the('river')), did('wait', the('field')));
  m.say({ ...did('to-rain', undefined, during(some(7, 'year'))), neg: true }).from(e, `${m.fact(e)} The hunger lasted for a year or two; seven is what one says.`);
  m.say(did('send', K.np, a(bird)), did('find', the(bird), the('sandal'), not));
  if (K.how) m.from(e, K.how);
  m.say(did('send', king, some(40, 'man')), did('find', they, the('sandal'), not));
  m.say(did('sleep', a(thief), at(the('sandal'))));
  talk(m, says(the(thief)), do_('give', a('share', { of: c('granary', { count: 'every' }) }), r(I)));
  m.say(did('swear', king, by(G)));
  m.say(both(did('tie', G, the('sandal')), did('walk', G, over(the('mountain')))), did('to-rain', undefined));
  m.say(ever('eat', the(thief), at(some('every', 'granary'))), ever('have', the(thief), a('treaty')));
  return `How ${m.call(G)} lost his sandal`;
};

const guest: Tale<'flood'> = (m, e, t) => {
  const town = e.settlements.includes(t.town) ? t.town : e.settlements[0]!;
  const K = ruler(m, rulerOf(m, town, e.year), town);
  const king = the(K.sex === 'f' ? 'queen' : 'king');
  const R = the('river');
  const left = way(m, 'left').pick<ConceptId>(['bowl', 'cup', 'seat']);
  m.say(did('give', K.np, a('feast'), at(the('palace'))));
  if (K.how) m.from(e, K.how);
  m.say(did('stand', king, at(the('wall'))));
  talk(m, says(king, R), do_('come', if_(is(you, 'great'))));
  m.say(did('hear', R, it));
  m.say(did('stand', R, before(the('gate')), on(the('day', { ord: 1 })))).from(e, m.fact(e));
  m.say(did('sit', R, at(the('street')), on(the('day', { ord: 2 }))), did('sit', R, at(the('table')), on(the('day', { ord: 3 }))));
  m.say(did('eat', R, the('bread')), did('eat', R, the('table')), did('stand', king, at(the('roof'))));
  talk(m, says(king), do_('go', to(your('house'))));
  talk(m, says(R), is(I, at(my('house'))));
  m.say(did('stay', R, during(some(40, 'day'))));
  m.say(both(did('go', R), did('forget', R, of('cloak', it))), was(the('cloak'), c('mud')));
  m.say({ t: 'clause', v: 'be', s: the('grain'), pred: { t: 'adj', id: 'tall', degree: 'more' }, tense: 'past', obl: [{ role: 'like', np: a('man') }] });
  m.say(ever('stand', a(left, { adj: ['empty'] }), at(some('every', 'feast'))), is(the(left), for_(R)), ever('invite', nobody, R));
  return 'The river at the table';
};

const debt: Tale<'eclipse'> = (m, e, t) => {
  const S = the('sun');
  const M = the('moon');
  const G = lordOf(m, t, 'writing', 'fate', 'sky');
  m.say(was(M, 'poor'), did('have', M, some('no', 'light')));
  m.say(did('borrow', M, c('light'), from(S)), was(way(m, 'witness').pick([the('star', { of: the('evening') }), the('owl'), the('sea')]), a('witness')));
  talk(m, says(M), will('give-back', I, the('light'), on(the('new-moon'))));
  m.say(did('wait', S, during(some(7, 'month'))), did('come', M, not));
  const when_ = t.date?.(e.year, e.day) ?? [];
  if (when_.length > 0) m.page.say(line(...when_.map((x) => on(x))));
  m.say(did('walk', M, before(of('door', S)), ...(when_.length > 0 ? [] : [on(some(1, 'day'))]))).from(e, `This is the eclipse of the ${e.kind === 'solar' ? 'sun' : 'moon'} on day ${e.day + 1} of the year ${e.year}.${when_.length > 0 ? ' The date is right.' : ''}`);
  m.say(did('seize', S, of('cloak', M)), both(did('to-quarrel', they), was(the('world'), 'dark')));
  m.say(did('to-judge', G, they));
  talk(m, says(G), do_('pay', a('piece'), on(some('every', 'night'))));
  m.say(both(ever('pay', M, on(some('every', 'night'))), { t: 'clause', v: 'be', s: M, pred: { t: 'adj', id: 'thin', degree: 'more' }, tense: 'timeless' }));
  m.say(ever('borrow', M, 'again', when(ever('pay', M, c('thing', { count: 'every' })))));
  return 'The debt of the moon';
};

const laughter: Tale<'sack'> = (m, e, t) => {
  const { ch } = m.lore;
  const T = placed(m, e.settlement);
  const K = ruler(m, e.by < 0 ? undefined : ch.reignAt(e.by, e.year)?.person, e.settlement);
  const king = the(K.sex === 'f' ? 'queen' : 'king');
  const G = named(m.lore.god(m.lore.patron(e.settlement).deity.id));
  const flaw = way(m, 'flaw').pick([was(the('messenger'), 'lame'), was(the('messenger'), 'old'), did('have', the('messenger'), some(1, 'sandal'))]);
  const [gift, light] = [way(m, 'gift').pick([c('water'), c('bread'), a('seat')]), way(m, 'light').pick<ConceptId>(['lamp', 'bed', 'staff'])];
  m.say(did('have', T.np, some(7, 'gate')));
  if (T.how) m.from(e, T.how);
  m.say(did('come', a('messenger'), ...(e.by >= 0 ? [from(stateName(e.by))] : [])), flaw);
  m.say(did('laugh', thepl('child')), did('laugh', thepl('guard')), did('laugh', the('king')));
  const war = m.lore.h.events.find((x) => x.t === 'war' && x.war === e.war);
  m.say(did('to-count', the('messenger'), thepl('man', rel(did('laugh', gap()))))).from(war, war ? `${m.fact(war)} The story knows of no other reason than an insult.` : '');
  m.say(both(did('return', the('messenger'), to(K.np)), did('say', him, the('number'))));
  if (K.how) m.from(e, K.how);
  m.say(did('send', king, some(1, 'man'), for_(some('every', 'mouth'))), did('stand', they, before(the('wall')), during(some(7, 'month'))), did('laugh', they, on(some('every', 'evening'))));
  m.say(did('hear', G, they), both(did('take', G, of(light, he(m.lore.patron(e.settlement)))), did('go-out', G, through(the('gate')))));
  m.say(did('burn-down', king, the('town'))).from(e, `${m.fact(e)}${e.burned ? '' : ' It was plundered, not burned.'}`);
  m.say(did('laugh', some(1, 'woman'), not), did('give', she, gift, r(the('messenger'))));
  m.say(did('to-lead', the('messenger'), she, through(the('gate'))));
  if (m.lore.root(ch.peopleOf(e.settlement, e.year - 1)) === m.lore.root(m.teller)) m.say(is(we, of('child', she, { num: 'pl' }))).from(e, 'Those who got away were many, and they were not saved because they had been polite. But the narrators are indeed their descendants.');
  else m.say(do_('give', gift, r(c('messenger', { count: 'every' }))));
  void t;
  return `Why ${m.call(T.np)} was burned down`;
};

const hat: Tale<'founding'> = (m, e, t) => {
  const F = e.person >= 0 ? ruler(m, e.person, e.settlement).np : a('man');
  const name = e.person >= 0 && m.years < 420 ? named(m.lore.great(e.person)) : the(e.person >= 0 && m.lore.h.persons[e.person]!.sex === 'f' ? 'queen' : e.person >= 0 ? 'king' : 'man');
  const G = lordOf(m, t, 'fire', 'trade', 'sky');
  const it_ = way(m, 'hat').pick<ConceptId>(['hat', 'cloak', 'tent', 'veil']);
  m.say(did('come', F, along(some(40, 'man')), ...(e.mother >= 0 ? [from(townName(e.mother))] : []))).from(e, `${m.fact(e)} That was ${m.years} years before.`);
  talk(m, asked_(name, G), { ...will('build', I, a('town')), mood: 'q', ask: 'where' });
  m.say(did('be-silent', G), did('take', the('wind'), his(it_)));
  m.say(did('pursue', name, the(it_)), did('pursue', some(40, 'man', { def: true }), name), did('pursue', the('dog'), some(40, 'man', { def: true })));
  m.say(did('to-fly', the(it_), over(a('field', { adj: ['good'] }))), did('look', name, the('field'), not));
  m.say(did('fall', the(it_), at(a('hill')), on(the('evening'))), did('have', the('hill'), some('many', 'thorn')));
  talk(m, says(thepl('man')), is(this1('place'), 'bad'));
  talk(m, says(name), is(this_, my(it_)));
  m.say(did('build', name, the('gate'), over(the(it_))));
  m.say(is(the('gate', { of: townName(e.settlement) }), 'crooked'), ever('hold', everyone, his(it_ === 'tent' ? 'hat' : it_), under(the('gate'))));
  return `Why ${m.town(e.settlement)} stands where it stands`;
};

const heel: Tale<'quake'> = (m, e, t) => {
  const town = e.settlements.includes(t.town) ? t.town : e.settlements[0]!;
  const K = ruler(m, rulerOf(m, town, e.year), town);
  const T = placed(m, town);
  const giant = the('giant');
  const [ore, part] = [way(m, 'ore').pick<ConceptId>(['copper', 'gold', 'silver', 'tin']), way(m, 'part').pick<ConceptId>(['heel', 'nose', 'heel', 'knee'])];
  m.say(did('sleep', a('giant'), under(the('land', { of: T.np }))), did('know', nobody, it));
  if (T.how) m.from(e, T.how);
  m.say(did('want', K.np, c(ore)), did('dig', thepl('smith'), during(some(3, 'year'))));
  if (K.how) m.from(e, K.how);
  m.say(did('find', they, a('stone'), under(the('mountain')), on(some(1, 'evening'))));
  talk(m, says(some(1, 'smith')), is(the('stone'), 'warm'));
  talk(m, says(the(K.sex === 'f' ? 'queen' : 'king')), do_('strike', it));
  m.say(was(this_, the(part, { of: giant })));
  m.say(did('turn', giant, like(a('man', rel(does('sleep', gap()))))), did('fall', thepl('wall'))).from(e, m.fact(e));
  m.say(did('wake', giant, not));
  m.say(ever('sing', thepl('smith'), when(ever('dig', they))), is(this_, the('song', { of: a('mother') })), may('sleep', giant));
  return `The ${part} of the giant`;
};

const list: Tale<'plague'> = (m, e, t) => {
  const town = e.settlements.includes(t.town) ? t.town : e.settlements[0]!;
  const D = c('death');
  const mother = the('mother');
  const T = placed(m, town);
  const call = way(m, 'called').pick<ConceptId>(['dog', 'onion', 'mouse', 'sherd']);
  m.say(is(D, a('scribe')), ever('have', D, a('list')), ever('go', some('every', 'man', { rel: does('stand', gap(), at(the('list'))) }), with_(him)));
  m.say(did('come', D, to(T.np), at(the('rain')))).from(e, `${m.fact(e)} ${T.how}`.trim());
  m.say(did('wash', the('rain'), the('list')), did('stay', some('no', 'name')));
  m.say(did('stand', D, before(some('every', 'door'))));
  talk(m, asked_(D), what(your('name')));
  m.say(did('say', everyone, his('name')), both(did('write', D, the('name')), did('die', the('man'))));
  m.say(did('have', some(1, 'mother'), a('son')));
  talk(m, asked_(D), what(of('name', your('son'))));
  talk(m, says(mother), item(c(call)));
  talk(m, says(D), is(this_, a('name'), not));
  talk(m, asked_(D), what(your('name')));
  m.say(did('have', mother, some(1, 'name'), 'only'));
  m.say(did('have', the('son'), some(40, 'grandchild')), ever('call', we, of('child', we, { num: 'pl' }), as(pl(call)), when(ever('come', the('plague')))));
  return 'The list of death';
};

const jar: Tale<'accession'> = (m, e, t) => {
  const K = ruler(m, e.person, t.town);
  const boy = the(K.sex === 'f' ? 'girl' : 'boy');
  const x = he({ sex: K.sex });
  const scribe = the('scribe');
  const fill = c(way(m, 'fill').pick<ConceptId>(['oil', 'honey', 'wine']));
  m.say(did('have', the('king', { of: townName(t.town) }), some(39, 'jar', { of: fill })));
  m.say(did('give-birth', a('slave-woman'), a(K.sex === 'f' ? 'daughter' : 'son')), did('to-hide', she, the('child'), at(a('jar', { adj: ['empty'] }))));
  m.say(both(did('come', scribe), did('to-count', scribe, thepl('jar'))), did('weep', some(1, 'jar')));
  talk(m, did('write', scribe, 'thus'), item(some(40, 'jar', { of: fill })), does('weep', some(1, 'jar')));
  m.say(ever('feed', the('king'), c('thing', { count: 'every', rel: does('stand', gap(), at(the('list'))) })));
  m.say(did('grow', boy), both(did('to-count', boy, thepl('jar')), did('to-count', x, thepl('man', { of: the('king') }))), did('have', the('king'), some('few', 'man')));
  m.say(did('sit', boy, at(the('throne')))).from(e, `${m.fact(e)} Where ${m.person(e.person)} came from is not recorded, and somebody has thought about it.`);
  talk(m, did('ask', thepl('man', { of: the('king') }), 'thus'), { t: 'clause', v: 'be', s: you, tense: 'pres', mood: 'q', ask: 'who' });
  talk(m, did('answer', boy, 'thus'), does('stand', I, at(the('list'))));
  m.say(was(this_, K.np));
  if (K.how) m.from(e, K.how);
  m.say(did('give', x, a('field'), r(scribe)), ever('hear', some('every', 'scribe'), thepl('jar'), ere(ever('to-count', him, they))));
  return 'The fortieth jar';
};

const smith: Tale<'eruption'> = (m, e, t) => {
  const town = e.settlements.includes(t.town) ? t.town : e.settlements[0]!;
  const G = lordOf(m, t, 'craft', 'fire', 'earth');
  const K = ruler(m, rulerOf(m, town, e.year), town);
  const king = the(K.sex === 'f' ? 'queen' : 'king');
  const peak = m.lore.features(e.cell, 80, ['volcano', 'peak', 'range'])[0];
  const M = peak && m.years < 1200 ? named({ t: 'landmark', id: peak.id }) : the('mountain');
  const god = the('god');
  const work = way(m, 'work').pick<ConceptId>(['sword', 'crown', 'axe']);
  m.say(ever('dwell', G, at(M)), is(he({ sex: 'm' }), the('smith', { of: thepl('god') })));
  m.say(did('want', K.np, a(work)), did('forge', god, the(work), during(some(3, 'year'))));
  if (K.how) m.from(e, K.how);
  m.say(did('take', king, the(work)));
  talk(m, says(king), will('pay', I, 'tomorrow'));
  m.say(did('wait', god, before(of('door', king)), during(some(40, 'day'))), did('know', thepl('guard'), him, not), was(his('face'), 'black'));
  m.say(both(did('go', god, to(his('house'))), did('open', him, the('door', { of: the('workshop') }))));
  m.say(did('go-out', the('fire')), did('fall', c('ash'), during(some(3, 'day'))), did('see', nobody, the('sun'))).from(e, m.fact(e));
  m.say(did('send', king, c('silver')), did('melt', the('silver'), at(the('road'))));
  m.say(ever('pay', everyone, the('smith'), ere(ever('eat', him))));
  return 'The smith who was not paid';
};

const door: Tale<'cult'> = (m, e) => {
  const A = named(m.lore.god(e.deity));
  const B = named(m.lore.god(e.identifiedWith as number));
  const T = placed(m, e.settlement);
  m.say(did('dwell', B, at(T.np)), did('come', A, from(the('land', { of: named({ t: 'people', id: e.from }) })))).from(e, `${m.fact(e)} Since then ${m.call(A)} and ${m.call(B)} are taken for one. ${T.how}`.trim());
  m.say(did('have', the('temple'), some(1, 'door')), did('stand', A, 'outside'), did('stand', B, 'inside'));
  talk(m, says(A), will('enter', I));
  talk(m, says(B), will('go-out', I));
  m.say(did('wait', nobody), did('stand', they, at(the('door')), during(some(7, 'year'))));
  m.say(did('bring', thepl('person'), some(1, 'cake')), did('eat', they, it, 'together'));
  m.say(did('look', the('priest'), on(some(1, 'morning'))), did('stand', some(1, 'god'), at(the('door'))));
  talk(m, asked_(the('priest')), { t: 'clause', v: 'be', s: you, tense: 'pres', mood: 'q', ask: 'who' });
  m.say(did('say', the('god'), some(2, 'name')));
  m.say(ever('eat', him, thepl('cake', { of: some(2, 'god') }), 'still'));
  return `The door between ${m.call(A)} and ${m.call(B)}`;
};

/** Which story grows on which kind of event. */
const PLOTS: { [K in HEvent['t']]?: Tale<K> } = { famine: sandal, flood: guest, eclipse: debt, sack: laughter, founding: hat, quake: heel, plague: list, accession: jar, eruption: smith, cult: door };
type Plot = keyof typeof PLOTS;

/** What an event must have been like to be told for centuries, 0 if nobody would. */
function weight(lore: Lore, e: HEvent, town: SettlementId): number {
  switch (e.t) {
    case 'famine':
      return e.severity > 0.15 && e.cells.includes(lore.cell(town)) ? e.severity : 0;
    case 'flood':
    case 'quake':
    case 'plague':
    case 'eruption':
      return e.settlements.includes(town) ? 0.3 + e.severity : 0;
    case 'eclipse':
      return e.kind === 'solar' && e.magnitude > 0.8 && e.settlements.includes(town) ? 0.5 * e.magnitude : 0;
    case 'sack':
      return e.settlement === town ? (e.burned ? 1 : 0.4) : e.burned && lore.ch.populationOf(e.settlement, e.year - 1) > 1500 && lore.ch.km(lore.cell(town), lore.cell(e.settlement)) < 350 ? 0.7 : 0;
    case 'founding':
      return e.settlement === town ? 0.7 : 0;
    case 'accession':
      return e.how === 'usurped' && lore.ch.capitalOf(e.polity, e.year) === town ? 0.6 : 0;
    case 'cult':
      return e.settlement === town && e.identifiedWith >= 0 && e.identifiedWith !== e.deity ? 0.8 : 0;
    default:
      return 0;
  }
}

/** A story as it was first written down in a town, about something that had happened to it. */
interface Telling {
  town: SettlementId;
  key: string;
  plot: Plot;
  event: EventId;
  year: number;
  day: number;
}

const SPAN = 250;
const known = new WeakMap<Lore, Map<SettlementId, readonly Telling[]>>();

/** The stories a town can call its own. They depend on nothing but the town and its past, so that others can borrow them. */
function tellings(d: Desk, town: SettlementId): readonly Telling[] {
  const { lore } = d;
  const { ch } = lore;
  let all = known.get(lore);
  if (!all) known.set(lore, (all = new Map()));
  const done = all.get(town);
  if (done) return done;
  const out: Telling[] = [];
  all.set(town, out);
  const spans = lore.spans(town);
  if (spans.length === 0) return out;
  const own = [...ch.eventsOfTown(town), ...lore.dearths(), ...lore.ashes().filter((e) => e.settlement !== town), ...[...new Set(ch.town(town).rule.map((x) => x.polity))].filter((p) => p >= 0).flatMap((p) => ch.eventsOfState(p).filter((e) => e.t === 'accession'))];
  const worth = own.map((e) => ({ e, w: weight(lore, e, town) })).filter((x) => x.w > 0);
  const told = new Set<Plot>();
  for (let block = Math.floor(spans[0]!.from / SPAN); block * SPAN < lore.h.options.endYear; block++) {
    const rng = lore.rng.fork('myth', town, block);
    const year = block * SPAN + rng.int(SPAN);
    if (!ch.inhabited(town, year) || !d.allows('myth', year, town) || !rng.fork('told').chance(0.6 * learning(lore, town, year))) continue;
    const old = worth.filter((x) => !told.has(x.e.t as Plot) && x.e.year < year - 120 && x.e.year > year - 900);
    if (old.length === 0) continue;
    const plots = [...new Set(old.map((x) => x.e.t as Plot))].sort();
    // The sun is darkened often, and there is only one thing to say about it.
    const plot = rng.fork('plot').pickWeighted(plots, (x) => (x === 'eclipse' ? 0.3 : 1))!;
    const best = old.filter((x) => x.e.t === plot).sort((a_, b) => b.w - a_.w || a_.e.id - b.e.id)[0]!;
    told.add(plot);
    out.push({ town, key: `myth/${plot}`, plot, event: best.e.id, year, day: rng.fork('day').int(lore.yearDays) });
  }
  return out;
}

function myth(p: Page, s: Scene, x: Telling): void {
  const e = s.lore.ch.event(x.event);
  // Who counts the years as they were counted then can still give the day.
  const date = (year: number, day: number): NP[] => {
    if (s.lore.ch.stateOf(s.town, year) !== s.polity || !s.lore.spans(s.town).some((k) => k.from <= year && year < k.to)) return [];
    const y = s.f.yearNP(year);
    return [s.f.dayNP(year, day), ...(y ? [y] : [])];
  };
  const m = new Memory(s.lore, s, s.rng, x.year - e.year, s.comm, p);
  p.title = (PLOTS[x.plot] as Tale<Plot>)(m, e as never, { town: s.town, gods: s.gods, date });
  for (const k of m.motifs) p.claims.push({ utt: k.utt, about: 'event', honesty: 'legend', truth: k.changed, event: k.event });
}

export function myths(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const own = tellings(d, town);
  /** The language of the old books, or what the palace spoke when the story was new. */
  const tongue = (x: Telling): { comm: number; asOf?: number } => (lore.rng.fork('oldtongue', x.town, x.key).chance(0.4) ? lore.classical(d.tradition(x.year, x.town), x.year) : undefined) ?? { comm: d.chancery(x.year, x.town) };
  const copy = (key: string, year: number, x: Telling, place: Note['place']): void => {
    const t = tongue(x);
    d.add({ key, genre: 'myth', year, day: d.rng('mythday', key).int(lore.yearDays), place, copy: { at: x.town, key: x.key }, model: { at: x.town, year: x.year, day: x.day }, comm: t.comm, asOf: t.asOf ?? x.year, events: [x.event], care: place === 'school' ? 0.35 : 0.65, write: (p, s) => myth(p, s, x) });
  };
  for (const x of own) d.add({ key: x.key, genre: 'myth', year: x.year, day: x.day, place: 'temple', ...tongue(x), events: [x.event], write: (p, s) => myth(p, s, x) });

  for (let block = Math.floor((d.spans[0]?.from ?? Infinity) / SPAN); block * SPAN < lore.h.options.endYear; block++) {
    const rng = d.rng('mythcopy', block);
    const year = block * SPAN + rng.int(SPAN);
    if (!ch.inhabited(town, year) || !d.allows('myth', year)) continue;
    const eager = learning(lore, town, year);
    // Pupils copy what the temple has.
    const mine = own.filter((x) => x.year < year - 15);
    if (mine.length > 0 && rng.fork('pupil').chance(0.45 * eager)) copy(`mythcopy${block}`, year, rng.fork('which').pick(mine), 'school');
    // A good story is asked for by letter in the next town that reads the same signs.
    if (!rng.fork('lent').chance(0.35 * eager)) continue;
    const letters = d.tradition(year);
    const near = lore.h.settlements
      .filter((t) => t.id !== town && t.founded < year && ch.km(lore.cell(t.id), lore.cell(town)) < 600)
      .flatMap((t) => tellings(d, t.id))
      .filter((x) => x.year < year - 30 && !own.some((y) => y.plot === x.plot) && d.tradition(x.year, x.town) === letters);
    if (near.length > 0) copy(`mythlent${block}`, year, rng.fork('whose').pick(near), 'temple');
  }
}

// -- Any event, after any time ----------------------------------------------------------------------------------------

/** Takes a plain account at its word and lets it lie: names go, numbers become round, dates are lost, and one king is like another. */
class Weather {
  /** What was lost, for the notes. */
  readonly lost: string[] = [];
  private readonly m: Memory;
  private readonly met = new Set<string>();
  private readonly rulers = new Map<'f' | 'm', PersonId>();

  constructor(m: Memory) {
    this.m = m;
  }

  private once(key: string, first: () => { np: NP; how: string }, again: NP): NP {
    if (this.met.has(key)) return again;
    this.met.add(key);
    const x = first();
    if (x.how) this.lost.push(x.how);
    return x.np;
  }

  private person(id: PersonId): NP {
    const { m } = this;
    const { sex } = m.lore.h.persons[id]!;
    const again = the(sex === 'f' ? 'queen' : 'king');
    const one = this.rulers.get(sex);
    if (one === undefined) this.rulers.set(sex, id);
    else if (one !== id && !this.met.has(`p${id}`)) {
      this.met.add(`p${id}`);
      this.lost.push(`${m.person(one)} and ${m.person(id)} have become one ${sex === 'f' ? 'queen' : 'king'}.`);
    }
    return this.once(`p${one ?? id}`, () => ruler(m, id, 0), again);
  }

  private name(x: NP): NP {
    const { m } = this;
    if (x.head.t !== 'name') return x;
    const { ref } = x.head;
    switch (ref.t) {
      case 'person':
        return this.person(ref.id);
      case 'settlement':
        return this.once(`t${ref.id}`, () => placed(m, ref.id), the('town'));
      case 'people':
        return this.once(`c${ref.id}`, () => (m.years < 900 ? { np: x, how: '' } : wornPeople(m, ref.id)), thepl('stranger'));
      case 'polity':
        return this.once(`s${ref.id}`, () => (m.years < 900 ? { np: x, how: '' } : { np: a('kingdom'), how: `The kingdom was ${m.call(x)}.` }), the('kingdom'));
      case 'deity':
        return m.years < 1200 ? x : titles(m.lore.god(ref.id), m.rng.fork('title', ref.id), 1)[0]!;
      case 'landmark':
        return m.years < 1200 ? x : the(GROUND[m.lore.planet.landmarks[ref.id]!.kind] ?? 'land');
      default:
        return a('man');
    }
  }

  wear<T>(x: T): T {
    if (Array.isArray(x)) return x.map((y) => this.wear(y as unknown)) as T;
    if (x === null || typeof x !== 'object') return x;
    const o = x as Record<string, unknown>;
    if (o['t'] === 'np') {
      const np = x as unknown as NP;
      if (np.head.t === 'name') return this.name(np) as T;
      const out: NP = { ...np };
      if (typeof out.count === 'number' && out.count > 2) out.count = worn(out.count);
      if (out.of) out.of = this.wear(out.of);
      if (out.rel) out.rel = this.wear(out.rel);
      if (out.and) out.and = this.wear(out.and);
      delete out.appos;
      return out as T;
    }
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'obl' ? this.wear((v as Oblique[]).filter((y) => y.role !== 'in-time')) : this.wear(v)])) as T;
  }
}

/** The plain way: what happened, one thing after the other, and a place one can point at. */
function plainly(m: Memory, chain: readonly HEvent[], at_: SettlementId | undefined): string {
  const w = new Weather(m);
  let angry = false;
  m.say({ t: 'clause', v: 'be', s: this_, tense: 'past', adv: ['long-ago'] });
  for (const e of chain) {
    const told = tale(m.lore, e, { rng: m.lore.rng.fork('tell', e.id) });
    if (!told) continue;
    m.say(...told.map((c_) => w.wear(c_)));
    m.from(e, [m.fact(e), ...w.lost.splice(0)].join(' '));
    // Nobody goes to war for the reasons in the chronicle.
    if (e.t === 'war' && !angry) {
      angry = true;
      m.say(m.rng.fork('insult').pick([did('laugh', some(1, 'man'), about(of('beard', the('king')))), did('forget', some(1, 'man'), the('name', { of: the('king') })), did('steal', some(1, 'man'), of('goose', the('king')))])).from(e, `The chronicle gives another reason: ${REASON[e.why]}.`);
    } else if (e.t === 'famine') m.say(was(a('god'), 'angry')).from(e, `The hunger came from ${e.because === 'war' ? 'a war' : e.because === 'locusts' ? 'locusts' : e.because === 'drought' ? 'a drought' : `a${e.because === 'eruption' ? 'n' : ''} ${e.because}`}. No god is recorded.`);
  }
  if (at_ !== undefined && !m.lore.ch.inhabited(at_, m.lore.h.options.endYear)) m.say(ever('stand', the('hill'), 'still', 'there'), ever('to-plough', nobody, it));
  else m.say(ever('say', thepl('old-man'), it));
  return 'What the old people say';
}

/**
 * What becomes of an event when it is told for `years` without writing: names fall away or turn into what they meant, numbers
 * into three, seven and forty, and there is a reason in the end why something is as it is.
 */
export function legendOf(planet: Planet, h: History, id: EventId, years = 2100, names: Names = plainNames(planet, h)): Legend {
  const lore = new Lore(planet, h);
  const { ch } = lore;
  const e = ch.event(id);
  const town = ch.placesOf(e).map((cell) => h.settlements.find((t) => t.cell === cell && t.founded <= e.year)).find((t) => t)?.id ?? ('settlement' in e && e.settlement >= 0 ? (e.settlement as SettlementId) : undefined);
  const teller = town === undefined ? h.last : ch.peopleOf(town, e.year);
  const m = new Memory(lore, wordsOf(lore, names), lore.rng.fork('legend', id, years), years, teller < 0 ? h.last : teller);
  // After so long there are no gods in it any more, only people with jars and brooms.
  const folk = years >= 1500 ? eveningOf(m, e) : undefined;
  if (folk) return folk;
  const plot = PLOTS[e.t as Plot] as Tale<Plot> | undefined;
  if (plot && town !== undefined && (e.t !== 'cult' || (e.identifiedWith >= 0 && e.identifiedWith !== e.deity))) return m.done(plot(m, e as never, { town, gods: lore.gods(m.teller, e.year) }));
  const chain = [...ch.causesOf(id, 3)].map((x) => (typeof x === 'number' ? ch.event(x) : x)).filter((x) => x.id !== id);
  return m.done(plainly(m, [...chain.sort((p, q) => p.year - q.year || p.id - q.id).slice(-4), e], town));
}
