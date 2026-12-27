/**
 * Letters from one palace to another. Kings call each other brother and weigh each other's gold; small kings lie in the dust
 * and ask for archers. Every such letter hangs on something that happened (a death, a bride, a war, a plague, a dark sun) or
 * on what neighbours always have to say to each other, and a king writes what helps him.
 *
 * The letters between two states are worked out from the pair alone. Each of them then lies with its reader, in the reader's
 * town, and sometimes as a draft with its writer.
 */
import type { CommId, Good, HEvent, PersonId, PolityId, Reign, SettlementId } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import type { Desk } from './desk.ts';
import { Economy } from './economy.ts';
import type { Folk } from './folk.ts';
import { ask_, Pen, that_, type Line, type Writer } from './letters.ts';
import type { Lore } from './lore.ts';
import { grand, kingOf } from './past.ts';
import type { Clause, ConceptId, NP } from './say.ts';
import {
  I, a, about, against, along, and, as, asIf, ask, asked, asks, at, because, before, between, both, but, c, cannot, did, do_, does, dont, during, ere, for_, from, gap, got, guessed, has, he, if_, is, isit, it, item, like, may, mayBe, mayNot, much,
  my, named, not, of, on, our, over, pl, price, r, rel, shall, since, some, that, the, thepl, they, this1, to, until, was, we, when, who, will, with_, without, you, your,
} from './say.ts';
import { giftSize, grievance, lots, stateName, stuff, tale, townName } from './tidings.ts';

/** A king as a writer: his manner is his character. */
export type King = Writer;

export function royal(lore: Lore, id: PersonId): King {
  const { traits, sex } = lore.ch.person(id);
  const { martial, pious, vain, learned } = traits;
  return { ref: { t: 'person', id }, sex, tone: { pious, blunt: 0.5 * martial + 0.5 * vain, anxious: 1 - 0.7 * martial - 0.3 * vain, dry: learned, pet: lore.rng.fork('pet', id).int(12) } };
}
const idOf = (w: King): PersonId => w.ref.id as PersonId;

export interface Mail {
  key: string;
  by: King;
  to: King;
  /** Town of the writer and of the reader. */
  from: SettlementId;
  at: SettlementId;
  /** States of the writer and of the reader. */
  mine: PolityId;
  yours: PolityId;
  year: number;
  day: number;
  /** The how-manieth letter of this writer on the matter. */
  nth: number;
  events: number[];
  comm?: CommId;
  write(pen: Pen<King>, x: Mail): void;
}

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;
type Rank = 'brother' | 'lord' | 'servant' | 'enemy';

// -- Beginnings -------------------------------------------------------------------------------------------------------

const sibling = (w: King): ConceptId => (w.sex === 'f' ? 'sister' : 'brother');
const nobody = some('no', 'person');
const man = he({ sex: 'm' });
const she = he({ sex: 'f' });
const enemy = a('enemy');

/** To a brother with all titles, to a lord from the dust, to an enemy without any. */
function begin(pen: Pen<King>, x: Mail, rank: Rank, about_: string, cold = false): void {
  const { s, p } = pen;
  const { f, lore } = s;
  p.title = `${s.call(kingOf(lore, idOf(x.by), x.mine))}, to ${s.call(kingOf(lore, idOf(x.to), x.yours))}, ${about_}`;
  const king = (w: King, polity: PolityId, ...extra: NP[]): NP => (lore.ch.reignAt(polity, x.year)?.person === idOf(w) ? kingOf(lore, idOf(w), polity, extra) : named(w, { appos: extra }));
  const me = rank === 'lord' ? named(x.by, { appos: [your('servant')] }) : king(x.by, x.mine, ...(rank === 'brother' ? [your(sibling(x.by))] : rank === 'servant' ? [your('lord')] : []));
  const you_ = rank === 'enemy' || rank === 'servant' ? named(x.to) : king(x.to, x.yours, my(rank === 'lord' ? 'lord' : sibling(x.to)));
  f.address(p, me, you_);
  if (cold || rank === 'enemy' || rank === 'servant') return;
  if (rank === 'lord') {
    const feet = of('foot', my('lord'), { num: 'pl' });
    p.say(
      ...f.one<() => Line[]>('greet-dust', [
        () => [is(I, the('dust', { rel: is(gap(), { role: 'under', np: feet }) }))],
        () => [is(my('lord'), my('sun')), does('fall', I, before(feet))],
        () => [is(I, c('dog', { of: my('lord') })), does('to-guard', I, of('door', he(x.to)))],
        () => [does('kiss', I, the('ground'), before(feet)), does('kiss', I, it, 'again')],
        () => [does('lie-down', I, before(feet)), is(my('back'), of('road', my('lord')))],
      ])(),
    );
    return;
  }
  const beasts = (['horse', 'chariot'] as const).filter((y) => s.eco.known(y, s.year));
  const all = (whose: NP): NP => and(of('house', whose), of('wife', whose, { num: 'pl' }), of('son', whose, { num: 'pl' }), ...beasts.map((y) => of(y, whose, { num: 'pl' })), of('land', whose));
  p.say(
    ...f.one<() => Line[]>('greet-court', [
      () => [both(is(I, 'healthy'), mayBe(you, 'healthy')), mayBe(all(you), 'healthy')],
      () => [is(and(I, all(I)), 'healthy'), mayBe(and(you, all(you)), 'healthy')],
      () => [isit(my(sibling(x.to)), 'healthy'), isit(of('house', he(x.to)), 'healthy')],
      () => [mayBe(c('peace'), { role: 'between', np: and(my('house'), your('house')) })],
      () => [may('protect', named(s.gods[0]!), and(you, all(you)))],
      () => [both(is(my('land'), 'quiet'), mayBe(your('land'), 'quiet'))],
    ])(),
  );
}

// -- Brothers ---------------------------------------------------------------------------------------------------------

/** What others want from a land, dearest first. */
const DEAR: readonly Good[] = ['gold', 'lapis', 'silver', 'jade', 'ivory', 'amber', 'turquoise', 'carnelian', 'incense', 'glass', 'tin', 'copper', 'iron', 'timber', 'horse', 'spice', 'dye', 'papyrus', 'honey', 'wine', 'oil', 'cloth', 'salt', 'wool', 'grain'];
const METALS = new Set<Good>(['gold', 'silver', 'copper', 'tin', 'iron']);
function riches(lore: Lore, town: SettlementId, year: number): Good[] {
  const { out } = lore.goods(town, year);
  return DEAR.filter((g) => out.includes(g));
}

/** The list at the end: what goes with the messenger, so that he cannot sell half of it on the way. */
function presents(pen: Pen<King>, x: Mail): void {
  const { s, p } = pen;
  const rng = s.rng.fork('gifts');
  const mine = riches(s.lore, x.from, x.year);
  const list: NP[] = rng.sample(mine.length > 0 ? mine : (['cloth', 'oil', 'wool'] as Good[]), rng.between(1, 3)).map((g) => giftSize(g, g === 'horse' ? rng.between(2, 10) : rng.between(3, 60)));
  if (s.eco.known('chariot', x.year) && rng.chance(0.4)) list.push(some(rng.between(1, 5), 'chariot'));
  if (rng.chance(0.35)) list.push(some(rng.between(1, 12), rng.pick(['garment', 'cloak', 'blanket']), { adj: [rng.pick(['red', 'good', 'white'])] }));
  if (rng.chance(0.25)) list.push(some(1, rng.pick(['bed', 'necklace', 'mirror', 'harp', 'dog']), { adj: ['beautiful'] }));
  p.say(
    ...s.f.one<() => Line[]>('gifts-head', [
      () => [does('send', I, this1('gift'), r(you))],
      () => [item(c('gift'), { role: 'for', np: my(sibling(x.to)) })],
      () => [has('give', I, this1('thing', { num: 'pl' }), r(my('messenger')))],
      () => [item(of('gift', named(x.by)), to(named(x.to)))],
    ])(),
  );
  for (const np of list) p.line(np).true('quantity');
}

