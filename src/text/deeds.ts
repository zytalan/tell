/**
 * Deeds between private people: sales, loans, marriages, and what the judges said when it went wrong. Such a text exists to
 * be held under somebody's nose years later, so it says who, what, how much, before whom, and what it costs to forget it.
 */
import { called, son, type Small } from './folk.ts';
import type { Scene } from './desk.ts';
import type { Page } from './page.ts';
import type { Clause, ConceptId, NP, Utterance } from './say.ts';
import {
  a, about, against, along, and, as, at, before, both, by, c, did, does, during, for_, from, gap, has, he, if_, is, it, item, may, more, named, not, of, on, over, pl, price, pro, r, s, some,
  soThat, that, the, thepl, they, to, was, when, while_, who, will, with_, without, you,
} from './say.ts';

/** Something that is sold: how the deed describes it, and what it is worth. */
export interface Ware {
  what: NP;
  /** The bare thing, for taking it up again and for titles. */
  id: ConceptId;
  /** A person who is sold. */
  who?: Small;
  /** Ounces of silver. */
  worth: number;
}

const emptyHands = with_(c('hand', { num: 'pl', adj: ['empty'], def: false }));

/** The end of every deed: how it was sealed, who saw it, when. */
function sealed(p: Page, s: Scene, parties: NP | Small, ws: readonly Small[], x: { fine?: number; oath?: boolean; hands?: [Small, Small] } = {}): void {
  const [who_, own] = 'ref' in parties ? [named(parties), he(parties)] : [parties, they];
  if (x.hands) s.f.gesture(p, x.hands[0], x.hands[1]);
  if (x.fine) s.f.breach(p, s.eco.pay(x.fine, s.year), s.gods);
  if (x.oath ?? s.rng.fork('oath').chance(0.5)) s.f.oath(p, who_, own, s.gods, s.rng.fork('king').chance(0.6) ? s.king : undefined);
  s.f.witnesses(p, ws);
  s.f.dated(p, s.year, s.day, s.town, true);
}

export function sale(p: Page, s: Scene, seller: Small, buyer: Small, w: Ware, ws: readonly Small[]): void {
  const sum = s.eco.pay(w.worth, s.year);
  const A = called(seller, 'father');
  const B = called(buyer, 'father');
  const thing = w.who ? he(w.who) : it;
  p.title = w.who ? `${s.call(named(seller))} sells ${s.call(named(w.who))}` : `Sale of ${s.call(a(w.id))}`;
  const forms: (() => (Clause | Utterance)[])[] = [
    () => [did('buy', B, w.what, from(A), price(sum))],
    () => [did('sell', A, w.what, r(B), price(sum))],
    () => [did('give', A, w.what, r(B)), did('give', named(buyer), sum, r(he(seller)))],
    () => [item(w.what), did('buy', B, thing, from(A)), did('pay', he(buyer), sum)],
    () => [has('sell', pro(1, 'sg', { appos: [A] }), w.what, r(B)), has('receive', pro(1), sum)],
  ];
  p.say(...s.f.one('sale', forms)());
  p.true('ownership');
  if (w.who) {
    p.say(s.rng.chance(0.5) ? is(thing, a('thief'), not) : does('flee', thing, not));
    p.say(will('give-back', named(seller), the('silver'), if_(does('flee', thing, during(some(1, 'month'))))));
  }
  const kind = w.who ? 'slave' : w.id;
  const free: (() => Clause)[] = [
    () => will('speak', some('no', 'person'), 'again', about(it)),
    () => will('say', named(seller), not, that(is(it, c(kind, { of: pro(1) })))),
    () => is(it, c(kind, { of: named(buyer) }), 'forever'),
    () => will('complain', of('son', named(seller), { num: 'pl' }), not),
  ];
  p.say(s.f.one('no-claim', free)());
  sealed(p, s, and(named(seller), named(buyer)), ws, { fine: w.worth * 2, hands: [seller, buyer] });
}

