/**
 * Private letters: the phrases everybody uses, the ones only this man uses, and what he does when nobody answers. A `Pen`
 * belongs to one writer and one letter; what stays the same between his letters comes from his `Tone`.
 */
import type { EventId, HEvent, HEventType, NameRef } from '../history/types.ts';
import type { Scene } from './desk.ts';
import { sum } from './economy.ts';
import { called, son, type Small, type Tone } from './folk.ts';
import type { Rank } from './formulary.ts';
import type { God } from './gods.ts';
import type { Page } from './page.ts';
import type { Clause, ConceptId, Named, NP, Utterance } from './say.ts';
import {
  a, about, against, along, and, andThen, as, asIf, asks, at, before, both, but, c, can, cannot, did, do_, does, doing, dont, during, ere, for_, from, gap, has, he, I, if_, is, isit, it, like, may, mayBe,
  mayNot, more, my, named, not, of, on, our, pl, price, r, s, since, some, someone, soThat, that, the, the_, thepl, they, this1, this_, through, to, under, until, wants, was, we, when,
  where, will, with_, you, your,
} from './say.ts';
import { stateName, tale, townName } from './tidings.ts';

export type Line = Clause | Utterance;
/** Things somebody might say on a matter, each in one or more sentences; what does not fit the case is left out. */
export type Pool = readonly (readonly Line[] | false | undefined)[];

/** A question for something: "What shall I eat?" */
export const ask_ = (what: NonNullable<Clause['ask']>, x: Clause): Clause => ({ ...x, mood: 'q', ask: what });
export const others: NP = c('person', { count: 'other', num: 'pl', def: true });
export const that_: NP = { ...it, dem: 'that' };
const nobody = some('no', 'person');
const lastYear = c('year', { adj: ['last'] });
/** "my brother Karu" */
export const kin = (id: ConceptId, w: Small, whose: NP = I): NP => c(id, { of: whose, appos: [named(w)] });
const man = he({ sex: 'm' });

/** Turns of phrase, one to a person: that is how his wife knows that it is really he who writes. */
const PETS: ((god: NP) => Line)[] = [
  () => does('know', thepl('god'), it),
  () => is(I, a('child'), not),
  () => is(my('word'), 'true'),
  () => does('know', you, I),
  () => isit(I, a('dog')),
  () => is(my('heart'), 'sick'),
  () => has('say', I, it),
  () => dont('laugh'),
  (g) => isit(that_, 'good', at(of('eye', g, { num: 'pl' }))),
  (g) => mayBe(g, my('witness')),
  () => ask_('what', does('do', I)),
  () => will('say', I, it, not, 'again'),
];

/** What one writes to somebody who does not answer, by temper. */
const UNANSWERED: Record<'blunt' | 'pious' | 'anxious' | 'dry', Pool> = {
  blunt: [[ask_('why', does('be-silent', you))], [do_('open', your('mouth'))], [but(has('answer', the('wall'), I), has('answer', you, I, not))]],
  pious: [[does('ask', I, the('god'), about(you), 'daily')], [may('open', the('god'), your('hand'))]],
  anxious: [[isit(you, 'sick')], [cannot(I, 'sleep')], [both(does('stand', I, at(the('gate')), 'daily'), does('ask', I, thepl('traveller'), about(you)))]],
  dry: [[isit(you, 'dead'), do_('write', r(I), if_(is(you, 'dead')))], [but(has('learn', my('dog'), some(3, 'word')), has('write', you, some('no', 'word')))], [is(c('ink'), 'cheap')]],
};