/** Gold, or what else the other has too much of. What comes is always too little. */
function begging(pen: Pen<King>, x: Mail): void {
  const { s } = pen;
  const { lore } = s;
  const rng = s.rng.fork('begging');
  const g = riches(lore, x.at, x.year)[0]!;
  const metal = METALS.has(g);
  const sent = rng.between(10, 50);
  const old = predecessor(lore, x.yours, x.year);
  const work = lore.ch.eventsOfTown(x.from).find((e): e is Of<'building'> => e.t === 'building' && e.by === idOf(x.by) && Math.abs(e.year - x.year) <= 1);
  begin(pen, x, 'brother', `about ${s.call(stuff(g))}`);
  pen.some(rng.between(2, 3), 'gold', [
    [is(stuff(g), { role: 'like', np: c('dust') }, at(your('land'))), does('gather', pl('person'), metal ? it : stuff(g), from(the('road')))],
    metal && [but(did('put', I, some(sent, 'pound', { of: c(g), def: true, rel: did('send', you, gap()) }), at(the('oven'))), did('come', some(Math.max(1, Math.round(sent * rng.range(0.15, 0.6))), 'pound'), from(it)))],
    old !== undefined && [did('send', named(lore.great(old.person)), lots(g)), ask_('why', does('send', you, lots(g, 'few')))],
    work !== undefined && [does('build', I, a(work.what === 'temple' ? 'temple' : 'house')), does('need', I, stuff(g), for_(it))],
    [dont('weigh', your('gift')), who('weigh', 'pres', c('gift', { of: of('brother', man) }))],
    [did('see', thepl('messenger', { adj: ['foreign'] }), your('gift')), did('look', nobody, I)],
    [does('send', a('friend'), stuff(g)), does('send', enemy, pl('word'))],
  ]);
  pen.say(do_('send', lots(g), r(I)));
  if (rng.chance(0.6)) presents(pen, x);
  else pen.pet(0.5);
  pen.close('equal');
}

function stingy(pen: Pen<King>, x: Mail): void {
  const g = riches(pen.s.lore, x.from, x.year)[0]!;
  begin(pen, x, 'brother', `about ${pen.s.call(stuff(g))}`, pen.w.tone.blunt > 0.6);
  pen.some(2, 'gold-answer', [
    [is(the('road'), 'long'), is(thepl('robber'), 'hungry', 'also')],
    [is(stuff(g), 'expensive', 'here', 'also')],
    METALS.has(g) && [did('put', my('smith'), c(g), at(the('fire')), before(your('messenger'))), was(it, 'whole')],
    [do_('to-count', it, 'again'), do_('to-count', your('messenger', { num: 'pl' }), 'also')],
    [does('to-love', I, you, since(is(you, my(sibling(x.to))))), does('to-love', you, I, because(stuff(g)))],
    [did('ask', you, about(stuff(g))), did('ask', you, not, about(my('health')))],
  ]);
  if (pen.s.rng.fork('more').chance(0.5)) presents(pen, x);
  pen.close('equal');
}

/** A messenger who does not come back is the usual way of saying no. */
function detained(pen: Pen<King>, x: Mail): void {
  const rng = pen.s.rng.fork('detained');
  begin(pen, x, 'brother', 'about a messenger');
  pen.some(2, 'messenger', [
    [does('stand', my('messenger'), at(the('sun')), before(your('gate'))), may('die', man, 'there', if_(is(it, 'good', for_(you))))],
    [has('keep', you, my('messenger'), during(some(rng.between(2, 6), 'year'))), does('ask', of('wife', man), I, about(man), 'daily')],
    [did('return', my('messenger', { adj: ['last'] }), without(pl('sandal')))],
    [both(is(my('messenger'), 'old'), does('cough', man)), do_('give-back', man, r(I), before(the('winter')))],
    [has('receive', I, some('no', 'word'), from(you), during(some(rng.between(2, 4), 'year'))), isit(your('pen'), 'heavy')],
  ]);
  pen.news(0.5);
  pen.pet(0.3).close('equal');
}

function host(pen: Pen<King>, x: Mail): void {
  const { eco, year } = pen.s;
  begin(pen, x, 'brother', 'about a messenger');
  pen.some(2, 'host', [
    [does('keep', I, your('messenger'), not), does('keep', my(eco.drink(year)), man)],
    [do_('send', a('messenger', { rel: does('to-count', gap(), my('soldier', { num: 'pl' }), not) }), r(I))],
    [did('say', your('messenger'), that(is(the('road'), 'bad'))), is(the('road'), 'good')],
    [does('give', I, and(c('bread'), c(eco.drink(year))), r(your('messenger')), 'daily'), does('complain', man, that(is(the('bed'), 'hard')))],
  ]);
  pen.news(0.4);
  pen.close('equal');
}

/** Merchants who were robbed on the land of the other. */
function robbed(pen: Pen<King>, x: Mail, town: SettlementId): void {
  const rng = pen.s.rng.fork('robbed');
  const n = rng.between(2, 9);
  begin(pen, x, 'brother', 'about robbed merchants');
  pen.say(did('go', my('merchant', { num: 'pl' }), to(townName(town))), both(did('kill', pl('man', { of: townName(town) }), some(n, 'person', { of: they })), did('take', they, some(n + rng.between(1, 8), 'donkey'))));
  pen.some(2, 'robbed', [
    [both(is(it, your('land')), is(they, your('servant', { num: 'pl' })))],
    [do_('kill', thepl('man', { rel: did('kill', gap(), my('merchant', { num: 'pl' })) })), do_('pay', the('silver'))],
    [both(will('kill', they, 'again', if_(does('punish', you, they, not))), will('to-travel', nobody, { role: 'between', np: we }))],
    [will('hear', c('king', { count: 'other', num: 'pl', def: true }), it)],
  ]);
  pen.close('equal');
}

function police(pen: Pen<King>, x: Mail, town: SettlementId): void {
  const rng = pen.s.rng.fork('police');
  begin(pen, x, 'brother', 'about robbed merchants');
  pen.some(rng.chance(0.5) ? 1 : 2, 'police', [
    [has('ask', I, thepl('elder', { of: townName(town) })), did('see', they, nobody), does('wear', they, pl('cloak', { adj: ['new'] }))],
    [has('kill', I, some(rng.between(2, 5), 'man', { of: townName(town) })), was(some(1, 'person', { of: they }), 'guilty', guessed)],
    [was(your('merchant', { num: 'pl' }), pl('spy'))],
    [will('pay', I, the('silver'), r(you)), will('pay', townName(town), it, r(I))],
  ]);
  pen.close('equal');
}

/** What the sky said about somebody. Each hopes that it was somebody else. */
function sky(pen: Pen<King>, x: Mail, e: Of<'eclipse'>): void {
  const { s, p } = pen;
  const diviners = (whose: NP): NP => of('diviner', whose, { num: 'pl' });
  begin(pen, x, 'brother', 'about a dark sun');
  p.say({ ...tale(s.lore, e, { rng: s.rng })![0], obl: [on(s.f.dayNP(e.year, e.day))] }).true('date', { event: e.id });
  pen.some(2, 'dark', [
    [does('say', diviners(I), that(will('die', a('king')))), does('say', they, not, asks('who', will('die', it))), isit(you, 'healthy')],
    [asked('see', you, the('darkness'), 'also'), ask_('what', does('say', diviners(you)))],
    [did('strike', the('people'), thepl('drum'), until(did('return', the('sun'))))],
    [did('say', diviners(I), that(is(the('omen'), 'good'))), did('look', they, I, not, when(did('say', they, it)))],
  ]);
  pen.close('equal');
}

