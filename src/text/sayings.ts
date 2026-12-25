/**
 * What everybody says. Sayings belong to nobody and are older than the people who use them, so a people and its daughters share
 * one stock in one order: whoever finds the same twelve lines in two towns has two witnesses, or two scripts, for one text.
 */
import type { CommId } from '../history/types.ts';
import type { Economy } from './economy.ts';
import type { Line } from './letters.ts';
import type { Lore } from './lore.ts';
import type { Clause, ConceptId, NP, Oblique } from './say.ts';
import {
  I, a, about, against, along, always, asks, at, before, behind, both, by, c, can, did, do_, doing, dont, during, ever, for_, from, gap, gets, has, he, if_, is, it, like, my, not, of, on, our, pl, r, rel, some, that, the, the_, thepl, they, this_, to, until,
  was, we, when, who, will, with_, without, you, your,
} from './say.ts';

export interface Saying {
  say(): Line[];
  /** Where nobody knows this thing, nobody says it. */
  need?: ConceptId;
}

const S = (say: () => Line[], need?: ConceptId): Saying => ({ say, ...(need ? { need } : {}) });
const him = he({ sex: 'm' });
const his = (id: ConceptId, x: Partial<NP> = {}): NP => of(id, him, x);
const nobody = some('no', 'person');
const everyone = some('every', 'man');
const that_: NP = { ...it, dem: 'that' };
const better = (x: NP, than: NP, ...where: Oblique[]): Clause => ({ t: 'clause', v: 'be', s: x, pred: { t: 'adj', id: 'good', degree: 'more' }, tense: 'timeless', obl: [like(than), ...where] });
const EVERYTHING = pl('thing', { count: 'all' });
const worse = (x: NP): Clause => ({ t: 'clause', v: 'be', s: x, pred: { t: 'adj', id: 'bad', degree: 'more' }, tense: 'past' });