/** Terms of a loan, so that the letters that follow know them. */
export interface Loan {
  lender: Small;
  debtor: Small;
  /** Ounces of silver. */
  sum: number;
  interest: number;
  /** Paid out in grain. */
  grain: boolean;
  pledge?: NP;
  /** Price year: all papers of one loan reckon alike. */
  year: number;
}
/** A sum under this loan, in the stuff it was lent in. */
export const owed = (s: Scene, l: Loan, n: number): NP => (l.grain ? s.eco.amount(s.eco.staple, Math.max(5, Math.round((n * 250) / 5) * 5)) : s.eco.pay(n, l.year));

export function loan(p: Page, s: Scene, l: Loan, ws: readonly Small[]): void {
  const A = called(l.lender);
  const B = called(l.debtor, 'father');
  const sum = owed(s, l, l.sum);
  p.title = `${s.call(named(l.debtor))} borrows ${s.call(sum)}`;
  const forms: (() => Clause)[] = [
    () => did('borrow', B, sum, from(A)),
    () => did('lend', A, sum, r(B)),
    () => does('owe', B, sum, r(A)),
    () => did('receive', pro(1, 'sg', { appos: [B] }), sum, from(of('hand', A))),
  ];
  p.say(s.f.one('loan', forms)()).true('quantity');
  p.say(will('give-back', he(l.debtor), it, on(the('harvest'))));
  const more = owed(s, l, l.interest);
  const share: (() => Clause | Utterance)[] = [
    () => item(c('interest', { appos: [more] })),
    () => will('pay', he(l.debtor), more, as(c('interest'))),
    () => will('give', he(l.debtor), more, along(it)),
  ];
  p.say(l.interest > 0 ? s.f.one('interest', share)() : is(it, without(c('interest'))));
  if (l.pledge) p.say(is(l.pledge, c('pledge')));
  sealed(p, s, l.debtor, ws, l.grain ? {} : { fine: l.sum * 0.5 });
}

/** A line under a loan: part of it came back. */
export function partPaid(p: Page, s: Scene, l: Loan, paid: number): void {
  p.title = `${s.call(named(l.debtor))} pays a part`;
  p.line(owed(s, l, paid), from(called(l.debtor)));
  p.line(c('remainder', { appos: [owed(s, l, l.sum + l.interest - paid)] }));
  p.say(did('receive', named(l.lender), it));
  s.f.dated(p, s.year, s.day, s.town, true);
}

export interface Match {
  groom: Small;
  bride: Small;
  /** Who gives her. */
  father: Small;
  bridePrice: number;
  dowry: NP[];
}
export function marriage(p: Page, s: Scene, m: Match, ws: readonly Small[]): void {
  const mothers = s.lore.comm(s.comm).customs.descent === 'matrilineal';
  p.title = `${s.call(named(m.groom))} marries ${s.call(named(m.bride))}`;
  const N = named(m.bride);
  const K = called(m.groom, 'father');
  const maid = named(m.bride, { appos: [c('daughter', { of: called(m.father) })] });
  const forms: (() => Clause)[] = [
    () => did('give', called(m.father), of('daughter', he(m.father), { appos: [N] }), r(K), as(c('wife'))),
    () => did('take', K, maid, as(c('wife'))),
    () => did('marry', K, maid),
  ];
  p.say(s.f.one('marriage', forms)()).true('kinship');
  if (mothers) p.say(will('dwell', he(m.groom), at(of('house', he(m.bride)))));
  else p.say(did('pay', he(m.groom), s.eco.pay(m.bridePrice, s.year), as(c('bride-price'))));
  if (m.dowry.length > 0) p.line(the('dowry', { of: N }));
  m.dowry.forEach((x) => p.line(x));
  const parting = (who: Small, other: Small, word: 'wife' | 'husband'): Clause => {
    const said = if_(does('say', named(who), r(named(other)), that(is(you, c(word, { of: pro(1) }), not))));
    return who === m.groom || mothers ? will('pay', he(who), s.eco.pay(m.bridePrice * 1.5, s.year), said) : will('leave', he(who), the('house'), emptyHands, said);
  };
  p.say(parting(m.groom, m.bride, 'wife'), parting(m.bride, m.groom, 'husband'));
  if (s.rng.chance(0.3)) p.say(will('take', named(m.groom), c('wife', { count: 'other', num: 'sg' }), not, while_(does('live', N))));
  sealed(p, s, and(named(m.groom), called(m.father)), ws);
}

