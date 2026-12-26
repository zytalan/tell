/**
 * Letters of merchants. Two houses in two towns trade with each other for some years; what passes between them is planned
 * once from the house of the one, so that the letter a man sent and the letter his partner received are the same letter.
 */
import type { HEvent } from '../history/types.ts';
import type { Scene } from './desk.ts';
import { sum } from './economy.ts';
import { called, type Small } from './folk.ts';
import { ask_, kin, type Line, type Pen, type Pool } from './letters.ts';
import type { Clause, ConceptId, NP } from './say.ts';
import {
  a, about, against, along, and, as, asked, at, before, c, can, could, did, do_, does, dont, during, ere, from, gap, has, he, I, if_, is, isit, it, like, more, my, named, not, of, on, over, pl,
  price, r, s, since, some, someone, that, the, thepl, they, this1, this_, through, to, under, until, v_, was, we, when, where, will, you, your,
} from './say.ts';

/** One affair: who writes to whom about what. All its letters agree about the sums. */
export interface Affair {
  /** Who has the silver. */
  a: Small;
  /** Who has the goods, in the other town. */
  b: Small;
  carrier: Small;
  /** Somebody in the town of `b` who does `a` a favour. */
  friend: Small;
  good: ConceptId;
  /** Units ordered. */
  n: number;
  /** Units that were bad, and as many as `a` says. */
  bad: number;
  said: number;
  /** Ounces of silver sent for them. */
  silver: number;
  /** Year whose prices they go by. */
  year: number;
}

const nobody = some('no', 'person');
const man = someone('m');
const GEMS: Partial<Record<ConceptId, ConceptId>> = { lapis: 'blue', turquoise: 'blue', jade: 'green', malachite: 'green', carnelian: 'red', amber: 'yellow', cinnabar: 'red' };

/** What was wrong with the goods, as only these goods can be wrong. */
function flaws(s: Scene, x: Affair): Pool {
  const smith: readonly Line[] = [did('laugh', the('smith'), when(did('see', man, it)))];
  switch (x.good) {
    case 'copper':
    case 'tin':
    case 'bronze':
    case 'iron':
    case 'lead':
      return [smith, [is(it, 'black')], [did('break', it, under(the('hammer')))]];
    case 'silver':
    case 'gold':
      return [smith, [is(it, 'lightweight')], [did('melt', it), did('become', it, as(c('lead')))]];
    case 'cloth':
    case 'wool':
      return [[can(I, 'see', the('sun'), through(it))], [did('sew', my('wife'), a('sack'), from(it))], [did('find', we, pl('thorn'), at(it))]];
    case 'wine':
    case 'oil':
    case 'honey':
      return [[is(it, x.good === 'honey' ? 'bitter' : 'sour')], [was(c('jar', { count: 'half', def: true, num: 'pl' }), 'empty')], [did('drink', my('slave'), it), does('drink', he({ sex: 'm' }), c('water'), 'now')]];
    case 'grain':
      return [[was(it, 'wet')], [does('refuse', my('goose'), that(v_('eat', my('goose'), it)))]];
    case 'salt':
      return [[is(c('salt', { count: 'half', def: true }), c('sand'))]];
    case 'fish':
      return [[did('to-smell', I, the('fish'), ere(did('see', I, the(s.lore.planet.coastal[s.lore.cell(s.town)] === 1 ? 'ship' : s.eco.carrier(s.year)))))]];
    case 'horse':
      return [[is(one(they), 'lame'), is(one(they), 'blind')], [more(they, 'old', I, 'pres')]];
    case 'pot':
    case 'glass':
      return [[is({ ...they, count: x.said }, x.good === 'pot' ? pl('sherd') : c('dust'))]];
    case 'timber':
      return [[is(it, 'crooked')], [does('eat', pl('worm'), it)]];
    default:
      return GEMS[x.good] ? [smith, [is(it, a('stone', { adj: [GEMS[x.good]!] })), is(it, 'cheap')]] : [[does('buy', nobody, it, 'here')], [is(it, 'dirty')]];
  }
}
const one = (x: NP): NP => ({ ...x, count: 1 });
const goods = (s: Scene, x: Affair, n = x.n): NP => s.eco.amount(x.good, n);
const lot = (s: Scene, x: Affair): NP => (s.eco.unit(x.good) ? it : they);
const theGoods = (s: Scene, x: Affair, more_: Partial<NP> = {}): NP => (s.eco.unit(x.good) ? the(x.good, more_) : thepl(x.good, more_));
const good = (s: Scene, x: Affair, adj: ConceptId): NP => (s.eco.unit(x.good) ? c(x.good, { adj: [adj] }) : pl(x.good, { adj: [adj] }));
const silver = (s: Scene, x: Affair): NP => s.eco.pay(x.silver, x.year);