const SAYINGS: readonly Saying[] = [
  // Beasts, who have nothing to hide.
  S(() => [ever('to-count', the('ox'), thepl('furrow'), not)], 'ox'),
  S(() => [ever('to-love', the('sheep'), the('shepherd')), ever('to-love', the('shepherd'), c('meat'))], 'sheep'),
  S(() => [always(the('ox', rel(ever('borrow', you, gap()))), 'tired', 'always')], 'ox'),
  S(() => [ever('say', the('wolf', { adj: ['old'] }), that(is(it, a('dog'))))]),
  S(() => [ever('think', the('goat', rel(ever('stand', gap(), at(the('roof'))))), that(is(it, a('god'))))], 'goat'),
  S(() => [ever('praise', the('bird', rel(ever('sit', gap(), at(the('trap'))))), the('grain'))]),
  S(() => [ever('have', a('lion', { adj: ['dead'] }), some('many', 'hunter'))]),
  S(() => [ever('dwell', the('mouse'), at(the('palace')), 'also')]),
  S(() => [always(the('scorpion'), 'small', 'also')]),
  S(() => [ever('praise', the('bee'), of('honey', it), not)]),
  S(() => [always(the('mouse'), at(the('road')), 'already', when(ever('burn', the('granary'))))]),
  S(() => [ever('give', you, c('bread'), to(a('dog'))), ever('remember', the('dog'), it), ever('give', you, c('bread'), to(your('brother'))), ever('remember', you, it)]),
  S(() => [ever('greet', him, the('ox'), before(his('wife'))), has('borrow', him, the('ox'))], 'ox'),

  // The house, and the houses beside it.
  S(() => [did('build', our('father'), a('house')), did('build', we, a('wall'), at(it))]),
  S(() => [always(some(1, 'son'), a('joy')), always(some(2, 'son'), a('lawsuit'))]),
  S(() => [ever('take', the('daughter'), the('dowry')), ever('take', the('son'), thepl('debt'))]),
  S(() => [ever('have', a('town', { adj: ['small'] }), pl('ear', { adj: ['big'] }))]),
  S(() => [ever('have', c('silver'), some('many', 'cousin'))], 'silver'),
  S(() => [ever('to-count', the('guest'), thepl('day')), ever('to-count', we, the('bread'))]),
  S(() => [always(the('guest'), a('king'), on(the('day', { ord: 1 }))), always(he({ sex: 'm' }), a('debt'), on(the('day', { ord: 3 })))]),
  S(() => [both(always(his('gate'), 'big'), always(his('broth'), 'thin'))]),
  S(() => [ever('hear', the('mother'), the('child', rel(ever('be-silent', gap()))))]),
  S(() => [always(the('roof'), 'good', until(ever('to-rain', undefined)))]),
  S(() => [do_('bury', your('father'), 'rightly'), doing('look', your('son'), you)]),
  S(() => [did('take', thepl('thief'), EVERYTHING, from(my('house'))), did('leave', they, the('broom'))]),
  S(() => [ever('have', of('house', the('thief')), some(3, 'bolt'))]),
  S(() => [did('dig', my('enemy'), a('pit'), for_(I)), did('to-rain', undefined), ever('have', I, a('well'), 'now')]),
  S(() => [both(ever('wash', him, his('hand', { num: 'pl' })), ever('sell', him, the('water')))]),
  S(() => [always(nobody, a('stranger'), at(the('well')))]),
  S(() => [do_('eat', along(your('enemy'))), do_('sleep', at(your('house')))]),
  S(() => [ever('ask', the('child'), asks('why', ever('shine', the('moon')))), ever('ask', the('old-man'), asks('where', { t: 'clause', v: 'be', s: his('sandal', { num: 'pl' }), tense: 'pres' }))]),
  S(() => [ever('know', the('widow'), the('price', { of: c('bread') }))]),
  S(() => [did('lose', I, my('donkey')), was(that_, 'bad'), did('find', my('brother'), it), worse(that_)], 'donkey'),
  S(() => [did('take', the('fire'), the('roof')), did('take', the('water'), the('wall')), did('take', the('neighbour'), the('door'))]),
  S(() => [both(do_('to-love', your('brother')), do_('to-count', your('jar', { num: 'pl' })))]),

  // Work and the market.
  S(() => [ever('drink', the('potter'), from(a('sherd')))]),
  S(() => [ever('cough', the('physician'), 'also')]),
  S(() => [ever('praise', everyone, the('wall')), ever('ask', nobody, r(the('brick')))]),
  S(() => [ever('greet', nobody, the('bridge'))]),
  S(() => [did('buy', him, a('net')), ever('seek', him, a('river'), 'now')]),
  S(() => [both(did('sow', him, c('salt')), did('request', him, c('rain'), from(thepl('god'))))]),
  S(() => [always(a('debt'), a('lamb'), on(c('springtime'))), always(it, a('bull'), on(c('autumn')))]),
  S(() => [ever('sleep', c('interest'), not), ever('eat', it, along(the('family')))], 'silver'),
  S(() => [both(did('ask', him, r(the('man', { adj: ['blind'] })), about(the('road'))), did('ask', him, r(the('merchant')), about(the('price'))))]),
  S(() => [ever('come', the('worker', { adj: ['good'] }), 'tomorrow', 'always')]),
  S(() => [always(some('every', 'farmer'), 'wise', when(always(the('harvest'), 'good')))]),
  S(() => [ever('find', the('mouse'), the('grain', rel(ever('leave', the('tax'), gap()))))]),
  S(() => [ever('ask', the('grain'), not, asks('who', ever('own', it, the('field'))))]),
  S(() => [gets('praise', the('well'), on(the('summer')))]),
  S(() => [ever('to-plant', the('old-man'), a('tree')), ever('ask', him, not, about(the('shadow')))]),
  S(() => [ever('have', the('wind'), some('no', 'master')), ever('have', the('sail'), some(1, 'master'))]),
  S(() => [ever('buy', the('merchant'), with_(the('weight', { adj: ['big'] }))), ever('sell', him, with_(the('weight', { adj: ['small'] })))]),
  S(() => [ever('drink', the('man', { adj: ['first'] }), c('water')), ever('drink', the('man', { adj: ['last'] }), c('mud'))]),
  S(() => [ever('rest', the('slave', { of: some(2, 'master') })), ever('think', some('every', 'master'), that(ever('to-work', him, for_(the('master', { count: 'other' })))))]),
  S(() => [both(ever('to-guard', him, the('gate'), against(the('lion'))), always(the('worm'), at(the('grain'))))]),

  // Kings, judges, gods.
  S(() => [ever('know', the('king'), asks('why', ever('march', we))), ever('know', the('soldier'), asks('where', ever('sleep', we)))]),
  S(() => [ever('have', the('king'), a('arm', { adj: ['long'] })), always(his('ear'), 'deaf')]),
  S(() => [always(some('every', 'king'), of('son', a('god'))), has('ask', nobody, r(the('god')))]),
  S(() => [do_('to-hide', your('ox'), when(ever('speak', the('king'), about(c('peace')))))], 'ox'),
  S(() => [did('go', him, to(the('judge')), along(a('sheep'))), did('return', him, along(c('justice')), without(the('sheep')))], 'sheep'),
  S(() => [ever('agree', some(2, 'neighbour')), always(the('neighbour', { ord: 3 }), 'guilty')]),
  S(() => [ever('eat', the('god'), the('smell')), ever('eat', the('priest'), the('ox'))], 'ox'),
  S(() => [dont('praise', the('war'), before(a('widow')))]),
  S(() => [always(everyone, a('hero'), on(c('noon')))]),
  S(() => [always(a('seal'), c('bread'), not)]),
  S(() => [ever('pay', the_('dead'), not), do_('ask', r(the('son')))]),
  S(() => [ever('dwell', the('god'), at(the('mountain'))), ever('dwell', the('tax'), at(the('gate')))]),
  S(() => [ever('have', a('gift'), a('shadow', { adj: ['long'] }))]),
  S(() => [ever('swear', him, by(some(7, 'god'))), ever('need', the('truth'), some(1, 'god'))]),
  S(() => [ever('look', the('king'), thepl('star')), ever('look', the('farmer'), thepl('cloud'))]),
  S(() => [always(the('shadow'), a('house'), for_(the('beggar')))]),
  S(() => [ever('remember', the('song'), the('king')), who('remember', 'pres', the('singer'))]),

  // Words, and what they are worth.
  S(() => [gets('heal', a('wound')), gets('copy', a('word'))]),
  S(() => [ever('have', a('letter'), some('no', 'face')), do_('look', the('messenger'))]),
  S(() => [ever('know', the('pen'), some('no', 'drought'))]),
  S(() => [ever('walk', the('truth')), ever('ride', the('lie'))], 'horse'),
  S(() => [did('come', c('wisdom'), to(my('house'))), was(I, at(the('market')))]),
  S(() => [ever('know', the('man', { adj: ['drunk'] }), the('road')), ever('know', the('road'), him, not)]),
  S(() => [always(everyone, a('judge'), when(always(some(3, 'cup'), 'empty')))]),
  S(() => [ever('give', c('beer'), a('crown'), r(him), on(the('evening'))), ever('seek', him, his('sandal', { num: 'pl' }), on(the('morning')))], 'beer'),
  S(() => [both(ever('have', him, some('no', 'tooth', { num: 'pl' })), ever('despise', him, c('meat')))]),
  S(() => [better(a('rope'), a('prayer'), at(the('well')))]),
  S(() => [dont('to-quarrel', with_(a('mountain'))), can(the('mountain'), 'wait')]),
  S(() => [ever('come', the('moon'), 'often', not), ever('strike', nobody, it)]),
  S(() => [ever('ask', c('hunger'), not, asks('who', did('bake', it, the('bread'))))]),
];