/** Old people without a child buy themselves a funeral. */
export function adoption(p: Page, s: Scene, old: [Small, Small], young: Small, ws: readonly Small[]): void {
  p.title = `${s.call(named(old[0]))} adopts ${s.call(named(young))}`;
  const parents = and(called(old[0], 'trade'), of('wife', he(old[0]), { appos: [named(old[1])] }));
  p.say(did('take', parents, called(young, 'father'), as(c(son(young), { of: they })))).true('kinship');
  p.say(will('give', he(young), and(c('bread'), c('beer'), c('oil')), r(they), while_(does('live', they))));
  p.say(both(will('bury', he(young), they, when(does('die', they))), will('weep', he(young), about(they))));
  p.say(will('inherit', he(young), of('house', they), 'then'));
  p.say(will('leave', he(young), the('house'), emptyHands, if_(does('say', he(young), r(of('father', he(young))), that(is(you, c('father', { of: pro(1) }), not))))));
  sealed(p, s, and(named(old[0]), named(old[1])), ws, { oath: true });
}

/** Heirs, and what is left of the peace among them. */
export function division(p: Page, s: Scene, dead: Small, heirs: readonly Small[], lots: readonly NP[][], ws: readonly Small[]): void {
  p.title = `The heirs of ${s.call(named(dead))} divide his house`;
  p.say(did('divide', thepl('child', { of: called(dead, 'father') }), of('property', of('father', they)))).true('ownership');
  heirs.forEach((h, k) => {
    const mine = lots[k] ?? [];
    if (mine.length === 0) p.say(did('receive', called(h), some('no', 'thing')));
    else p.line(undefined, to(called(h)));
    mine.forEach((x) => p.line(x));
  });
  const odd: Clause[][] = [
    [did('sell', they, the('ox', { adj: ['old'] })), did('drink', they, the('silver'))],
    [did('put', they, of('garment', he(dead), { adj: ['good'] }), at(of('grave', he(dead))))],
    [did('agree', they, about(the('dog')), not)],
  ];
  if (s.rng.fork('odd').chance(0.5)) p.say(...s.rng.fork('odds').pick(odd));
  p.say(s.f.one('settled', [will('complain', some('no', 'person'), 'again'), is(of('heart', they, { num: 'pl' }), 'glad'), did('swear', they, that(will('speak', they, against(c('person', { count: 'other', num: 'pl' })), not)))]));
  sealed(p, s, they, ws, { oath: false });
}

export interface Quarrel {
  plaintiff: Small;
  accused: Small;
  /** What the one says the other did. */
  charge: Clause;
  guilty: boolean;
  /** Ounces of silver to pay. */
  fine: number;
}
/** What the judges wrote down. The guilty give themselves away before the god. */
export function judgement(p: Page, s: Scene, q: Quarrel, judges: readonly Small[]): void {
  const A = named(q.plaintiff);
  const B = named(q.accused);
  const g = named(s.gods[0]!);
  const both_ = and(called(q.plaintiff, 'father'), called(q.accused, 'father'));
  p.title = `The case of ${s.call(A)} against ${s.call(B)}`;
  const opening: (() => Clause[])[] = [
    () => [did('accuse', called(q.plaintiff, 'father'), called(q.accused, 'father'), before(thepl('judge')))],
    () => [did('come', both_, before(thepl('judge')))],
    () => [did('to-quarrel', both_), did('hear', thepl('judge'), they)],
  ];
  p.say(...s.f.one('case', opening)());
  p.say(did('say', A, that(q.charge)));
  p.say(s.rng.chance(0.5) ? did('say', B, that(does('to-lie', A))) : did('laugh', B));
  p.say(did('send', thepl('judge'), he(q.accused), to(the('temple', { of: g })), soThat(may('swear', he(q.accused)))));
  if (q.guilty) p.say(both(did('see', he(q.accused), of('image', g)), did('to-fear', he(q.accused), it)), did('return', he(q.accused), from(the('door')))).true('authority', {}, `${s.call(B)} was guilty.`);
  else p.say(did('swear', he(q.accused), by(g))).true('authority', {}, `${s.call(B)} was innocent.`);
  const [loser, winner] = q.guilty ? [q.accused, q.plaintiff] : [q.plaintiff, q.accused];
  p.say(will('pay', named(loser), s.eco.pay(q.fine, s.year), r(named(winner))));
  p.line(pl('judge'));
  judges.forEach((w) => p.line(called(w, 'trade')));
  s.f.dated(p, s.year, s.day, s.town, true);
}