function hungry(pen: Pen<King>, x: Mail, e: Of<'famine'> | undefined): void {
  begin(pen, x, 'brother', 'asking for grain');
  pen.say(is(some('no', 'grain'), at(my('land'))));
  if (e) pen.p.true('event', { event: e.id });
  pen.some(3, 'hungry', [
    [does('sell', pl('person'), of('child', they, { num: 'pl' }), price(c('bread')))],
    [does('ask', a('king'), not), does('ask', a('father'))],
    [dont('say', that(does('have', you, some('no', 'grain'))))],
    [who('pay', 'fut', the('debt'), if_(does('die', my('people'))))],
    [does('eat', thepl('soldier'), thepl('horse'))],
  ]);
  pen.say(do_('send', c('grain'), r(I)), is(it, and(c('life'), c('death'))));
  pen.close('equal');
}

function granary(pen: Pen<King>, x: Mail, kind: boolean): void {
  const { s } = pen;
  const rng = s.rng.fork('granary');
  begin(pen, x, 'brother', 'about grain');
  if (kind) {
    pen.say(does('send', I, s.eco.amount(s.eco.staple, rng.between(4, 40) * 100), r(you)));
    pen.some(1, 'granary', [[do_('give-back', it, r(I), at(the('harvest')))], [dont('thank', I), do_('remember', it)], [has('to-count', my('scribe'), it), has('to-count', I, it, 'also')]]);
  } else {
    const bad = s.eco.dearth(x.year);
    pen.say(is(my('granary', { num: 'pl' }), 'empty', 'also')).p.claim('quantity', bad < 0.25 ? 'false' : 'true', bad < 0.25 ? 'The harvest had been good, and the granaries were full.' : undefined);
    pen.some(1, 'granary-no', [[is(my('heart'), along(you))], [does('pray', I, r(named(s.gods[0]!)), for_(you))], [do_('ask', named(s.gods[1] ?? s.gods[0]!))]]);
  }
  pen.close('equal');
}

function plague(pen: Pen<King>, x: Mail, e: Of<'plague'>): void {
  begin(pen, x, 'brother', 'about the plague');
  pen.say(does('kill', c('plague'), my('people'))).p.true('event', { event: e.id });
  pen.some(2, 'plague', [
    [is(my('gift'), 'small'), is(the('smith', { rel: did('make', gap(), it) }), 'dead')],
    [dont('send', a('messenger')), dont('touch', this1('messenger'))],
    [has('to-sacrifice', I, some(100, 'sheep'), r(named(pen.s.gods[0]!))), is(man, 'angry', 'still')],
    [is(it, c('hand', { of: a('god') })), does('know', nobody, asks('what', did('do', we)))],
  ]);
  pen.close('equal');
}

// -- Deaths and brides ------------------------------------------------------------------------------------------------

function predecessor(lore: Lore, polity: PolityId, year: number): Reign | undefined {
  const { reigns } = lore.ch.state(polity);
  const now = lore.ch.reignAt(polity, year);
  const i = now ? reigns.indexOf(now) : -1;
  return i > 0 ? reigns[i - 1] : undefined;
}

/** To a new king: the tears first, the gold after them. */
function condolence(pen: Pen<King>, x: Mail, old: Reign, now: Reign): void {
  const { s, p } = pen;
  const { lore } = s;
  const O = lore.great(old.person);
  const son = lore.ch.person(now.person).father === old.person;
  begin(pen, x, 'brother', `on the death of ${s.call(named(O))}`);
  const dead = son ? your('father', { appos: [named(O)] }) : named(O);
  const killed = old.end === 'killed' || old.end === 'assassinated';
  p.say(did('sit', I, at(the('ground')), { sub: [when(did('hear', I, that(did('die', dead))))] }), both(did('eat', I, not), did('drink', I, not))).true('event', { person: old.person });
  if (killed) p.say(did('fall', he(O), from(the('stairs')), { evid: 'heard' }), does('have', I, pl('stairs'), 'also')).claim('event', 'omits', `${s.call(named(O))} was killed, and everybody knew it.`, { person: old.person });
  pen.some(2, 'condolence', [
    [does('to-love', I, you, asIf(did('to-love', I, he(O))))],
    [did('give', he(O), c('thing', { count: 'every', rel: did('request', I, gap()) }), r(I)), does('know', I, that(will('give', you, it, 'also')))],
    [dont('weep'), did('weep', I, for_(we))],
    [do_('sit', at(of('throne', he(O)))), dont('sleep', at(it))],
  ]);
  if (pen.w.tone.blunt > 0.5) {
    const g = riches(lore, x.at, x.year)[0] ?? 'gold';
    const n = s.rng.fork('used').between(10, 40);
    p.say(does('know', thepl('scribe', { of: you }), that(did('send', he(O), some(n, 'pound', { of: c(g) }), r(I)))));
    p.claim('quantity', 'false', `He never sent that much. It was ${Math.max(1, Math.round(n / 4))}, once.`, { person: old.person });
  }
  pen.close('equal');
}

function thanks(pen: Pen<King>, x: Mail, old: Reign): void {
  const { lore } = pen.s;
  const O = named(lore.great(old.person));
  begin(pen, x, 'brother', `on the death of ${pen.s.call(O)}`);
  pen.some(2, 'thanks', [
    [did('receive', I, your('letter')), did('weep', I, 'again')],
    [did('say', O, 'often', that(is(named(x.to), my('friend'))))],
    [has('seek', my('scribe', { num: 'pl' }), the('gold')), did('find', they, some(1, 'pound'))],
    [is(the('throne'), 'hard'), did('say', O, not, that(is(it, 'hard')))],
    [will('do', I, c('thing', { count: 'every', rel: did('do', O, gap()) }))],
  ]);
  if (pen.s.rng.fork('gift').chance(0.5)) presents(pen, x);
  else pen.news(0.4);
  pen.close('equal');
}

/** To a king who does not eat. The physician will come too late, which nobody knows yet. */
function physician(pen: Pen<King>, x: Mail, folk: Folk): void {
  const who_ = folk.officer(`${x.from}/palace`, 'physician', x.from, x.year);
  begin(pen, x, 'brother', 'sending a physician');
  pen.say(did('hear', I, that(is(you, 'sick'))), does('send', I, named(who_, { appos: [the('physician')] }), r(you)));
  pen.some(2, 'physician', [
    [did('heal', man, my('mother'))],
    [dont('believe', your('physician', { num: 'pl' }))],
    [do_('drink', c('thing', { count: 'every', rel: does('give', man, gap(), r(you)) })), dont('ask', { comp: what(it) })],
    [do_('give-back', man, r(I), when(is(you, 'healthy'))), is(man, 'precious')],
    [does('eat', man, much('many', 'jar', 'honey'))],
  ]);
  pen.close('equal');
}

/** A princess is asked for. */
function wooing(pen: Pen<King>, x: Mail, e: Of<'marriage'>): void {
  const { lore } = pen.s;
  const self = e.a === idOf(x.by);
  begin(pen, x, 'brother', 'asking for a bride');
  const girl = lore.ch.person(e.b).father === idOf(x.to) ? your('daughter', { appos: [named(lore.great(e.b))] }) : named(lore.great(e.b));
  pen.say(do_('give', girl, r(self ? I : my('son', { appos: [named(lore.great(e.a))] })), as(self ? my('wife') : of('wife', man))));
  pen.some(2, 'wooing', [
    [did('ask', I, your('messenger'), about(she)), did('speak', man, about(thepl('horse')), during(some(1, 'day')))],
    [do_('say', it, 'at-once', if_(is(she, 'beautiful', not)))],
    [will('build', I, a('house'), for_(she)), will('see', she, a('garden'), from(the('window')))],
    [will('give', I, c('thing', { count: 'every', rel: does('request', you, gap()) }))],
    [is(my('land'), 'quiet'), does('strike', nobody, a('queen'), 'here')],
  ]);
  if (pen.s.rng.fork('gift').chance(0.6)) presents(pen, x);
  pen.close('equal');
}