const she = he({ sex: 'f' });

/** What a father says to his son, in the hope of being heard. */
const COUNSELS: readonly Saying[] = [
  S(() => [dont('lend', the('ox'), to(a('man', rel(ever('laugh', gap(), 'always')))))], 'ox'),
  S(() => [dont('buy', a('donkey'), on(the('night')))], 'donkey'),
  S(() => [dont('to-seal', a('thing', rel(has('read', you, gap(), not))))]),
  S(() => [dont('walk', before(the('king'))), dont('walk', behind(the('mule')))], 'mule'),
  S(() => [do_('to-count', the('silver')), do_('thank', him, 'afterwards')], 'silver'),
  S(() => [dont('build', a('house'), at(the('river'))), will('return', the('river'))]),
  S(() => [do_('give', c('bread'), to(the('stranger'))), always(you, a('stranger'), at(his('gate')))]),
  S(() => [dont('request', EVERYTHING, from(thepl('god'))), will('give', they, r(you), they)]),
  S(() => [dont('write', a('letter'), when(is(you, 'angry')))]),
  S(() => [do_('to-hide', some(1, 'jar', { of: c('grain') })), dont('say', asks('where', { t: 'clause', v: 'be', s: it, tense: 'pres' }))]),
  S(() => [dont('to-judge', a('man'), when(is(you, 'hungry')))]),
  S(() => [dont('trust', a('man', rel(ever('agree', gap(), 'always'))))]),
  S(() => [do_('buy', c('horse', { count: 'other', num: 'sg' }), if_(ever('praise', some(2, 'man'), some(1, 'horse'))))], 'horse'),
  S(() => [do_('pay', of('wage', she), r(the('midwife')), 'at-once'), do_('pay', his('wage'), r(the('physician')), 'afterwards')]),
  S(() => [dont('to-lie', at(the('market'))), ever('buy', thepl('god'), 'there', 'also')]),
  S(() => [do_('marry', of('daughter', the('neighbour'))), has('hear', you, of('voice', she), 'already')]),
  S(() => [dont('strike', the('slave', rel(ever('cook', gap(), the('meal')))))]),
  S(() => [do_('learn', c('writing')), { t: 'clause', v: 'be', s: the('pen'), pred: { t: 'adj', id: 'lightweight', degree: 'more' }, tense: 'timeless', obl: [like(the('hoe'))] }]),
];