/** "Buy copper for it, and not what you bought last year." */
export function order(pen: Pen, x: Affair): void {
  const { p, s, w } = pen;
  const cell = s.lore.cell(s.town);
  p.title = `${s.call(named(w))} orders ${s.call(goods(s, x))}`;
  pen.open('equal', kin('brother', x.b), named(w));
  const paid = silver(s, x);
  p.say(does('send', I, paid, r(you), along(called(x.carrier, 'trade')))).true('quantity');
  p.say(do_('buy', goods(s, x), price(sum(paid))));
  pen.some(4, 'order', [
    [is(sum(paid), under(my('seal'))), do_(paid.unit ? 'weigh' : 'to-count', sum(paid), before(he(x.carrier)))],
    [dont('buy', the('thing', { rel: did('buy', you, gap(), on(c('year', { adj: ['last'] }))) }))],
    [dont('buy', if_(is(theGoods(s, x), 'expensive'))), do_('wait')],
    [do_('send', lot(s, x), ere(does('come', c('winter'))))],
    [is(my(s.eco.carrier(s.year), { adj: ['black'] }), 'dead'), do_('hire', a(s.eco.carrier(s.year)))],
    [does('ask', the('palace'), about(theGoods(s, x)), 'daily')],
    [do_('choose', lot(s, x), 'alone')],
    s.lore.planet.coastal[cell] === 1 && [dont('put', lot(s, x), at(a('ship', { adj: ['old'] })))],
    [will('divide', we, the('profit'))],
  ]);
  pen.pet(0.4).news(0.3);
  pen.close('equal');
}

/** "It has left. Count it when it comes." */
export function dispatch(pen: Pen, x: Affair): void {
  const { p, s, w } = pen;
  const C = he(x.carrier);
  p.title = `${s.call(named(w))} sends ${s.call(goods(s, x))}`;
  pen.open('equal', kin('brother', x.a), named(w));
  p.say(has('give', I, goods(s, x), r(called(x.carrier, 'trade')))).true('quantity');
  pen.some(4, 'dispatch', [
    [do_(s.eco.unit(x.good) ? 'weigh' : 'to-count', lot(s, x), when(does('arrive', C)))],
    [did('take', thepl('man', { of: the('king') }), a('tenth-part'), as(c('tax')))],
    [did('give', I, s.eco.pay(2, s.year), r(thepl('guard', { of: the('gate') }))), dont('write', about(it))],
    [does('go', C, through(the('valley')), since(is(c('snow'), at(the('pass')))))],
    [is(C, 'slow'), does('sing', C, 'always')],
    [did('ask', named(x.friend), about(the('price'))), did('say', I, some('no', 'thing'))],
    [do_('send', c('silver'), r(I), ere(does('come', the('new-moon'))))],
  ]);
  if (s.rng.chance(0.4)) p.say(prices(s)).true('quantity');
  pen.pet(0.4).news(0.35);
  pen.close('equal');
}