/** From the father, once she has gone. */
function given(pen: Pen<King>, x: Mail, e: Of<'marriage'>): void {
  begin(pen, x, 'brother', 'about his daughter');
  pen.say(has('send', I, my('daughter', { appos: [named(pen.s.lore.great(e.b))] }), r(you))).p.true('event', { event: e.id, person: e.b });
  pen.some(3, 'given', [
    [does('to-fear', she, c('thunder')), dont('laugh', about(it))],
    [does('know', she, some(10, 'word', { of: of('language', you) })), do_('teach', c('word', { count: 'other', num: 'pl', def: true }), r(she))],
    [is(of('seat', she), 'empty', at(my('table')))],
    [will('hear', I, it, if_(does('strike', you, she)))],
    [does('sing', she, on(the('morning'))), may('sing', she)],
  ]);
  pen.close('equal');
}

/** From the princess, who is a queen now and has nobody to talk to. */
function homesick(pen: Pen<King>, x: Mail, e: Of<'marriage'>): void {
  const { s, p } = pen;
  const { lore } = s;
  const father = lore.ch.person(e.b).father === idOf(x.to);
  const lord = lore.ch.person(e.a).traits;
  s.f.address(p, father ? your('daughter', { appos: [named(x.by)] }) : named(x.by), father ? my('father') : named(x.to, { appos: [my(sibling(x.to))] }));
  p.title = `Queen ${s.call(named(x.by))} to ${father ? 'her father' : s.call(named(x.to))}`;
  const child = lore.ch.childrenOf(e.b).map((id) => lore.ch.person(id)).find((z) => z.born <= x.year && z.born >= x.year - 1);
  if (child) p.say(has('give-birth', I, a(child.sex === 'f' ? 'daughter' : 'son')), is(of('name', he(lore.great(child.id))), named(lore.great(child.id)))).true('kinship', { person: child.id });
  pen.some(3, 'homesick', [
    [does('laugh', thepl('woman'), when(does('speak', I)))],
    [is(the('bread'), 'sour', 'here'), is(the('water'), 'sweet')],
    [has('see', I, the('king'), on(some(3, 'day')))],
    [does('know', nobody, our_song)],
    [do_('send', the('old-woman', { rel: did('sing', gap(), before(my('door'))) }), r(I))],
    [ask('live', my('dog'), 'still')],
    [is(the('house'), 'big'), does('hear', I, my('foot', { num: 'pl' }))],
    lord.martial > 0.6 ? [does('return', the('king'), from(the('war')), at(the('autumn'))), does('go', he(lore.great(e.a)), at(the('springtime')))] : [is(the('king'), 'gentle'), does('sleep', he(lore.great(e.a)), at(the('table')))],
    [dont('say', r(my('mother')), that(did('weep', I)))],
  ]);
  pen.close('equal');
}
const our_song = of('song', we, { num: 'pl' });

/** From the father, who has heard nothing, or something. */
function missing(pen: Pen<King>, x: Mail): void {
  begin(pen, x, 'brother', 'asking after his daughter');
  pen.some(3, 'missing', [
    [did('see', my('messenger', { num: 'pl' }), a('woman'), before(your('throne'))), did('speak', she, not), { ...was(it, my('daughter')), mood: 'q' }],
    [do_('ask', of('name', of('dog', she)), r(she))],
    [isit(my('daughter'), 'dead'), do_('write', it, r(I), if_(is(she, 'dead')))],
    [has('receive', I, some('no', 'word'), from(my('daughter')), during(some(2, 'year')))],
  ]);
  pen.close('equal');
}
/** "what the name of her dog is" */
const what = (np: NP): Clause => ({ t: 'clause', v: 'be', s: np, tense: 'pres', mood: 'q', ask: 'what' });

/** The husband knows how she is. That is not always what he writes. */
function aboutHer(pen: Pen<King>, x: Mail, e: Of<'marriage'>): void {
  const { died } = pen.s.lore.ch.person(e.b);
  const dead = died < x.year;
  begin(pen, x, 'brother', 'about a wife', true);
  pen.say(is(your('daughter'), 'healthy'));
  pen.p.claim('kinship', dead ? 'false' : 'true', dead ? `She had died ${x.year - died === 1 ? 'the year before' : `${x.year - died} years before`}.` : undefined, { person: e.b });
  pen.some(2, 'her', [
    [did('send', you, a('messenger', { rel: did('see', gap(), she, 'never') })), did('recognise', man, she, not)],
    !dead && [does('to-quarrel', she, along(my('mother')), 'daily')],
    [does('write', she, not, since(does('to-hurt', of('hand', she), she)))],
    [does('eat', she, from(my('bowl')))],
    [has('build', I, a('garden'), r(she))],
  ]);
  pen.close('equal');
}

// -- War --------------------------------------------------------------------------------------------------------------

const our_birds = of('bird', we, { num: 'pl' });
/** What an attacker says that he will bring, and what may be answered to it. */
const THREATS: readonly { threat: readonly Line[]; answer: readonly Line[] }[] = [
  { threat: [is(my('soldier', { num: 'pl' }), like(pl('star')))], answer: [does('say', you, that(is(your('soldier', { num: 'pl' }), like(pl('star'))))), is(thepl('star'), 'far'), has('kill', they, nobody)] },
  { threat: [will('come', my('army'), like(pl('locust')))], answer: [does('say', you, that(will('come', your('army'), like(pl('locust'))))), is(our_birds, 'hungry')] },
  { threat: [will('drink', my('horse', { num: 'pl' }), from(your('well')))], answer: [is(my('well'), 'deep'), is(c('place', { def: false }), at(it), for_(you))] },
  { threat: [do_('to-count', your('son', { num: 'pl' })), do_('to-count', they, 'again', at(the('autumn')))], answer: [has('to-count', I, my('son', { num: 'pl' })), does('ask', they, asks('where', does('sleep', you)))] },
  { threat: [will('write', I, not, 'again')], answer: [does('say', you, that(will('write', you, not, 'again'))), is(that_, 'good')] },
];

function ultimatum(pen: Pen<King>, x: Mail, e: Of<'war'>): void {
  const { p, s } = pen;
  begin(pen, x, 'enemy', 'before a war');
  p.say(grievance(e.why, you));
  const lie = e.why === 'glory' ? `${s.call(stateName(e.defender))} had done nothing. The king wanted a war.` : e.why === 'land' ? `The fields had belonged to ${s.call(stateName(e.defender))} for longer than anybody could remember.` : undefined;
  p.claim('event', lie ? 'false' : 'true', lie, { event: e.id, polity: e.defender });
  const demand: Record<typeof e.why, Line[]> = {
    land: [do_('give-back', thepl('field'), r(I), before(the('harvest')))],
    trade: [do_('open', the('road'))],
    succession: [is(my('throne'), 'narrow'), is(it, for_(some(1, 'king')))],
    insult: [do_('send', the('head', { of: the('man', { rel: did('mock', gap(), my('messenger')) }) }), r(I))],
    rebellion: [do_('come'), do_('kneel', before(I))],
    tribute: [do_('bring', the('tribute'), before(the('new-moon')))],
    faith: [do_('bow-down', before(of('god', we, { num: 'pl' })))],
    hunger: [do_('open', your('granary', { num: 'pl' }))],
    glory: [will('write', I, it, at(your('gate')), with_(c('fire')))],
  };
  p.say(...demand[e.why], ...threatOf(s.lore, e).threat);
}
const threatOf = (lore: Lore, e: HEvent): (typeof THREATS)[number] => lore.rng.fork('threat', e.id).pick(THREATS);