/** How counsels end, when they are honest. */
export const LAST_COUNSEL: readonly (() => Line[])[] = [
  () => [did('say', my('father'), this_, r(I)), did('hear', I, him, not)],
  () => [did('say', I, this_, r(your('brother')), 'also'), ever('have', him, some(3, 'lawsuit'))],
  () => [will('forget', you, this_), will('say', you, this_, r(your('son')))],
];

export interface Riddle extends Saying {
  answer: NP;
}
const Q = (answer: ConceptId, say: () => Line[], need?: ConceptId): Riddle => ({ ...S(say, need), answer: a(answer) });

export const RIDDLES: readonly Riddle[] = [
  Q('lamp', () => [ever('know', nobody, it, on(c('noon'))), ever('sit', we, before(it), on(the('night')))]),
  Q('sieve', () => [both(ever('keep', it, the('chaff')), ever('lose', it, the('flour')))]),
  Q('quern', () => [ever('eat', some(2, 'sister'), during(the('day', { adj: ['whole'] }))), always(they, 'sated', 'never')]),
  Q('tablet', () => [was(it, c('mud')), did('strike', a('reed'), it), ever('know', it, my('debt', { num: 'pl' }), 'now')], 'tablet'),
  Q('bow', () => [both(ever('bow-down', it), ever('fall', a('man')))]),
  Q('boat', () => [both(ever('live', it, at(the('water'))), ever('die', it, when(ever('drink', it))))]),
  Q('drum', () => [both(did('kill', we, it), did('eat', we, it)), ever('speak', it, at(some('every', 'feast')), 'now')]),
  Q('door', () => [both(ever('walk', it, during(the('day', { adj: ['whole'] }))), ever('leave', it, the('house'), 'never'))]),
  Q('egg', () => [ever('have', the('house'), some('no', 'door')), ever('break', the('child'), the('wall'))]),
  Q('shadow', () => [ever('enter', it, the('palace'), along(the('king'))), ever('greet', thepl('guard'), it, not)]),
  Q('debt', () => [ever('eat', it, at(my('table')), 'daily'), has('see', I, of('face', it), 'never')]),
];

/** The stock of a people in its fixed order, without what nobody there would understand. */
function stock(pool: readonly Saying[], n: number, name: string, lore: Lore, eco: Economy, comm: CommId, year: number): Saying[] {
  return lore.rng
    .fork('sayings', name, lore.root(comm))
    .shuffle([...pool])
    .slice(0, n)
    .filter((x) => !x.need || eco.known(x.need, year));
}
export const sayings = (lore: Lore, eco: Economy, comm: CommId, year: number): Saying[] => stock(SAYINGS, 44, 'proverbs', lore, eco, comm, year);
export const counsels = (lore: Lore, eco: Economy, comm: CommId, year: number): Saying[] => stock(COUNSELS, 13, 'counsels', lore, eco, comm, year);