/** What people add to a piece of news. */
const REMARKS: Partial<Record<HEventType, Pool>> = {
  war: [[do_('buy', c('grain'), ere(does('hear', others, it)))], [does('know', nobody, the('cause'))], [does('sing', thepl('soldier'), at(the('street')))]],
  battle: [[does('weep', thepl('mother'))], [has('close', thepl('merchant'), of('door', they, { num: 'pl' }))]],
  sack: [[did('see', a('traveller'), the('smoke'))], [does('come', pl('person'), along(pl('bed')))], [mayNot('see', we, that_)]],
  siege: [[is(c('bread'), 'expensive', 'there')], [does('come', some('no', 'news'), from(the('town')))]],
  conquest: [[is(the('king', { adj: ['new'] }), like(the('king', { adj: ['old'] })))], [will('pay', we, the('tax'), 'still')]],
  raid: [[do_('to-guard', the('sheep', { num: 'pl' }))]],
  death: [[andThen(did('weep', we), did('drink', we))], [does('know', nobody, asks('who', will('reign', it)))]],
  accession: [[does('say', others, that(is(man, 'just'))), does('say', they, that_, 'always')], [does('know', nobody, of('mother', man))]],
  rebellion: [[dont('speak', about(it), at(the('street')))]],
  treaty: [[can(thepl('merchant'), 'come', 'again')], [does('believe', my('father'), it, not)]],
  marriage: [[was(c('beer'), at(c('street', { count: 'every' })))]],
  erasure: [[dont('say', of('name', man))]],
  tribute: [[does('have', the('king'), c('gold'), 'now'), does('have', we, the('tax'))]],
  building: [[did('take', they, my('donkey'), for_(it))], [does('carry', we, pl('brick'), 'daily')]],
  cult: [[does('need', thepl('priest'), pl('sheep'), 'again')]],
  famine: [[do_('buy', c('grain'))], [does('sell', pl('person'), of('child', they, { num: 'pl' }))]],
  plague: [[dont('drink', from(the('well')))], [dont('come', 'now')], [does('greet', nobody, of('neighbour', man))]],
  flood: [[is(my('field'), under(c('water')))], [is(pl('fish'), at(the('garden')))]],
  quake: [[does('sleep', we, at(the('field')))], [is(the('wall', { of: our('house') }), 'crooked')]],
  eclipse: [[did('strike', thepl('woman'), pl('pot'), until(did('return', the('light'))))], [did('sit', my('mother'), under(the('table')))], [did('be-silent', thepl('dog'))]],
  comet: [[does('say', thepl('priest'), that(is(it, a('sign'))))], [is(it, 'beautiful')]],
  newstar: [[has('see', I, it, 'also')], [does('to-count', thepl('priest'), thepl('star'), 'again')]],
};

/** Whoever has a manner of his own: people of the street, and kings. */
export interface Writer extends Named {
  ref: Extract<NameRef, { t: 'small' | 'person' }>;
  tone: Tone;
}

export class Pen<W extends Writer = Small> {
  readonly p: Page;
  readonly s: Scene;
  readonly w: W;
  readonly god: God;
  /** Which letter of this writer to this reader it is, from 0. */
  readonly nth: number;

  constructor(p: Page, s: Scene, w: W, god: God, nth = 0) {
    this.p = p;
    this.s = s;
    this.w = w;
    this.god = god;
    this.nth = nth;
  }

  /** Address and greeting. Who is angry leaves out the greeting. */
  open(rank: Rank, you_: NP, me: NP, cold = false): this {
    this.s.f.address(this.p, me, you_);
    const also = this.w.tone.pious > 0.6 ? this.s.gods.find((g) => !this.s.lore.sameGod(g.deity, this.god.deity)) : undefined;
    if (!cold) this.s.f.greet(this.p, also ? [this.god, also] : [this.god], rank);
    return this;
  }

  say(...xs: (Line | false | undefined)[]): this {
    for (const x of xs) if (x) this.p.say(x);
    return this;
  }

  /** Some of what this person could say on a matter, in the given order. The next letter takes up what this one left out. */
  some(n: number, topic: string, pool: Pool): this {
    const order = this.s.lore.rng.fork('pen', this.w.ref.id, topic).shuffle(pool.map((_, i) => i)).filter((i) => pool[i]);
    const from_ = order.length > 0 ? (this.nth * n) % order.length : 0;
    [...order.slice(from_), ...order.slice(0, from_)].slice(0, n).sort((x, y) => x - y).forEach((i) => this.say(...(pool[i] as readonly Line[])));
    return this;
  }

  /** The words nobody else would have written. */
  pet(p = 0.5): this {
    if (this.s.rng.fork('pet').chance(p)) this.say(PETS[this.w.tone.pet % PETS.length]!(named(this.god)));
    return this;
  }

  silence(n = 1): this {
    const { tone } = this.w;
    const temper = (['blunt', 'pious', 'anxious', 'dry'] as const).reduce((x, y) => (tone[y] > tone[x] ? y : x));
    return this.some(n, 'silence', UNANSWERED[temper]);
  }

  /** What is talked about where the writer lives. Returns the event he told of. */
  news(p = 0.4, skip: readonly EventId[] = []): HEvent | undefined {
    const rng = this.s.rng.fork('news');
    if (!rng.chance(p)) return undefined;
    const { lore, town, year } = this.s;
    const known = lore.ch.eventsKnownAt(town, year, 1).filter((x) => x.event.weight > 0.2 && !skip.includes(x.event.id) && REMARKS[x.event.t] && (x.event.year < year || lore.dayOf(x.event) <= this.s.day));
    const hit = rng.pickWeighted(known, (x) => x.event.weight);
    if (!hit) return undefined;
    const e = hit.event;
    const seen = hit.km < 25;
    const words = tale(lore, e, { rng, here: town });
    if (!words) return undefined;
    this.p.say({ ...words[0], evid: seen ? 'seen' : 'heard' }).true('event', { event: e.id });
    if (words[1] && rng.chance(0.4)) this.p.say({ ...words[1], evid: seen ? 'seen' : 'heard' });
    this.some(1, e.t, REMARKS[e.t]!);
    return e;
  }

  close(rank: Rank): this {
    this.s.f.close(this.p, [this.god], rank);
    return this;
  }
}