function defiance(pen: Pen<King>, x: Mail, e: Of<'war'>): void {
  const { p, s } = pen;
  begin(pen, x, 'enemy', 'before a war');
  if (pen.w.tone.anxious > 0.62) {
    pen.some(2, 'meek', [[did('do', I, not, this1('thing'))], [did('eat', we, c('bread'), 'together')], [do_('send', a('judge')), may('stand', man, { role: 'between', np: we })], [is(my('son', { num: 'pl' }), 'small', 'still')]]);
    return;
  }
  p.say(...threatOf(s.lore, e).answer);
  pen.some(1, 'defiance', [
    [has('read', I, your('letter')), did('laugh', my('scribe'))],
    (e.why === 'land' || e.why === 'glory' || e.why === 'hunger') && [does('want', you, my('land')), will('give', I, some(4, 'cubit', { of: it }), r(you))],
    [do_('come'), both(is(the('wall'), 'high'), is(the('well'), { role: 'behind', np: it }))],
  ]);
}

/** A king with an enemy in the land, to one who has none yet. */
function alarm(pen: Pen<King>, x: Mail, e: Of<'war'>, oath: Of<'treaty'> | undefined, rank: Rank): void {
  const { s, p } = pen;
  const rng = s.rng.fork('alarm');
  const mine = e.defender === x.mine;
  const foe = mine ? e.attacker : e.defender;
  const r_ = s.lore.ch.reignAt(foe, x.year);
  const F = r_ ? kingOf(s.lore, r_.person, foe) : pl('man', { of: stateName(foe), def: true });
  begin(pen, x, rank, 'asking for soldiers');
  p.say(mine ? did('march', F, against(I)) : has('march', I, against(F))).true('event', { event: e.id, polity: foe });
  if (oath) p.say(did('swear', we, { obl: [{ role: 'by', np: thepl('god') }] }), is(my('enemy'), your('enemy'))).true('event', { event: oath.id });
  pen.some(2, 'alarm', [
    mine && [does('eat', man, my('grain'), 'today'), will('eat', man, your('grain'), 'tomorrow')],
    [has('fight', we, during(some(rng.between(2, 6), 'month'))), is(my('soldier', { num: 'pl' }), 'tired')],
    [does('have', we, pl('arrow', { count: 'few' }))],
    mine && [has('burn-down', they, some(rng.between(3, 12), 'village'))],
    [does('sleep', I, at(the('wall')))],
  ]);
  p.say(do_('send', some(rng.between(2, 20) * 10, rng.pick(['soldier', 'archer', 'soldier'])), r(I)), dont('send', pl('word')));
  pen.close(rank === 'lord' ? 'up' : 'equal');
}

/** "My heart is with you." */
function excuse(pen: Pen<King>, x: Mail, e: Of<'war'>, coming: boolean): void {
  const { p, s } = pen;
  begin(pen, x, 'brother', 'about soldiers');
  if (coming) {
    p.say(is(my('army'), at(the('road')))).true('event', { event: e.id });
    pen.some(1, 'coming', [[do_('open', your('gate'), r(it))], [do_('bake', c('bread', { count: 'many' }))], [is(your('enemy'), my('enemy'))]]);
    pen.close('equal');
    return;
  }
  p.say(is(my('heart'), along(you)), is(my('army'), at(c('home'))));
  pen.some(1, 'excuse', [
    [both(is(my(s.eco.known('horse', x.year) ? 'horse' : 'ox', { num: 'pl' }), 'lame'), is(the('river'), 'high'))],
    [has('eat', my('soldier', { num: 'pl' }), c('fish', { adj: ['bad'] }))],
    [is(my('diviner'), 'sick'), cannot(I, 'march', without(man))],
    [does('reap', thepl('soldier'), the('grain'))],
    [does('marry', my('commander'), a('wife'), 'today')],
    [has('see', thepl('priest'), an_omen)],
  ]);
  p.claim('event', 'false', `The army was well. He did not want to quarrel with ${s.call(stateName(e.attacker === x.yours ? e.defender : e.attacker))}.`, { event: e.id });
  p.say(will('come', I, at(the('springtime')))).claim('event', 'false', 'He did not come.', { event: e.id });
  pen.close('equal');
}

const an_omen = a('omen', { adj: ['bad'] });

/** How somebody tells of a battle he has lost. */
function unbeaten(pen: Pen<King>, x: Mail, e: Of<'battle'>, rank: Rank): void {
  const { p, s } = pen;
  begin(pen, x, rank, 'after a battle');
  p.say(did('fight', we, against(pl('man', { of: stateName(e.winner), def: true })), before(townName(e.near))));
  p.say(both(did('go', we, to(our('home')), on(the('evening'))), did('stay', they))).claim('event', 'omits', s.tell(e), { event: e.id });
  pen.some(1, 'unbeaten', [
    [did('shine', the('sun'), at(of('eye', we, { num: 'pl' })))],
    [was(thepl('commander'), 'foolish'), is(they, 'dead')],
  ]);
  const n = grand(e.dead, s.rng.fork('unbeaten').range(1.5, 4), s.eco.base);
  p.say(did('kill', we, some(n, 'person', { of: they }))).claim('quantity', 'false', `${e.dead} men died, and they were his own.`, { event: e.id });
  if (s.rng.fork('ask').chance(0.6)) p.say(do_('send', pl('arrow', { count: 'many' }), r(I)));
  pen.close(rank === 'lord' ? 'up' : 'equal');
}

/** Before a peace: each has a reason, and it is never that he cannot go on. */
function plea(pen: Pen<King>, x: Mail, e: Of<'treaty'>, war: Of<'war'> | undefined): void {
  const { p, s } = pen;
  const { lore } = s;
  begin(pen, x, 'brother', 'asking for peace');
  if (war) p.say(has('fight', we, during(some(Math.max(1, e.year - war.year), 'year'))));
  pen.some(s.rng.fork('much').between(1, 2), 'plea', [
    [is(thepl('crow'), 'fattened'), is(thepl('person'), 'thin')],
    [who('know', 'pres', the('cause'), 'still')],
    [does('need', thepl('field'), thepl('man'))],
    [does('want', thepl('merchant'), c('peace')), does('want', thepl('mother'), it, 'also')],
    [mayBe(c('peace'), { role: 'between', np: we })],
    [may('forget', we, this1('war'))],
  ]);
  for (const t of e.terms.slice(0, 2)) {
    if (t.t === 'marriage' && lore.ch.person(t.person).father === idOf(x.by)) p.say(does('have', I, a('daughter')), is(she, 'beautiful'));
    else if (t.t === 'tribute' && t.payer === x.mine) p.say(will('give', I, giftSize(t.good, t.amount), r(you), on(c('year', { count: 'every' }))));
    else if (t.t === 'return-captives') p.say(do_('give-back', our_sons, r(we)));
    else if (t.t === 'free-passage') p.say(may('come', thepl('merchant'), 'again'));
  }
  p.true('event', { event: e.id });
  pen.close('equal');
}
const our_sons = of('son', we, { num: 'pl' });

function grace(pen: Pen<King>, x: Mail, e: Of<'treaty'>): void {
  begin(pen, x, 'brother', 'about peace', true);
  pen.some(2, 'grace', [
    [did('laugh', you, when(did('say', I, c('peace'))))],
    [may('come', your('messenger')), will('drink', we, from(some(1, 'cup')))],
    [dont('send', pl('word'), 'again'), do_('send', your('seal'))],
    [will('swear', we, before(thepl('god'))), does('see', thepl('god'), c('thing', { count: 'every' }))],
  ]);
  pen.p.true('event', { event: e.id });
  pen.close('equal');
}

