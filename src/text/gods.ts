/**
 * What people say to gods and about them: titles, praise in couplets, what one asks of whom, and what each god does to
 * those who break an oath or a tomb. The domain of a god decides nearly everything here, because to his people it does.
 */
import type { Deity, Domain } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import type { Clause, NP, Named, Oblique, Utterance } from './say.ts';
import {
  a, and, as, at, before, behind, both, but, c, did, do_, does, from, gap, has, he, is, it, like, makes, may, mayBe, mayGet, mayNot, named, not, of, on, our, over, pl, r, rel, s, some, that, the, the_, thepl, they, to, under, was, we, when,
  who, will, with_, without, you, for_, about,
} from './say.ts';

export interface God extends Named {
  deity: Deity;
  /** Main field of work. */
  domain: Domain;
  /** Place in the pantheon of whoever is speaking, 0 = first. */
  rank: number;
}

const lord = (g: God): string => (g.sex === 'f' ? 'lady' : 'lord');
const king = (g: God): string => (g.sex === 'f' ? 'queen' : 'king');
const father = (g: God): string => (g.sex === 'f' ? 'mother' : 'father');
const man = he({ sex: 'm' });

/** Titles stand behind the name; the first of each domain is the usual one. */
const TITLES: Record<Domain, (g: God) => NP[]> = {
  sky: (g) => [of(lord(g), the('sky')), of(father(g), thepl('god')), of('roof', the('world'))],
  storm: (g) => [of(lord(g), the('storm')), of('bull', the('sky')), of(lord(g), thepl('cloud'))],
  sun: (g) => [of('light', the('land')), of('judge', and(the_('living'), the_('dead'))), of(lord(g), the('day'))],
  moon: (g) => [of('lamp', the('night')), of(lord(g), thepl('month')), of(father(g), thepl('star'))],
  earth: (g) => [of(father(g), some('all', 'thing', { num: 'pl' })), of(lord(g), thepl('mountain'))],
  sea: (g) => [of(lord(g), thepl('wave')), of('guard', thepl('harbour'))],
  river: (g) => [of(lord(g), the('water', { adj: ['sweet'] })), of(father(g), thepl('canal'))],
  grain: (g) => [of(lord(g), thepl('furrow')), of(father(g), the('bread'))],
  herds: (g) => [of(lord(g), thepl('fold')), of('shepherd', thepl('shepherd'))],
  love: (g) => [of(lord(g), the('evening')), of(lord(g), the('bed'))],
  war: (g) => [of(lord(g), the('battle')), of('sword', thepl('god')), of(lord(g), thepl('spear'))],
  death: (g) => [of(king(g), the('underworld')), of('guard', the('gate', { adj: ['last'] }))],
  craft: (g) => [of(lord(g), the('hammer')), of('smith', thepl('god'))],
  writing: (g) => [of('scribe', thepl('god')), of(lord(g), the('tablet'))],
  healing: (g) => [of('physician', thepl('god')), of(lord(g), the('life'))],
  fire: (g) => [of(lord(g), the('hearth')), of('mouth', thepl('god'))],
  fate: (g) => [of(lord(g), the('thread')), of(lord(g), thepl('share'))],
  hunt: (g) => [of(lord(g), the('forest')), of(lord(g), the('bow'))],
  trade: (g) => [of(lord(g), the('road')), of('friend', thepl('traveller'))],
};

/** `n` titles of a god as this place gives them; `town` adds the local one. */
export function titles(g: God, rng: Rng, n: number, town?: NP): NP[] {
  const [first, ...more] = TITLES[g.domain](g) as [NP, ...NP[]];
  if (g.rank === 0) more.push(of(king(g), thepl('god')));
  if (town) more.push(of(lord(g), town));
  const second = g.deity.domains[1];
  if (second) more.push(TITLES[second](g)[0]!);
  return [first, ...rng.sample(more, n - 1)];
}

type Line = Clause | Utterance;
type Couplet = (x: NP) => [Line, Line];
const line = (x: Line): Utterance => (x.t === 'clause' ? s(x) : x);