// -- What they write about --------------------------------------------------------------------------------------------

export interface Camp {
  to: Small;
  /** "mother", "wife": what the reader is to the writer. */
  as: ConceptId;
  war: Extract<HEvent, { t: 'war' }>;
  siege?: Extract<HEvent, { t: 'siege' }>;
  battle?: Extract<HEvent, { t: 'battle' }>;
  /** Somebody at home to whom he would leave his field. */
  heir: Small;
  brother: Small;
}
export function fromCamp(pen: Pen, x: Camp): void {
  const { p, s, w } = pen;
  const foe = x.war.attacker === s.polity ? x.war.defender : x.war.attacker;
  p.title = `${s.call(named(w))}, a soldier, to his ${x.as}`;
  pen.open('equal', kin(x.as, x.to), named(w));
  if (x.siege) p.say(has('sit', we, before(the('wall', { of: townName(x.siege.settlement) })), during(some(Math.max(1, x.siege.months), 'month')))).true('event', { event: x.siege.id }, s.tell(x.siege));
  else p.say(doing('march', we, against(stateName(foe)))).true('event', { event: x.war.id }, s.tell(x.war));
  const b = x.battle;
  if (b) {
    const lost = b.loser === s.polity;
    p.say(did('fight', we, before(townName(b.near)))).true('event', { event: b.id }, s.tell(b));
    if (lost && s.king) p.say(does('write', the('king'), that(did('defeat', we, they))), did('stand', I, 'there')).claim('event', 'true', `${s.tell(b)} The soldier is right and his king is not.`, { event: b.id });
    else pen.some(1, 'after', [[is(I, 'living')], [did('fall', the('man', { rel: did('sleep', gap(), at(of('side', I))) }))], [has('wash', I, my('spear')), has('wash', I, my('hand', { num: 'pl' }), not)]]);
  }
  const season = s.lore.season(s.lore.cell(s.town), s.day);
  pen.some(3, 'camp', [
    [is(my('sandal', { num: 'pl' }), 'dead')],
    season === 'winter' && [is(thepl('night'), 'cold'), do_('send', a('blanket'), r(I))],
    [both(is(the('bread'), 'hard'), is(the('beer'), 'thin'))],
    [does('say', the('commander'), that(will('return', we, ere(does('begin', the('harvest')))))), did('say', man, it, 'also', on(lastYear))],
    [does('sing', thepl('enemy'), on(the('night'))), more(of('song', they, { num: 'pl' }), 'good', our('song', { num: 'pl' }), 'pres')],
    [dont('sell', my('dog'))],
    [do_('give', my('field'), r(named(x.heir)), if_(does('die', I)))],
    [do_('say', r(kin('brother', x.brother)), that(can(man, 'wear', my('cloak')))), cannot(man, 'keep', it)],
    s.king && [has('see', I, the('king')), is(he(s.king), 'small')],
    [has('say', nobody, r(we), asks('why', has('come', we)))],
    [both(does('live', a('man'), at(my('tent'))), does('speak', man, about(a('donkey')), on(the('night'))))],
  ]);
  pen.pet().close('equal');
}

export interface Home {
  husband: Small;
  wife: Small;
  child: Small;
  rival: Small;
  mother: Small;
}
export function fromWife(pen: Pen, x: Home): void {
  const { p, s, w } = pen;
  const season = s.lore.season(s.lore.cell(s.town), s.day);
  p.title = `${s.call(named(w))} to her husband`;
  pen.open('equal', kin('husband', x.husband), kin('wife', w, you), w.tone.blunt > 0.75);
  const kid = he(x.child);
  pen.some(4, 'wife', [
    [did('depart', you, on(c(season))), is(it, c(season), 'again')],
    [is(some('no', s.eco.staple), at(the('house'))), has('sell', I, the('mirror'))],
    [both(did('come', the('rain'), through(the('roof'))), did('close', I, the('hole'), with_(your('cloak'))))],
    [does('call', kin('child', x.child, we), c('stranger', { count: 'every' }), as(c('father')))],
    [does('say', pl('person'), that(does('have', you, a('wife'), 'there'))), do_('write', r(I), that(is(it, 'true', not)))],
    [both(did('come', named(x.rival)), did('request', he(x.rival), the('silver'), r(I))), did('give', I, c('beer'), r(he(x.rival)))],
    [but(does('write', you, about(c('cloth'))), does('write', you, not, that(doing('come', you))))],
    [is(the('bed'), 'wide')],
    [does('sleep', I, like(a('widow')))],
    [both(is(your('mother'), 'healthy'), does('complain', he(x.mother), 'daily'))],
    [does('ask', kid, that(where(you))), ask_('what', does('say', I, r(kid)))],
    [do_('to-fear', the('god'))],
  ]);
  pen.pet();
  pen.news(0.35);
  p.say(s.rng.chance(0.6) ? do_('come') : do_('come', when(does('see', you, this1('letter')))));
}