// -- Small kings and great ones ---------------------------------------------------------------------------------------

/** Things a small king has to report. Most of them end with archers. */
function fromVassal(pen: Pen<King>, x: Mail, topic: string, e: HEvent | undefined): void {
  const { s, p } = pen;
  const { lore } = s;
  const rng = s.rng.fork('vassal');
  begin(pen, x, 'lord', `${x.by.sex === 'f' ? 'her' : 'his'} lord`);
  const archers = (): void => void p.say(do_('send', some(rng.between(2, 10) * 10, 'archer'), r(I)));
  if (e && topic === 'trouble') {
    p.say(...tale(lore, e, { ours: x.mine, me: idOf(x.by), rng })!.slice(0, 2)).true('event', { event: e.id });
    pen.some(2, 'trouble', [
      [does('have', I, some(20, 'soldier')), is(some(10, 'person', { of: they }), 'sick')],
      [did('eat', we, the('seed'))],
      [who('to-guard', 'fut', your('town', { num: 'pl' }), if_(does('die', I)))],
      [does('say', my('people'), that(has('forget', the('king'), we)))],
    ]);
    archers();
  } else if (topic === 'denounce') {
    const [polity, turned] = rivalOf(lore, x);
    const king = lore.ch.reignAt(polity, x.year)!.person;
    const rival = lore.great(king);
    // Neighbouring kings can have one name. Then he is the man of his town, or the reader would take the dog for himself.
    const motive = (id: PersonId): string => JSON.stringify(lore.h.persons[id]!.name.motive);
    const twin = [x.by, x.to].some((w) => motive(idOf(w)) === motive(king));
    const N = twin ? the(rival.sex === 'f' ? 'woman' : 'man', { of: townName(lore.ch.capitalOf(polity, x.year)) }) : named(rival);
    p.say(is(N, a('dog')), does('eat', N, your('bread')), does('write', he(rival), pl('letter'), r(your('enemy'))));
    p.claim('event', turned ? 'true' : 'false', turned ? undefined : `${s.call(named(rival))} was loyal. They had quarrelled about a ${rng.pick(['well', 'field', 'horse', 'daughter'])}.`, { polity });
    pen.some(1, 'denounce', [[do_('ask', nobody, about(it)), do_('believe', I)], [did('say', man, that(is(my('lord'), 'old')))], [is(I, a('servant', { of: my('lord'), adj: ['loyal'] }))]]);
  } else if (topic === 'tribute') {
    const bad = s.eco.dearth(x.year);
    p.say(cannot(I, 'send', the('tribute')), has('eat', pl('locust'), the('field', { num: 'pl' }))).claim('event', bad > 0.3 ? 'true' : 'false', bad > 0.3 ? undefined : 'There had been no locusts. The harvest was good.');
    pen.some(1, 'poor', [[has('sell', I, my('bed'))], [does('eat', we, c('grass'))], [will('send', I, it, r(you), at(the('harvest')))]]);
  } else if (topic === 'throne') {
    p.say(is(my('father'), 'dead'), did('sit', I, at(of('throne', man)))).true('reign', { person: idOf(x.by), polity: x.mine });
    pen.some(2, 'throne', [[was(my('father'), your('servant')), is(I, your('servant'), 'also')], [do_('send', c('oil'), r(I)), do_('anoint', I)], [does('say', enemies, that(has('forget', the('king'), I)))]]);
  } else {
    p.say(has('write', I, some(3 + 2 * x.nth, 'letter'), r(my('lord'))), ask_('why', does('be-silent', my('lord'))));
    pen.some(2, 'silence', [[does('say', enemies, that(has('forget', the('king'), I))), does('laugh', they)], [does('stand', I, at(the('gate')), 'daily'), does('look', I, the('road'))], [will('write', I, not, 'again', if_(does('die', I)))]]);
  }
  pen.close('up');
}
const enemies = my('enemy', { num: 'pl' });

/** The nearest other vassal of the same lord, and whether he really turned within a few years. */
function rivalOf(lore: Lore, x: Mail): [PolityId, boolean] {
  const { ch } = lore;
  const others = ch.vassalsOf(x.yours, x.year).filter((q) => q !== x.mine && ch.reignAt(q, x.year));
  const near = ch.neighboursOf(x.mine, x.year, 1200).find((q) => others.includes(q)) ?? others[0]!;
  const turned = ch.eventsOfState(near).some((e) => e.year > x.year && e.year <= x.year + 6 && ((e.t === 'war' && (e.attacker === x.yours || e.defender === x.yours)) || (e.t === 'rebellion' && e.polity === x.yours)));
  return [near, turned];
}

/** From the great king to a small one: short, and mostly an order. */
function fromLord(pen: Pen<King>, x: Mail, war: Of<'war'> | undefined): void {
  const { p, s } = pen;
  begin(pen, x, 'servant', `${x.by.sex === 'f' ? 'her' : 'his'} servant`);
  if (war) {
    p.say(will('come', my('army'), to(townName(x.at))), do_('prepare', and(c('bread'), c(s.eco.drink(x.year)), c('straw')))).true('event', { event: war.id });
    pen.some(1, 'army', [[dont('say', that(does('have', you, it, not)))], [will('to-count', my('scribe'), it)]]);
    return;
  }
  pen.some(2, 'lord', [
    [do_('to-guard', your('town'))],
    [does('write', you, pl('letter', { count: 'many' })), is(they, the('letter', { adj: ['same'] }))],
    [will('come', thepl('archer'), when(does('come', the('tribute'))))],
    [ask_('why', does('weep', you)), isit(you, a('king'))],
    [does('hear', I, c('thing', { count: 'every' })), does('forget', I, some('no', 'thing'))],
  ]);
}

// -- Who writes to whom, and when -------------------------------------------------------------------------------------

/** Who came first when it was time for peace: the loser, or, where nobody had won, whoever was more tired. */
export function supplicant(lore: Lore, e: Of<'treaty'>): PolityId {
  const war = lore.ch.eventsOfState(e.a).find((w): w is Of<'war'> => w.t === 'war' && (w.attacker === e.b || w.defender === e.b) && w.year <= e.year && e.year <= w.endYear + 1);
  return war?.outcome === 'attacker' ? war.defender : war?.outcome === 'defender' ? war.attacker : lore.rng.fork('supplicant', e.id).pick([e.a, e.b]);
}

const pairs = new WeakMap<Lore, Map<string, Mail[]>>();
const circles = new WeakMap<Lore, Map<PolityId, PolityId[]>>();

/** States that have to do with each other: neighbours, enemies, in-laws. The same seen from either side. */
function circle(lore: Lore, polity: PolityId): PolityId[] {
  let known = circles.get(lore);
  if (!known) circles.set(lore, (known = new Map()));
  let out = known.get(polity);
  if (out) return out;
  const { ch } = lore;
  const st = ch.state(polity);
  const set = new Set<PolityId>();
  const end = st.ended < 0 ? lore.h.options.endYear : st.ended;
  for (const e of ch.eventsOfState(polity)) {
    const two = e.t === 'war' ? [e.attacker, e.defender] : e.t === 'treaty' ? [e.a, e.b] : e.t === 'marriage' ? e.between : [];
    for (const q of two) if (q !== polity) set.add(q);
  }
  for (let y = Math.ceil(st.founded / 80) * 80; y < end; y += 80) for (const q of ch.neighboursOf(polity, y, 700).slice(0, 4)) if (ch.neighboursOf(q, y, 700).slice(0, 4).includes(polity)) set.add(q);
  for (const x of st.overlord) if (x.polity >= 0) set.add(x.polity);
  for (const q of ch.statesAt(Math.floor((st.founded + end) / 2))) if (ch.state(q).overlord.some((x) => x.polity === polity)) set.add(q);
  out = [...set].filter((q) => ch.state(q).writing.length > 0).sort((a_, b) => a_ - b);
  known.set(polity, out);
  return out;
}