/** Praise, two lines at a time: the second says it again, or takes it further. `x` is the god: "you", as a rule. */
const PRAISE: Record<Domain, Couplet[]> = {
  sky: [
    (x) => [is(x, the('roof', rel(does('stand', gap(), over(some('all', 'house', { num: 'pl' })))))), is(x, the('tent', rel(does('sit', thepl('king'), under(gap())))))],
    (x) => [was(x, 'old', when(did('be-born', thepl('mountain')))), was(x, 'old', when(has('to-name', some('no', 'person'), the('sea'))))],
    (x) => [does('look', x, 'down'), does('stay', some('no', 'thing'), at(the('shadow')))],
  ],
  storm: [
    (x) => [both(does('speak', x), does('bow-down', thepl('mountain'))), both(does('lift', x, of('axe', x)), does('fall', thepl('cedar')))],
    (x) => [both(does('open', x, of('hand', x)), does('drink', the('field'))), both(does('close', x, of('hand', x)), does('die', the('river')))],
    (x) => [who('know', 'pres', of('road', x), at(the('cloud'))), who('to-count', 'past', of('arrow', x, { num: 'pl' }), { aspect: 'done' })],
    (x) => [does('flee', the('bull', { adj: ['wild'] }), before(x)), does('to-hide', the('king'), of('head', man), under(of('cloak', man)))],
  ],
  sun: [
    (x) => [both(does('rise', x), does('run', the('thief'), to(of('house', man)))), both(does('rise', x), does('find', the('judge'), the('truth')))],
    (x) => [does('see', x, of('scales', the('merchant'))), does('see', x, the('hand', rel(is(gap(), under(the('table'))))))],
    (x) => [but(does('have', the('widow'), some('no', 'witness')), is(x, of('witness', he({ sex: 'f' })))), but(does('see', the('man', { adj: ['blind'] }), x, not), does('see', x, man))],
    (x) => [does('go-down', x, to(the_('dead')), on(some('every', 'evening'))), does('tell', x, some('no', 'thing'), r(we), on(some('every', 'morning')))],
  ],
  moon: [
    (x) => [both(does('die', x, on(some('every', 'month'))), does('return', x)), do_('teach', the('road'), r(we))],
    (x) => [does('to-count', x, of('day', thepl('woman'), { num: 'pl' })), does('to-count', x, of('day', thepl('debt'), { num: 'pl' }))],
    (x) => [does('to-love', the('thief'), of('night', x, { adj: ['dark'] })), does('to-love', the('traveller'), of('face', x, { adj: ['full'] }))],
  ],
  earth: [
    (x) => [does('carry', x, and(the('king'), the('ant'))), does('tell', x, r(we), not, that({ t: 'clause', v: 'be', s: it, pred: { t: 'adj', id: 'heavy', degree: 'more' }, mood: 'q', ask: 'who', tense: 'pres' }))],
    (x) => [both(does('open', we, x, with_(the('plough'))), does('give', x, c('bread'), r(we))), both(does('open', we, x, with_(the('hoe'))), does('take', x, our('father', { num: 'pl' })))],
    (x) => [has('eat', some('all', 'thing', { num: 'pl', adj: ['living'] }), from(of('hand', x))), will('lie-down', some('all', 'thing', { num: 'pl', adj: ['living'] }), at(of('hand', x)))],
  ],
  sea: [
    (x) => [has('to-plough', some('no', 'person'), x), has('buy', some('no', 'person'), x)],
    (x) => [both(did('give', x, pl('fish'), r(we)), did('take', x, our('son', { num: 'pl' }))), but(does('to-count', we, the('fish')), does('to-count', we, our('son', { num: 'pl' }), not))],
    (x) => [does('bring', some('all', 'river', { num: 'pl', def: true }), of('water', they), r(x)), is(x, 'full', 'never')],
  ],
  river: [
    (x) => [but(does('come', x, from(the('mountain'))), has('see', some('no', 'person'), of('house', x))), but(does('go', x, to(the('sea'))), does('stay', x, not))],
    (x) => [does('to-fear', we, x, when(does('rise', x))), does('die', we, when(does('rise', x, not)))],
    (x) => [does('wash', x, and(the('corpse'), the('bride'))), does('request', x, c('silver'), r(some('no', 'person')))],
  ],
  grain: [
    (x) => [both(does('bury', we, x), does('return', x)), but(does('bury', we, our('father', { num: 'pl' })), does('return', they, not))],
    (x) => [does('sing', the('village'), when(does('stand', x, at(the('field'))))), does('sleep', the('king'), when(does('lie-down', x, at(the('storehouse')))))],
  ],
  herds: [
    (x) => [does('to-count', x, thepl('lamb'), at(the('darkness'))), does('know', x, of('name', the('lamb', rel(is(gap(), at(the('wilderness')))))))],
    (x) => [does('request', the('wolf'), of('share', it), r(x)), both(does('give', x, the('night'), r(it)), does('keep', x, the('fold')))],
  ],
  love: [
    (x) => [both(does('enter', x), does('hold', some('no', 'bolt'), x)), both(does('go-out', x), does('hold', some('no', 'prayer'), x))],
    (x) => [makes(x, 'follow', the('judge'), a('girl')), makes(x, 'wash', the('old-man'), of('beard', man))],
    (x) => [does('to-lead', the('king'), the('army')), does('to-lead', x, the('king'))],
  ],
  war: [
    (x) => [does('eat', x, and(of('son', the('king')), of('son', the('shepherd')))), does('ask', x, not, about(of('name', they, { num: 'pl' })))],
    (x) => [does('go', thepl('drum'), before(x)), does('come', thepl('crow'), behind(x))],
  ],
  death: [
    (x) => [both(does('have', x, some(1, 'gate')), does('close', x, it, 'never')), but(does('enter', the_('living')), does('return', some('no', 'person')))],
    (x) => [does('come', the('man', { adj: ['rich'] }), to(x), without(pl('sandal'))), does('come', the('king'), to(x), without(pl('guard')))],
    (x) => [does('invite', some('no', 'person'), x), does('come', x, to(some('every', 'feast')))],
  ],
  craft: [
    (x) => [did('put', x, the('fire'), at(the('stone'))), did('put', x, the('sword'), at(the('fire')))],
    (x) => [did('give', x, the('hammer'), r(we)), did('find', we, the('wound', rel(is(gap(), at(the('finger'))))), 'alone')],
  ],
  writing: [
    (x) => [does('wash', some('no', 'rain'), of('word', x, { num: 'pl' })), does('carry', the('wind'), our('word', { num: 'pl' }))],
    (x) => [does('write', x, our('day', { num: 'pl' }), at(of('tablet', x))), do_('make', a('mistake'))],
  ],
  healing: [
    (x) => [did('wash', x, the('wound', rel(did('to-fear', the('physician'), gap())))), did('lift', x, the('child', rel(did('weep', of('mother', man), for_(gap())))))],
    (x) => [does('know', the('fever'), of('name', x)), both(does('hear', it, of('foot', x)), does('leave', it, the('house')))],
  ],
  fire: [
    (x) => [is(x, the('guest', rel(does('eat', gap(), 'always')))), but(does('eat', x, the('wood')), does('want', x, the('house'), 'also'))],
    (x) => [does('to-love', we, x, on(c('winter'))), does('thank', we, x, from(the('door')), on(c('summer')))],
  ],
  fate: [
    (x) => [both(does('spin', x), does('walk', we, at(the('thread')))), but(does('cut', x, the('thread')), does('hear', we, it, not))],
    (x) => [does('make', the_('clever'), pl('plan')), both(does('be-silent', x), does('collapse', thepl('plan')))],
  ],
  hunt: [
    (x) => [both(did('give', x, a('eye'), r(the('arrow'))), did('give', x, pl('leg'), r(the('deer')))), does('to-love', x, and(the('arrow'), the('deer')))],
    (x) => [but(does('drink', the('deer')), does('hear', it, x, not)), but(does('hear', the('hunter'), x), does('see', man, x, not))],
  ],
  trade: [
    (x) => [does('walk', x, before(thepl('donkey'))), both(does('know', x, the('well')), does('know', x, the('thief', rel(does('sit', gap(), at(the('well')))))))],
    (x) => [does('to-lie', of('scales', x), 'never'), do_('forgive', our('scales'))],
  ],
};