export interface Trip {
  wife: Small;
  carrier: Small;
  rival: Small;
  /** Ounces sent home. */
  silver: number;
  gift: ConceptId;
}
export function fromHusband(pen: Pen, x: Trip): void {
  const { p, s, w } = pen;
  const cell = s.lore.cell(s.town);
  p.title = `${s.call(named(w))} to his wife`;
  pen.open('equal', kin('wife', x.wife), named(w));
  p.say(does('send', I, s.eco.pay(x.silver, s.year), r(you), along(called(x.carrier, 'trade')))).true('quantity');
  p.say(s.rng.fork('seal').chance(0.5) ? is(it, under(my('seal'))) : do_('weigh', it, before(he(x.carrier))));
  pen.some(3, 'husband', [
    [dont('weave', c('cloth', { adj: ['thick'] }), since(does('buy', nobody, it, 'here')))],
    [dont('weep')],
    [do_('to-guard', and(thepl('tablet'), thepl('child')))],
    [has('buy', I, a(x.gift), for_(you)), both(is(it, 'small'), was(the('profit'), 'small', 'also'))],
    s.lore.planet.coastal[cell] === 1 ? [will('come', I, when(does('turn', the('wind'))))] : [will('come', I, when(does('leave', the('snow'), the('pass'))))],
    [dont('hear', named(x.rival))],
    [do_('repair', the('roof'), ere(does('come', c('winter'))))],
    [dont('believe', c('traveller', { count: 'every' }))],
    [is(c('cloth'), 'cheap', 'here'), has('come', c('person', { count: 'every' }), along(c('cloth')))],
    [does('eat', I, 'alone'), does('speak', I, r(the('donkey')))],
  ]);
  pen.pet().news(0.3);
  pen.close('equal');
}

export function fromPupil(pen: Pen, x: { to: Small; as: ConceptId; mate: Small; trade: ConceptId }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))}, a pupil, to his ${x.as}`;
  pen.open('equal', c(x.as, { of: I }), named(w));
  pen.some(4, 'pupil', [
    [did('strike', the('teacher'), I, since(did('speak', I))), did('strike', man, I, 'then', since(did('be-silent', I)))],
    [does('to-hurt', my('hand'), I)],
    [can(I, 'write', some(s.rng.between(3, 9) * 40, 'sign')), has('write', I, this1('letter'), 'alone')],
    [do_('send', a('garment'), r(I)), both(does('have', named(x.mate), some(2, 'garment')), is(of('father', he(x.mate)), a('potter')))],
    [do_('send', c('honey'), for_(the('teacher')))],
    [is(the('bread'), 'small', 'here')],
    [does('to-love', of('mother', named(x.mate)), he(x.mate)), { ...does('to-love', c(x.as, { of: I }), I), mood: 'q' }],
    [both(does('copy', we, the('list', { of: pl('fish') }), 'daily'), has('see', I, a('fish', { adj: ['living'] }), 'never'))],
    [wants(I, 'see', the('river'))],
    [but(is(named(x.mate), 'foolish'), does('sit', he(x.mate), before(I)))],
  ]);
  pen.pet(0.3).close('equal');
}

/** A father explains the world to a son who would rather drink. */
export function fromFather(pen: Pen, x: { son: Small }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} to his son at school`;
  pen.open('down', kin('son', x.son), your('father'), true);
  p.say(does('hear', I, that(does('drink', you, c('beer'), on(the('night'))))));
  pen.some(3, 'trades', [
    [has('see', I, the('smith'), at(of('fire', man))), is(of('finger', man, { num: 'pl' }), like(pl('claw', { of: a('crocodile') })))],
    [does('dwell', the('potter'), at(the('mud')), like(a('pig')))],
    [does('stand', the('fisherman'), at(the('river')), along(pl('crocodile')))],
    [does('sleep', the('soldier'), at(the('rain')))],
    [does('to-work', the('farmer'), like(of('ox', man)))],
    [does('carry', the('builder'), pl('brick'), until(does('break', of('back', man))))],
    [does('see', the('weaver'), the('sun'), not)],
  ]);
  p.say(does('sit', the('scribe'), under(a('roof'))), does('send', nobody, he({ sex: 'm' }), to(the('field'))));
  pen.some(1, 'father', [[does('pay', I, the('teacher')), ask_('what', does('do', you))], [do_('learn')], [do_('write', r(I)), wants(I, 'see', your('sign', { num: 'pl' }))]]);
  pen.close('down');
}