function mailOf(d: Desk, p: PolityId, q: PolityId): Mail[] {
  const { lore, folk } = d;
  let known = pairs.get(lore);
  if (!known) pairs.set(lore, (known = new Map()));
  const id = `${p}.${q}`;
  const old = known.get(id);
  if (old) return old;
  const out: Mail[] = [];
  known.set(id, out);
  const { ch } = lore;
  const both_ = [p, q] as const;
  const from_ = Math.max(...both_.map((x) => Math.min(...ch.state(x).writing.map((w) => w.from))));
  const to_ = Math.min(...both_.map((x) => (ch.state(x).ended < 0 ? lore.h.options.endYear : ch.state(x).ended)));
  if (to_ - from_ < 4) return out;
  const rng = lore.rng.fork('courts', id);
  const other = (x: PolityId): PolityId => (x === p ? q : p);
  const ready = (x: PolityId, year: number): boolean => ch.exists(x, year) && ch.writingOf(x, year) >= 0 && ch.reignAt(x, year) !== undefined;
  const wars = ch.eventsOfState(p).filter((e): e is Of<'war'> => e.t === 'war' && (e.attacker === q || e.defender === q));
  const hostile = (year: number): boolean => wars.some((e) => e.year - 1 <= year && year <= e.endYear + 2);

  const post = (key: string, mine: PolityId, t: { year: number; day: number }, days: number, write: Mail['write'], x: { nth?: number; events?: number[]; by?: PersonId; comm?: CommId } = {}): boolean => {
    let year = t.year;
    let day = t.day + days;
    for (; day < 0; day += lore.yearDays) year--;
    for (; day >= lore.yearDays; day -= lore.yearDays) year++;
    const yours = other(mine);
    if (year < from_ || year >= to_ || !ready(mine, year) || !ready(yours, year)) return false;
    const from = ch.capitalOf(mine, year);
    const at_ = ch.capitalOf(yours, year);
    const by = x.by ?? ch.reignAt(mine, year)!.person;
    const to = ch.reignAt(yours, year)!.person;
    if (from === at_ || by === to || ch.stateOf(from, year) !== mine || ch.stateOf(at_, year) !== yours) return false;
    out.push({ key: `r${id}/${key}`, by: royal(lore, by), to: royal(lore, to), from, at: at_, mine, yours, year, day, nth: x.nth ?? 0, events: x.events ?? [], write, ...(x.comm === undefined ? {} : { comm: x.comm }) });
    return true;
  };

  for (const side of both_) {
    const mate = other(side);
    const st = ch.state(side);
    // A new king, and the last days of the old one.
    st.reigns.forEach((now, i) => {
      const last = st.reigns[i - 1];
      const x = rng.fork('reign', side, i);
      if (!last || hostile(now.from)) return;
      const t = { year: now.from, day: x.int(lore.yearDays) };
      if (x.fork('tears').chance(0.028) && post(`k${side}.${i}`, mate, t, 0, (pen, y) => condolence(pen, y, last, now)) && x.fork('thanks').chance(0.45)) post(`k${side}.${i}/a`, side, t, x.fork('wait').between(50, 120), (pen, y) => thanks(pen, y, last));
      const death = last.end === 'died' ? ch.eventsOfPerson(last.person).find((e) => e.t === 'death') : undefined;
      if (death && x.fork('sick').chance(0.02)) post(`h${side}.${i}`, mate, { year: death.year, day: lore.dayOf(death) }, -x.fork('days').between(12, 60), (pen, y) => physician(pen, y, folk));
    });
    // Wars of this side with somebody else.
    for (const e of ch.eventsOfState(side)) {
      const x = rng.fork('war', side, e.id);
      if (e.t === 'war' && e.attacker !== mate && e.defender !== mate && !hostile(e.year) && x.chance(ch.overlordOf(side, e.year) === mate ? 0.35 : 0.14)) {
        const foe = e.attacker === side ? e.defender : e.attacker;
        const oath = ch.eventsOfState(side).find((y): y is Of<'treaty'> => y.t === 'treaty' && (y.a === mate || y.b === mate) && y.year <= e.year && y.year > e.year - 30 && (y.kind === 'alliance' || y.terms.some((z) => z.t === 'mutual-aid')));
        const t = { year: e.year, day: lore.dayOf(e) };
        const small = ch.overlordOf(side, e.year) === mate;
        if (!post(`w${side}.${e.id}`, side, t, x.fork('day').between(30, 120), (pen, y) => alarm(pen, y, e, oath, small ? 'lord' : 'brother'), { events: [e.id] })) continue;
        const joins = ch.eventsOfState(mate).some((y) => y.t === 'war' && y.year >= e.year && y.year <= e.year + 1 && (y.attacker === foe || y.defender === foe));
        if (!small && x.fork('answer').chance(0.6)) post(`w${side}.${e.id}/a`, mate, t, x.fork('day').between(130, 200), (pen, y) => excuse(pen, y, e, joins), { events: [e.id] });
      } else if (e.t === 'battle' && e.loser === side && e.winner !== mate && !hostile(e.year) && x.chance(0.1))
        post(`b${side}.${e.id}`, side, { year: e.year, day: lore.dayOf(e) }, x.fork('day').between(5, 40), (pen, y) => unbeaten(pen, y, e, ch.overlordOf(side, e.year) === mate ? 'lord' : 'brother'), { events: [e.id] });
    }
  }

  for (const e of wars) {
    const x = rng.fork('ultimatum', e.id);
    const t = { year: e.year, day: lore.dayOf(e) };
    if (x.chance(0.85) && post(`u${e.id}`, e.attacker, t, -x.fork('a').between(40, 80), (pen, y) => ultimatum(pen, y, e), { events: [e.id] }) && x.fork('b').chance(0.8)) post(`u${e.id}/a`, e.defender, t, -x.fork('c').between(5, 35), (pen, y) => defiance(pen, y, e), { events: [e.id] });
  }
  for (const e of ch.eventsOfState(p)) {
    const x = rng.fork('event', e.id);
    if (e.t === 'treaty' && (e.a === q || e.b === q)) {
      const war = wars.find((w) => w.year <= e.year && e.year <= w.endYear + 1);
      if (!war) continue;
      const loser = supplicant(lore, e);
      const t = { year: e.year, day: lore.dayOf(e) };
      if (x.fork('plea').chance(0.45) && post(`p${e.id}`, loser, t, -x.fork('d').between(35, 70), (pen, y) => plea(pen, y, e, war), { events: [e.id] }) && x.fork('grace').chance(0.5)) post(`p${e.id}/a`, other(loser), t, -x.fork('d2').between(8, 30), (pen, y) => grace(pen, y, e), { events: [e.id] });
    } else if (e.t === 'marriage' && e.between.includes(p) && e.between.includes(q) && p !== q) {
      const [his, hers] = e.between;
      if (ch.person(e.b).sex !== 'f') continue;
      const t = { year: e.year, day: lore.dayOf(e) };
      const groom = ch.reignAt(his, e.year)?.person;
      if (x.fork('ask').chance(0.8)) post(`m${e.id}`, his, t, -x.fork('d').between(120, 200), (pen, y) => wooing(pen, y, e), { events: [e.id] });
      const father = ch.person(e.b).father;
      if (x.fork('given').chance(0.8) && ch.reignAt(hers, e.year)?.person === father) post(`m${e.id}/g`, hers, t, x.fork('d3').between(20, 70), (pen, y) => given(pen, y, e), { events: [e.id] });
      const years = x.fork('years').between(1, 5);
      if (x.fork('home').chance(0.9) && ch.person(e.b).died > e.year + years) post(`m${e.id}/h`, his, { year: e.year + years, day: x.fork('d4').int(lore.yearDays) }, 0, (pen, y) => homesick(pen, y, e), { by: e.b, comm: ch.rulingPeopleOf(hers, e.year), events: [e.id] });
      const later_ = { year: e.year + x.fork('later').between(5, 12), day: x.fork('d5').int(lore.yearDays) };
      if (groom === e.a && x.fork('missing').chance(0.8) && ch.reignAt(hers, later_.year)?.person === father && ch.reignAt(his, later_.year)?.person === groom && post(`m${e.id}/q`, hers, later_, 0, missing, { events: [e.id] })) post(`m${e.id}/r`, his, later_, 80, (pen, y) => aboutHer(pen, y, e), { events: [e.id] });
    }
  }

  // What the years bring: dearth, sickness, dark suns, and the need for gold.
  for (const side of both_) {
    const mate = other(side);
    let quiet = from_;
    for (let y = from_; y < to_; y++) {
      if (y < quiet || !ready(side, y) || !ready(mate, y)) continue;
      const seat = ch.capitalOf(side, y);
      const x = rng.fork('year', side, y);
      const small = ch.overlordOf(side, y) === mate;
      if (hostile(y) || ch.overlordOf(mate, y) === side) continue;
      const t = { year: y, day: x.fork('day').int(lore.yearDays) };
      const events = ch.eventsOfTown(seat).filter((e) => e.year === y);
      if (small) {
        if (!x.fork('v').chance(0.021)) continue;
        const own = ch.eventsOfState(side).find((e) => e.year === y && (e.t === 'raid' || e.t === 'sack' || e.t === 'siege' || e.t === 'rebellion') && lore.dayOf(e) < t.day);
        const reign = ch.reignAt(side, y)!;
        const topic = own ? 'trouble' : reign.from === y && reign.how === 'inherited' && ch.reignAt(side, y - 1)?.person === ch.person(reign.person).father ? 'throne' : x.fork('topic').pick(['tribute', 'silence', 'silence', ...(ch.vassalsOf(mate, y).some((z) => z !== side && ch.reignAt(z, y)) ? ['denounce', 'denounce'] : [])]);
        const nth = x.fork('nth').int(3);
        const tongue = ch.rulingPeopleOf(mate, y);
        if (post(`v${side}.${y}`, side, t, 0, (pen, z) => fromVassal(pen, z, topic, own), { nth, comm: tongue, ...(own ? { events: [own.id] } : {}) }) && x.fork('answer').chance(0.35)) {
          const war = ch.eventsOfState(mate).find((e): e is Of<'war'> => e.t === 'war' && e.year <= y && y <= e.endYear);
          post(`v${side}.${y}/a`, mate, t, x.fork('wait').between(30, 90), (pen, z) => fromLord(pen, z, x.fork('army').chance(0.5) ? war : undefined));
        }
        quiet = y + 3;
        continue;
      }
      const sick = events.find((e): e is Of<'plague'> => e.t === 'plague');
      const dark = events.find((e): e is Of<'eclipse'> => e.t === 'eclipse');
      const poor = new Economy(lore, seat).dearth(y) > 0.45;
      if (sick && x.fork('sick').chance(0.3)) post(`s${side}.${y}`, side, t, 0, (pen, z) => plague(pen, z, sick), { events: [sick.id] });
      else if (dark && x.fork('dark').chance(0.15)) post(`d${side}.${y}`, side, { year: y, day: dark.day }, x.fork('wait').between(8, 40), (pen, z) => sky(pen, z, dark), { events: [dark.id] });
      else if (poor && x.fork('poor').chance(0.25)) {
        const e = ch.eventsNear(lore.cell(seat), y, 250, 1).find((z): z is Of<'famine'> => z.t === 'famine');
        if (post(`f${side}.${y}`, side, t, 0, (pen, z) => hungry(pen, z, e), e ? { events: [e.id] } : {}) && x.fork('answer').chance(0.7)) post(`f${side}.${y}/a`, mate, t, x.fork('wait').between(40, 100), (pen, z) => granary(pen, z, x.fork('kind').chance(0.45)));
        quiet = y + 4;
      } else if (x.fork('talk').chance(0.0042)) {
        const wants = riches(lore, ch.capitalOf(mate, y), y).length > 0;
        const topic = x.fork('topic').pick([...(wants ? ['gold', 'gold', 'gold'] : []), 'messenger', 'robbed']);
        const wait = x.fork('wait').between(50, 130);
        // A king who has lost all his towns is robbed where he sits.
        const towns = ch.townsOf(mate, y);
        const place = towns.length > 0 ? x.fork('place').pick(towns) : ch.capitalOf(mate, y);
        const go = (key: string, by: PolityId, days: number, nth: number, write: Mail['write']): boolean => post(`t${side}.${y}${key}`, by, t, days, write, { nth });
        const [first, second] = topic === 'gold' ? [begging, stingy] : topic === 'messenger' ? [detained, host] : [(pen: Pen<King>, z: Mail) => robbed(pen, z, place), (pen: Pen<King>, z: Mail) => police(pen, z, place)];
        if (go('', side, 0, 0, first) && x.fork('answer').chance(0.65) && go('/a', mate, wait, 0, second) && x.fork('again').chance(0.4)) go('/2', side, wait * 2 + 60, 1, first);
        quiet = y + 5;
      }
    }
  }
  return out;
}