/** What an ounce of silver buys where the writer is. */
export const prices = (s: Scene): Clause => {
  const n = Math.max(20, Math.round(1 / s.eco.worth(s.eco.staple, s.year) / 10) * 10);
  return does('buy', c('silver', { count: 1, unit: 'ounce' }), s.eco.amount(s.eco.staple, n), 'here');
};

export function complaint(pen: Pen, x: Affair): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} complains about ${s.call(theGoods(s, x, { def: undefined }))}`;
  pen.open('equal', w.tone.blunt > 0.6 ? named(x.b) : kin('brother', x.b), named(w), w.tone.blunt > 0.35);
  p.say(has('arrive', theGoods(s, x)));
  const what = is(goods(s, x, x.said), 'bad');
  if (x.said === x.bad) p.say(what).true('quantity');
  else p.say(what).claim('quantity', 'inflated', x.bad === 0 ? 'Nothing was wrong with them. He wanted a lower price.' : `${s.call(goods(s, x, x.bad))} ${x.bad === 1 ? 'was' : 'were'} bad.`);
  pen.some(1, 'flaw', flaws(s, x));
  pen.some(4, 'complaint', [
    [did('say', you, r(I), that(will('send', you, good(s, x, 'good'), r(I))))],
    [did('stand', my('messenger'), before(your('door')), during(some(3, 'day'))), did('give', you, some('no', 'bread'), r(man))],
    [{ ...does('do', you, this_, r(c('merchant', { count: 'every' }))), mood: 'q' }],
    [ask_('what', does('say', I, r(the('palace'))))],
    [will('choose', I, c('piece', { count: 'every', def: undefined }), 'alone', 'now')],
    [do_('give-back', my('silver'))],
    [will('tell', I, it, r(c('merchant', { count: 'every' })), at(the('gate')))],
    [has('buy', I, from(your('father'))), was(he({ sex: 'm' }), 'just')],
    [did('write', you, that(was(it, 'good'))), isit(your('eye', { num: 'pl' }), 'blind')],
  ]);
  pen.pet(0.7);
  pen.close('equal');
}

export function reply(pen: Pen, x: Affair): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} answers a complaint`;
  pen.open('equal', kin('brother', x.a), named(w), w.tone.blunt > 0.8);
  p.say(has('hear', I, your('letter')));
  p.say(was(theGoods(s, x), 'good', when(did('leave', lot(s, x), my('house')))));
  if (x.bad > 0) p.claim('quantity', 'false', `${s.call(goods(s, x, x.bad))} ${x.bad === 1 ? 'was' : 'were'} bad, and he knew it.`);
  else p.true('quantity');
  pen.some(4, 'reply', [
    [has('change', lot(s, x), at(the('road')), 'perhaps')],
    [does('have', your('messenger'), some(2, 'eye')), did('see', man, lot(s, x)), did('take', man, lot(s, x))],
    [do_('give-back', lot(s, x)), will('sell', I, lot(s, x), r(a('man', { rel: does('have', gap(), pl('eye')) })))],
    [does('owe', you, some(1, s.eco.carrier(s.year)), r(I), 'still')],
    [does('write', you, like(a('judge')))],
    [has('sell', I, good(s, x, 'bad'), 'never')],
    [do_('ask', named(x.friend)), does('buy', he(x.friend), from(I), 'daily')],
    [does('laugh', nobody, 'here'), does('to-count', I, your('letter', { num: 'pl' }))],
    [will('send', I, a('garment'), r(your('wife')))],
  ]);
  pen.pet(0.6);
  pen.close('equal');
}