export function fromMother(pen: Pen, x: { child: Small; brother: Small; girl: Small }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} to her ${son(x.child)}`;
  pen.open('down', kin(son(x.child), x.child), your('mother'));
  pen.some(4, 'mother', [
    [{ ...does('eat', you), mood: 'q' }],
    [but(has('write', you, r(your('brother'))), has('write', you, r(I), not))],
    [has('send', I, a('cloak'), r(you)), both(do_('wear', it), dont('sell', it))],
    [is(I, 'old'), ask_('who', will('bury', it, I))],
    [but(does('say', your('father'), some('no', 'thing')), does('go', man, to(the('gate')), 'daily'))],
    x.child.sex === 'm' && [did('ask', named(x.girl, { appos: [c('daughter', { of: the('smith') })] }), about(you)), does('have', he(x.girl), some('no', 'husband'), 'still')],
    [does('pray', I, 'daily', for_(you)), is(the('god'), 'tired')],
    [both(was(I, 'sick'), did('write', nobody, r(you), about(it)))],
    [does('seek', your('dog'), you, 'daily')],
    [did('to-fear', you, the('thunder'), when(was(you, 'small'))), { ...does('to-fear', you, it, 'still'), mood: 'q' }],
  ]);
  pen.pet(0.35).news(0.25);
  pen.close('down');
}

export function fromBrother(pen: Pen, x: { brother: Small; rival: Small }): void {
  const { p, s, w } = pen;
  const old = he({ sex: 'm' });
  p.title = `${s.call(named(w))} to ${s.call(kin('brother', x.brother, he(w)))}`;
  pen.open('equal', kin('brother', x.brother), named(w), w.tone.blunt > 0.5);
  pen.some(4, 'brother', [
    [both(did('take', you, the('ox')), did('leave', you, the('debt'), r(I)))],
    [both(does('eat', our('father'), at(my('table'))), does('eat', old, your('share'), 'also'))],
    [does('say', you, that(does('have', you, some('no', 'silver')))), has('see', pl('person'), you, along(a('cloak', { adj: ['new'] })))],
    [but(is(the('field'), c('field', { of: we })), did('reap', you, it, 'alone'))],
    [will('eat', thepl('judge'), the('field'), if_(does('go', we, before(thepl('judge')))))],
    [do_('give-back', my('plough'))],
    [both(did('ask', our('mother'), about(you)), did('say', I, that(was(you, 'healthy')))), did('to-lie', I)],
    [is(I, your('brother')), was(I, your('brother'), 'also', on(lastYear))],
    [does('laugh', named(x.rival), about(we))],
  ]);
  pen.pet();
  pen.close('equal');
}

/** Married into a house where nobody speaks as at home. */
export function fromDaughter(pen: Pen, x: { to: Small; as: ConceptId; price: number; abroad: boolean; child?: Small }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} to her ${x.as}`;
  pen.open('equal', kin(x.as, x.to), c('daughter', { of: you, appos: [named(w)] }));
  pen.some(4, 'daughter', [
    x.abroad && [does('speak', nobody, our('language'), 'here')],
    [does('to-count', my('mother-in-law'), the('bread'))],
    x.child && [has('give-birth', I, a(son(x.child))), does('have', he(x.child), of('ear', your('father'), { num: 'pl' }))],
    [did('give', you, I, price(s.eco.pay(x.price, s.year))), does('to-count', I, it, on(the('night')))],
    [does('to-smell', I, our('field'), when(does('to-rain', undefined)))],
    [is(the('road'), 'short'), do_('come')],
    [does('rise', the('sun'), 'here', from(the('side', { adj: ['false'] })))],
    [is(my('husband'), 'good'), is(he({ sex: 'm' }), at(the('road')), 'always')],
    [do_('send', of('seed', our('fig'), { num: 'pl' }), r(I))],
    [does('call', they, I, as(the('stranger')))],
  ]);
  pen.pet(0.35).news(0.25);
  pen.close('equal');
}

/** Somebody small writes to somebody who can help. */
export function petition(pen: Pen, x: { to: Small; office: ConceptId; thief: Small; ox: ConceptId; children: number }): void {
  const { p, s, w } = pen;
  const lord = my('lord');
  p.title = `${s.call(named(w))} asks ${s.call(the(x.office))} for help`;
  s.f.address(p, named(w, { appos: [your('servant')] }), my('lord', { appos: [the(x.office)] }));
  s.f.greet(p, [pen.god], 'up', lord);
  p.say(has('take', called(x.thief, 'trade'), my(x.ox))).true('ownership');
  pen.some(3, 'petition', [
    [both(has('pay', I, the('tax')), does('know', he(x.thief), it))],
    [has('stand', I, before(a('judge')), 'never')],
    [both(does('have', I, and(some(1, w.sex === 'm' ? 'wife' : 'husband'), some(x.children, 'child'))), cannot(they, 'eat', c('justice')))],
    [both(did('go', I, to(the('overseer'))), did('send', the('overseer'), I, to(the('scribe')))), did('send', the('scribe'), I, to(the('overseer')))],
    [may('say', lord, some(1, 'word')), is(of('word', lord), a(x.ox))],
    [does('send', I, some(2, 'goose'), r(lord)), is(it, a('gift'), not)],
    [does('laugh', he(x.thief), about(I), at(the('street')))],
  ]);
  pen.pet(0.3).close('up');
}