/** What can be said to any god, and is. */
const PRAISE_ANY: Couplet[] = [
  (x) => [does('give', pl('king'), c('gold'), r(x)), both(does('give', the('widow'), a('onion'), r(x)), does('eat', x, the('onion')))],
  (x) => [does('shake', thepl('pot'), when(is(x, 'angry'))), does('dance', thepl('old-woman'), when(is(x, 'glad')))],
  (x) => [did('seek', we, x, at(the('temple'))), was(x, at(the('well')), with_women)],
  (x) => [did('learn', thepl('old-man'), of('name', x), from(thepl('old-woman'))), did('learn', they, it, from(the('night')))],
  (x) => [does('close', some('no', 'person'), the('door'), before(x)), does('sit', x, at(some('every', 'table')), 'already')],
  (x) => [does('want', the('king'), a('sign'), from(x)), both(does('want', the('beggar'), c('bread')), does('hear', x, the('beggar')))],
  (x) => [both(did('carry', our('father', { num: 'pl' }), of('name', x), over(the('mountain'))), was(it, 'lightweight')), both(did('carry', they, c('gold'), 'also'), was(it, 'heavy'))],
];
const with_women: Oblique = { role: 'along', np: thepl('woman') };

/**
 * Couplets that fit this god, `n` of them; a god with two trades gets one verse on the second. `x` is the god in the first line
 * and `y` in the second, for those who say it twice and name the god the second time.
 */