/** To the friend who lives round the corner from the man who does not pay. */
export function errand(pen: Pen, x: Affair): void {
  const { p, s, w } = pen;
  const B = he(x.b);
  p.title = `${s.call(named(w))} sends a friend to ${s.call(named(x.b))}`;
  pen.open('equal', kin('friend', x.friend), named(w));
  p.say(does('owe', called(x.b, 'father'), silver(s, x), r(I))).true('quantity');
  p.say(do_('go', to(B)));
  pen.some(3, 'errand', [
    [do_('sit', before(of('door', B)), until(does('pay', B)))],
    [do_('drink', of('beer', B)), dont('believe', of('word', B))],
    [do_('say', r(B), that(is(of('letter', B, { num: 'pl' }), before(thepl('judge')))))],
    [do_('take', of('donkey', B), if_(does('have', B, some('no', 'silver'))))],
    [do_('look', at(of('storehouse', B)))],
    [dont('strike', B), does('want', I, c('silver')), does('want', I, of('tooth', B, { num: 'pl' }), not)],
  ]);
  pen.pet(0.4);
  pen.close('equal');
}

/** No answer comes. Now and then there is a reason that neither of them would have thought of. */
export function silence(pen: Pen, x: Affair, fate?: HEvent): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} has no answer`;
  pen.open('equal', kin('brother', x.b), named(w), pen.nth > 1);
  if (pen.nth === 0) p.say(did('send', I, silver(s, x), r(you), on(c('month', { adj: ['last'] }))), does('hear', I, some('no', 'thing')));
  else p.say(is(this_, c('letter', { ord: pen.nth + 1, of: I })));
  if (fate) p.claim('event', 'omits', `He could not know: ${s.tell(fate)}`, { event: fate.id });
  p.say(where(my(x.good)));
  pen.silence(pen.nth > 0 ? 2 : 1);
  pen.some(1 + pen.nth, 'silent', [
    [did('ask', I, named(x.carrier)), does('say', he(x.carrier), that(did('give', he(x.carrier), the('silver'), r(you))))],
    [does('ask', my('partner', { num: 'pl' }), I, 'daily')],
    [did('arrive', a('caravan')), was(it, 'empty')],
    [has('write', I, r(named(x.friend)), 'also')],
    [will('go', I, before(thepl('judge')))],
  ]);
  pen.pet(0.8);
  pen.close('equal');
}

export function smuggling(pen: Pen, x: Affair): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} advises against the night road`;
  pen.open('equal', kin('brother', x.b === w ? x.a : x.b), named(w));
  p.say(dont('carry', theGoods(s, x), over(the('mountain')), on(the('night'))));
  pen.some(4, 'smuggling', [
    [has('seize', the('king'), of('son', named(x.friend))), does('sit', he({ sex: 'm' }), at(the('prison')))],
    [does('stand', a('guard'), 'now', at(c('ford', { count: 'every' })))],
    [do_('pay', the('tax')), do_('weep')],
    [is(the('tax'), 'small'), is(the('prison'), 'small', 'also')],
    [did('to-hide', named(x.carrier), c('tin'), at(of('garment', he(x.carrier)))), did('fall', it, before(the('guard')))],
    [dont('keep', this1('letter'))],
  ]);
  pen.pet(0.4).close('equal');
}

/** The son has found the papers. */
export function heir(pen: Pen, x: Affair & { son: Small }): void {
  const { p, s, w } = pen;
  const father = he(x.b);
  p.title = `${s.call(named(w))} writes for his dead father`;
  pen.open('equal', kin('friend', x.a, my('father')), named(w));
  p.say(has('die', my('father'))).true('kinship', {}, `${s.call(named(x.b))} died that year.`);
  p.say(has('find', I, your('letter', { num: 'pl' })), did('keep', father, they), did('answer', father, they, not));
  p.say({ t: 's', cs: [asked('owe', father, c('silver'), r(you)), asked('owe', you, c('silver'), r(father))], join: 'or' });
  pen.some(2, 'heir', [
    [does('have', I, some('no', 'tablet'), about(it))],
    [is(I, 'young'), dont('deceive', I)],
    [did('speak', father, about(you), 'often'), did('to-curse', father, you, not)],
    [does('want', I, that(v_('buy', I, and(c(x.good), c('cloth')), 'also')))],
  ]);
  pen.close('equal');
}