/** Whoever owns a field elsewhere writes to the man who has to look after it. */
export function toSteward(pen: Pen, x: { steward: Small; rival: Small }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} instructs his overseer`;
  pen.open('down', named(x.steward, { appos: [c('overseer')] }), named(w), w.tone.blunt > 0.4);
  const beast = s.rng.pick(s.eco.beasts(s.year));
  pen.some(4, 'steward', [
    [do_('to-plough', the('field', { rel: is(gap(), at(of('side', the('canal')))) }), ere(does('come', the('new-moon'))))],
    [dont('give', the('donkey'), r(named(x.rival)), 'again', since(did('return', it, along(a('wound')))))],
    [both(do_('to-count', thepl('goose')), do_('write', the('number'), r(I))), has('to-count', I, they, 'also')],
    [both(do_('sell', the(beast, { adj: ['old'] })), dont('say', that(is(it, 'old'))))],
    [dont('write', r(I), that(has('fall', the('wall')))), do_('write', that(does('stand', it, 'again')))],
    [but(do_('give', c('beer'), r(thepl('worker'))), dont('drink', it, along(they)))],
    [has('to-count', I, thepl('jar', { of: the('storehouse') }))],
    [do_('sow', c(s.eco.staple), ere(does('come', the('rain'))))],
    [do_('close', the('canal'), on(the('night')), since(does('steal', our('neighbour'), c('water'))))],
  ]);
  pen.pet(0.4);
  pen.close('down');
}

export function fromPhysician(pen: Pen, x: { to: Small; sick: Small }): void {
  const { p, s, w } = pen;
  const h = he(x.sick);
  p.title = `${s.call(named(w))} on the sickness of ${s.call(named(x.sick))}`;
  pen.open('equal', named(x.to), called(w, 'trade'));
  p.say(has('see', I, named(x.sick)));
  p.say(s.rng.pick([both(does('cough', h), is(of('skin', h), 'hot')), does('to-hurt', of('belly', h), h), is(of('foot', h), 'thick'), does('drink', h, not), does('sleep', h, on(the('day')))]));
  const cure = s.rng.pick([and(c('garlic'), c('beer')), and(c('honey'), c('oil')), of('bark', a('willow')), of('gall', a('goat')), c('broth')]);
  p.say(both(do_('cook', cure), do_('give', it, r(h), on(c('morning', { count: 'every' })))));
  pen.some(3, 'physician', [
    [both(is(it, c('sign', { adj: ['good'] }), if_(does('request', h, c('meat')))), do_('write', r(I), if_(does('request', h, the('priest')))))],
    [dont('open', the('window'))],
    [do_('wash', of('hand', you, { num: 'pl' }))],
    [will('come', I, when(does('sink', the('river'))))],
    [does('know', I, the('sickness'), not)],
    [may('say', nobody, r(h), that(is(it, 'bad')))],
    [is(my('price'), some(1, 'goose')), will('take', I, it, 'also', if_(does('die', h)))],
  ]);
  pen.close('equal');
}

/** To somebody who can no longer be angry, and is. */
export function toTheDead(pen: Pen, x: { dead: Small; as: ConceptId; sick: Small }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} to his dead ${x.as}`;
  s.f.address(p, named(w), c(x.as, { of: I, adj: ['dead'], appos: [named(x.dead)] }));
  p.say(ask_('what', { ...has('do', I), r: you }));
  pen.some(4, 'dead', [
    [did('bury', I, you, along(and(your('mirror'), your('necklace'))))],
    [does('pour', I, c('water'), for_(you), on(c('new-moon', { count: 'every' })))],
    [is(kin(son(x.sick), x.sick, we), 'sick'), do_('leave', he(x.sick), if_(is(it, you)))],
    [did('do', you, that_, 'never', when(was(you, 'living')))],
    [has('sell', I, your('garment', { num: 'pl' }), not)],
    [did('take', I, c('wife', { count: 'other', num: 'sg' }), not), does('cook', the('woman', { rel: does('live', gap(), at(my('house'))) }), 'only')],
    [will('come', I), will('speak', we, 'then')],
    [do_('speak', about(we), before(the('god', { of: the('underworld') })))],
    [did('see', I, you, at(a('dream'))), did('be-silent', you)],
  ]);
  pen.pet(0.4);
}