export function praise(g: God, rng: Rng, n: number, x: NP = you, y: NP = x): [Utterance, Utterance][] {
  const own = PRAISE[g.domain].slice();
  const second = g.deity.domains[1];
  if (second) own.push(PRAISE[second][0]!);
  // One verse in three or so would do for any god; people do not mind.
  const some_ = rng.sample(own, Math.max(1, n - 1));
  const any = rng.sample(PRAISE_ANY, Math.max(0, n - some_.length));
  return [...some_, ...any].slice(0, n).map((f) => [line(f(x)[0]), line(f(y)[1])]);
}

/** What a god can do to somebody (`x`) who has it coming. */
const CURSES: Record<Domain, (g: NP, x: NP) => [Clause, ...Clause[]]> = {
  sky: (g, x) => [mayNot('give', g, c('rain'), r(of('land', x))), may('close', g, the('sky'), over(of('field', x)))],
  storm: (g, x) => [may('destroy', g, of('harvest', x), with_(c('hailstone'))), may('break', g, of('house', x), like(a('pot')))],
  sun: (g, x) => [may('to-judge', g, x), mayNot('rise', the('sun'), for_(x)), may('take', g, the('light'), from(of('eye', x, { num: 'pl' })))],
  moon: (g, x) => [may('cover', g, x, with_(c('leprosy')), like(a('garment'))), may('to-count', g, of('month', x, { num: 'pl' }), 'quickly')],
  earth: (g, x) => [mayNot('receive', g, of('bone', x, { num: 'pl' })), mayNot('give', g, c('bread'), r(x))],
  sea: (g, x) => [mayNot('return', of('ship', x, { num: 'pl' })), may('swallow', g, of('son', x, { num: 'pl' }))],
  river: (g, x) => [may('fill', g, of('canal', x, { num: 'pl' }), with_(c('sand'))), mayBe(of('water', x), 'bitter')],
  grain: (_g, x) => [may('grow', pl('thorn'), at(of('field', x))), may('to-measure', x, of('bread', x), with_(pl('scales')))],
  herds: (g, x) => [mayNot('give-birth', of('ewe', x, { num: 'pl' }), pl('lamb')), may('to-lead', g, the('wolf'), to(of('fold', x)))],
  love: (_g, x) => [mayBe(of('bed', x), 'cold'), may('forget', of('wife', x), of('name', x))],
  war: (g, x) => [may('break', g, of('weapon', x, { num: 'pl' })), may('give', g, x, r(of('enemy', x, { num: 'pl' })))],
  death: (g, x) => [mayNot('drink', of('ghost', x), c('water')), mayNot('open', g, the('gate'), for_(of('ghost', x)))],
  craft: (_g, x) => [may('forget', of('hand', x, { num: 'pl' }), of('work', they)), may('break', of('tool', x, { num: 'pl' }), at(of('hand', x)))],
  writing: (g, x) => [may('erase', g, of('name', x)), mayNot('remember', g, of('name', x))],
  healing: (g, x) => [may('give', g, a('wound', rel(unhealed)), r(x)), mayNot('leave', the('fever'), of('house', x))],
  fire: (g, x) => [may('eat', g, of('house', x)), mayBe(of('hearth', x), 'cold')],
  fate: (g, x) => [may('cut', g, of('thread', x)), may('forget', g, of('share', x))],
  hunt: (g, x) => [may('to-hunt', g, x, like(a('hare'))), may('eat', pl('dog'), of('flesh', x))],
  trade: (_g, x) => [may('to-lie', of('scales', x)), may('become', of('silver', x), as(c('dust')))],
};
const unhealed: Clause = does('heal', some('no', 'physician'), gap());