/** Whether a letter still reached a palace in which somebody could read it. */
function arrives(d: Desk, m: Mail): boolean {
  return d.lore.ch.inhabited(m.at, m.year) && d.lore.spans(m.at).some((x) => x.from <= m.year + 30 && m.year < x.to);
}

export function courts(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const seats = [...new Set(ch.town(town).rule.map((x) => x.polity))].filter((x) => x >= 0 && ch.state(x).capital.some((y) => y.settlement === town));
  const done = new Set<string>();
  for (const mine of seats)
    for (const q of circle(lore, mine)) {
      const [lo, hi] = mine < q ? [mine, q] : [q, mine];
      if (done.has(`${lo}.${hi}`)) continue;
      done.add(`${lo}.${hi}`);
      for (const m of mailOf(d, lo, hi)) {
        const draft = m.from === town;
        if (!draft && m.at !== town) continue;
        const reached = arrives(d, m);
        if (draft ? !lore.rng.fork('kept', m.key).chance(reached ? 0.14 : 0.7) : !reached) continue;
        const gods = lore.patron(m.from);
        d.add({
          key: draft ? `${m.key}/draft` : m.key, genre: 'letter-royal', year: m.year, day: m.day, place: 'palace', voice: m.by, to: m.to, events: m.events, scribe: clerkOf(d, m), care: draft ? 0.3 : 0.55,
          comm: m.comm ?? d.chancery(m.year, m.from),
          ...(draft ? (reached ? { copy: { at: m.at, key: m.key } } : {}) : { from: m.from }),
          write: (page, s) => m.write(new Pen(page, s, m.by, gods, m.nth), m),
        });
      }
    }
}

function clerkOf(d: Desk, m: Mail): ReturnType<Desk['clerk']> {
  const who_ = d.folk.officer(`${m.from}/palace`, 'scribe', m.from, m.year);
  const rng: Rng = d.lore.rng.fork('hand', who_.ref.id);
  return { training: rng.range(0.6, 0.98), care: rng.range(0.35, 0.9), hand: who_.ref.id };
}