export function invitation(pen: Pen, x: { to: Small; reason: Clause; day: number; brother: Small }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} invites ${s.call(named(x.to))}`;
  pen.open('equal', named(x.to), named(w));
  p.say(x.reason, do_('come', on(s.f.dayNP(s.year, x.day))));
  pen.some(2, 'invite', [
    [do_('bring', your('flute')), do_('leave', kin('brother', x.brother, you), at(the('house')))],
    [do_('bring', your('cup'))],
    [will('tell', my('father-in-law'), the('story', { of: the('bear') })), do_('come', when(has('finish', man, it)))],
    [has('buy', I, s.eco.amount(s.eco.drink(s.year), s.rng.between(4, 12)))],
    [will('sing', nobody)],
    [does('ask', my('wife'), about(your('wife')))],
  ]);
  pen.close('equal');
}

/** Between neighbours: three lines on a sherd. */
export function note(pen: Pen, x: { to: Small; other: Small }): void {
  const { p, s, w } = pen;
  const t = s.rng.pick(['pot', 'goose', 'beer', 'dog', 'wall'] as const);
  p.title = `A note about a ${t}`;
  p.line(undefined, to(named(x.to)));
  if (t === 'pot') p.say(did('borrow', you, my('cauldron'), on(the('new-year'))), is(it, c('harvest'), 'now'));
  else if (t === 'goose') p.say(is(your('goose'), at(my('garden'))), will('sit', it, at(my('pot')), on(c('day', { ord: 3 }))));
  else if (t === 'beer') p.say(do_('give', s.eco.amount('beer', 2), r(the('man', { rel: does('bring', gap(), this1('letter')) }))), do_('give', it, r(he({ sex: 'm' })), not, s.eco.amount('beer', 3)));
  else if (t === 'dog') p.say(does('shout', your('dog'), on(the('night'))), does('shout', my('wife'), on(the('day'))), cannot(I, 'sleep'));
  else p.say(does('lean', your('wall'), against(my('wall'))), do_('repair', it, ere(does('to-rain', undefined))));
  p.line(named(w));
}

export function recommendation(pen: Pen, x: { to: Small; who: Small; as: ConceptId }): void {
  const { p, s, w } = pen;
  const h = he(x.who);
  p.title = `${s.call(named(w))} recommends ${s.call(named(x.who))}`;
  pen.open('equal', named(x.to), named(w));
  p.say(is(the('man', { rel: does('bring', gap(), this1('letter')) }), kin(x.as, x.who))).true('kinship');
  p.say(do_('to-help', h));
  pen.some(2, 'recommend', [
    [dont('lend', c('silver'), r(h))],
    [is(h, 'clever'), does('say', h, it, 'daily')],
    [is(h, 'strong'), does('eat', h, like(a('ox')))],
    [can(h, 'write'), cannot(h, 'to-count')],
    [do_('do', it, for_(I))],
    [will('do', I, it, 'also', for_(your('son')))],
  ]);
  pen.close('equal');
}

/** Two people who should not write to each other. */
export function love(pen: Pen, x: { to: Small }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} to ${s.call(named(x.to))}`;
  p.line(undefined, to(named(x.to)));
  pen.some(3, 'love', [
    [is(I, at(the('well')), when(does('rise', the('moon'))))],
    [is(your('face'), before(my('eye', { num: 'pl' })))],
    [both(does('go', I, to(the('well')), 'daily'), does('believe', my('mother'), that(is(we, 'thirsty'))))],
    [does('believe', my('mother'), that(does('seek', I, the('goat'))))],
    [dont('look', I, at(the('temple')))],
    [do_('burn-down', this1('letter'))],
    [both(cannot(I, 'eat'), does('eat', my('brother'), my('share')))],
  ]);
  p.line(named(w));
}

export function condolence(pen: Pen, x: { to: Small; dead: Small; as: ConceptId }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} comforts ${s.call(named(x.to))}`;
  s.f.address(p, named(w), named(x.to));
  p.say(has('hear', I, that(has('die', kin(x.as, x.dead, you)))));
  p.say(did('weep', I, about(he(x.dead)), asIf(did('weep', I, about(my('brother'))))));
  p.say(can(nobody, 'do', c('thing', { def: false }), against(this_)));
  p.say(do_('comfort', others));
  pen.close('equal');
}

/** The silver has not come back. */
export function demand(pen: Pen, x: { debtor: Small; sum: NP; pledge?: NP }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} wants ${w.sex === 'f' ? 'her' : 'his'} ${s.call(c(x.sum.head.t === 'c' ? x.sum.head.id : 'silver', { def: false, num: 'pl' }))} back`;
  pen.open('equal', named(x.debtor), named(w), true);
  p.say(does('owe', you, x.sum, r(I), 'still')).true('quantity');
  p.say(both(did('come', the('harvest')), did('come', you, not)));
  pen.some(3, 'demand', [
    [but(does('greet', you, I, at(the('street'))), does('speak', you, about(c('silver')), not))],
    [does('grow', the('interest'), on(the('night'))), does('sleep', it, not)],
    [is(thepl('witness'), 'living')],
    [did('see', others, you, along(a('cloak', { adj: ['new'] })))],
    x.pledge && [will('take', I, x.pledge, if_(does('pay', you, not, ere(does('come', the('new-moon'))))))],
    [does('owe', I, c('silver'), 'also')],
    [will('go', we, before(thepl('judge')))],
    [do_('sell', your('donkey')), can(you, 'walk')],
  ]);
  pen.pet(0.6);
  pen.close('equal');
}