/** Threats that belong to no god in particular. */
const PLAIN_CURSES: ((x: NP) => Clause)[] = [
  (x) => mayNot('have', x, a('son')),
  (x) => mayGet('erase', of('name', x)),
  (x) => may('eat', x, c('dust')),
  (x) => mayNot('sleep', x),
  (x) => may('find', of('ghost', x), some('no', 'place')),
  (x) => mayNot('sit', of('son', x), at(of('seat', x))),
  (x) => may('eat', pl('worm'), of('flesh', x)),
  (x) => mayGet('destroy', of('house', x)),
  (x) => may('eat', pl('dog'), of('corpse', x)),
  (x) => may('pour', the('enemy'), of('water', x), at(the('sand'))),
];

/** Curses by these gods in turn, then plain ones, `n` in all. */
export function curses(gods: readonly God[], him: NP, rng: Rng, n: number): Clause[] {
  const out = gods.slice(0, n).map((g) => rng.pick(CURSES[g.domain](named(g), him)));
  for (const x of rng.sample(PLAIN_CURSES, PLAIN_CURSES.length).map((f) => f(him))) if (out.length < n && !out.some((y) => y.v === x.v)) out.push(x);
  return out;
}

/** The one curse everybody expects of a god. */
export const usualCurse = (g: God, him: NP): Clause => CURSES[g.domain](named(g), him)[0];

/** What one asks of a god for oneself. */
const GIFTS: Record<Domain, () => NP> = {
  sky: () => and(c('rain'), c('peace')),
  storm: () => c('rain'),
  sun: () => c('justice'),
  moon: () => pl('son'),
  earth: () => a('life', { adj: ['long'] }),
  sea: () => and(c('fish'), a('wind', { adj: ['good'] })),
  river: () => c('water'),
  grain: () => a('harvest', { adj: ['good'] }),
  herds: () => pl('lamb'),
  love: () => c('love'),
  war: () => c('victory'),
  death: () => a('life', { adj: ['long'] }),
  craft: () => pl('hand', { adj: ['clever'] }),
  writing: () => c('wisdom'),
  healing: () => c('health'),
  fire: () => a('house', { adj: ['warm'] }),
  fate: () => a('share', { adj: ['good'] }),
  hunt: () => c('prey'),
  trade: () => and(a('road', { adj: ['good'] }), c('profit')),
};
export const giftOf = (g: God): NP => GIFTS[g.domain]();

/** Things people bring to a god of this kind. */
const PRESENTS: Record<Domain, string[]> = {
  sky: ['bowl', 'image'], storm: ['axe', 'image'], sun: ['mirror', 'lamp'], moon: ['cup', 'necklace'], earth: ['bowl', 'image'], sea: ['anchor', 'cup'], river: ['jar', 'bowl'], grain: ['sickle', 'basket'], herds: ['image', 'bowl'],
  love: ['mirror', 'comb', 'necklace'], war: ['sword', 'shield', 'helmet'], death: ['lamp', 'cup'], craft: ['hammer', 'axe'], writing: ['tablet', 'bowl'], healing: ['image', 'cup'], fire: ['lamp', 'cauldron'], fate: ['spindle', 'bracelet'], hunt: ['bow', 'spear'], trade: ['scales', 'ring'],
};
export const presentFor = (g: God, rng: Rng): string => rng.pick(PRESENTS[g.domain]);

const VICTIMS: Record<Domain, string> = {
  sky: 'bull', storm: 'bull', sun: 'horse', moon: 'cow', earth: 'pig', sea: 'ram', river: 'ram', grain: 'pig', herds: 'ram', love: 'dove', war: 'ox', death: 'dog', craft: 'goat', writing: 'goose', healing: 'dog', fire: 'kid', fate: 'ewe', hunt: 'goat', trade: 'ram',
};
/** The beast slaughtered for this god. */
export const victimFor = (g: God): string => VICTIMS[g.domain];