/** A slave goes free, on conditions. */
export function release(p: Page, s: Scene, owner: Small, slave: Small, ws: readonly Small[]): void {
  p.title = `${s.call(named(owner))} releases ${s.call(named(slave))}`;
  p.say(did('release', called(owner, 'trade'), of('slave', he(owner), { appos: [named(slave)] }))).true('ownership');
  p.say(
    s.f.one('freeing', [
      did('wash', he(owner), of('forehead', he(slave))),
      did('break', he(owner), of('bowl', he(slave))),
      did('open', he(owner), the('door'), for_(he(slave))),
      did('turn', he(slave), to(the('sun'))),
    ]),
  );
  p.say(does('have', some('no', 'person'), c('power', { def: false }), over(he(slave))));
  p.say(will('serve', named(slave), named(owner), while_(does('live', named(owner)))));
  p.say(may('go', he(slave), 'then', to(c('place', { count: 'every', rel: does('want', he(slave), gap()) }))));
  sealed(p, s, owner, ws, { oath: true });
}

/** Two purses in one bag. */
export function partnership(p: Page, s: Scene, x: { a: Small; b: Small; each: number; town: NP; good: ConceptId }, ws: readonly Small[]): void {
  p.title = `${s.call(named(x.a))} and ${s.call(named(x.b))} become partners`;
  const two = and(called(x.a, 'father'), called(x.b, 'father'));
  p.say(did('put', two, s.eco.pay(x.each * 2, s.year), to(some(1, 'bag')))).true('quantity');
  p.say(will('go', and(named(x.a), named(x.b)), to(x.town)), will('buy', they, s.eco.unit(x.good) ? c(x.good) : pl(x.good)));
  p.say(will('divide', they, and(the('profit'), the('loss'))));
  p.say(s.rng.chance(0.5) ? will('to-hide', some('no', 'person'), c('loss')) : will('say', some('no', 'person'), that(is(the('road'), 'long'))));
  sealed(p, s, they, ws, { fine: x.each, oath: true });
}

/** A child is given to a master to learn something. */
export function apprentice(p: Page, s: Scene, x: { parent: Small; child: Small; master: Small; craft: ConceptId; years: number }, ws: readonly Small[]): void {
  p.title = `${s.call(named(x.child))} learns from ${s.call(named(x.master))}`;
  p.say(did('give', called(x.parent), of(son(x.child), he(x.parent), { appos: [named(x.child)] }), r(called(x.master, 'trade')), during(some(x.years, 'year')))).true('kinship');
  p.say(will('teach', named(x.master), of('craft', he(x.master)), r(he(x.child))), will('to-hide', he(x.master), some('no', 'thing')));
  p.say(will('give', named(x.parent), c('bread'), r(he(x.child))), will('give', named(x.master), some(1, 'garment'), r(he(x.child)), on(c('year', { count: 'every' }))));
  p.say(will('strike', named(x.master), he(x.child), not, without(a('cause'))));
  p.say(will('pay', he(x.master), s.eco.pay(6, s.year), if_(does('learn', he(x.child), some('no', 'thing')))));
  sealed(p, s, and(named(x.parent), named(x.master)), ws);
}