/** `rich` is what the lender does not know. */
export function plea(pen: Pen, x: { lender: Small; pledge?: NP; rich?: string }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} asks for time`;
  pen.open('up', my('lord', { appos: [named(x.lender)] }), named(w), false);
  p.say(does('have', I, some('no', 'silver')));
  if (x.rich) p.claim('ownership', 'false', x.rich);
  else p.true('ownership');
  pen.some(4, 'plea', [
    [did('give', the('field'), c('straw'))],
    [does('eat', my('child', { num: 'pl' }), c('grass'))],
    x.pledge && [dont('take', x.pledge), ask_('who', will('to-plough', it, if_(does('take', you, x.pledge))))],
    [both(has('sell', I, the('bed')), does('sleep', we, at(the('floor'))))],
    [does('send', I, s.eco.pay(1, s.year), r(you)), dont('to-count', sum(s.eco.pay(1, s.year)), before(the('messenger')))],
    [do_('wait', until(does('come', the('harvest'))))],
    [mayNot('write', your('child', { num: 'pl' }), this1('letter'))],
    [did('know', your('father'), my('father'))],
  ]);
  pen.pet(0.5);
  pen.close('up');
}

/** Hunger. The price in it is the price of that year. */
export function hunger(pen: Pen, x: { to: Small; famine?: Extract<HEvent, { t: 'famine' }>; price: Clause }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} asks for grain`;
  pen.open('equal', kin('brother', x.to), named(w), true);
  if (x.famine) p.say(tale(s.lore, x.famine, { rng: s.rng })![0]).true('event', { event: x.famine.id }, s.tell(x.famine));
  p.say(x.price).true('quantity');
  pen.some(4, 'hunger', [
    [has('eat', we, c('seed', { num: 'pl', def: true }))],
    [both(does('have', we, some('no', 'dog'), 'now'), does('ask', nobody, about(it)))],
    [both(do_('send', c('grain')), dont('send', pl('word')))],
    [does('eat', the_('old'), not, soThat(does('eat', thepl('child'))))],
    [has('sell', our('neighbour'), of('daughter', man))],
    [does('cook', we, c('leather'))],
    [does('live', the('mouse'), 'still'), is(it, 'thin')],
    [may('see', I, you, 'again')],
  ]);
  pen.pet(0.4);
  pen.close('equal');
}

/** Sickness in the town: stay where you are. */
export function warning(pen: Pen, x: { to: Small; as: ConceptId; plague: Extract<HEvent, { t: 'plague' }> }): void {
  const { p, s, w } = pen;
  p.title = `${s.call(named(w))} warns ${s.call(named(x.to))} not to come home`;
  pen.open('equal', kin(x.as, x.to), named(w), true);
  p.say(dont('come', to(the('house'))));
  p.say(is(c('plague'), at(townName(s.town)))).true('event', { event: x.plague.id }, s.tell(x.plague));
  pen.some(4, 'warning', [
    [has('close', we, the('door'))],
    [does('bury', nobody, the_('dead'), 'now')],
    [is(the('house', { of: our('neighbour') }), 'quiet')],
    [does('play-music', nobody, the('drum'))],
    [do_('sell', the('field'), if_(does('write', I, not, 'again')))],
    [does('say', the('priest'), that(will('cease', it, on(the('new-moon'))))), has('die', the('priest'))],
    [is(your('mother'), 'living')],
    [dont('take', this1('letter'), to(your('mouth')))],
  ]);
  pen.pet(0.3);
  pen.close('equal');
}

export function runaway(pen: Pen, x: { to: Small; slave: Small; reward: number; from: NP }): void {
  const { p, s, w } = pen;
  const h = he(x.slave);
  p.title = `${s.call(named(x.slave))} has fled`;
  pen.open('equal', kin('friend', x.to), named(w));
  p.say(has('flee', my('slave', { appos: [named(x.slave)] }))).true('event');
  p.say(does('have', h, a(s.rng.pick(['scar', 'wound'])), at(of(s.rng.pick(['forehead', 'hand', 'shoulder']), h))));
  pen.some(3, 'runaway', [
    [does('speak', h, of('language', x.from))],
    [will('say', h, that(is(h, 'free')))],
    [both(did('take', h, my('cloak')), did('go', the('donkey'), along(h)))],
    [will('pay', I, s.eco.pay(x.reward, s.year), r(the('man', { rel: does('find', gap(), h) })))],
    [dont('strike', h)],
    [does('weep', my('child', { num: 'pl' }), about(h))],
    [did('sing', h, when(did('to-work', h))), is(the('house'), 'quiet', 'now')],
  ]);
  pen.pet(0.3);
  pen.close('equal');
}
