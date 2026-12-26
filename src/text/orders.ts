/**
 * Letters within a state: what a governor writes to his king about floods, lions and prophets, and what the king writes to
 * him about workers and grain. The governor knows more than he says; now and then he says it so that it can be heard.
 *
 * Worked out from the governor's town alone; the capital asks for its half.
 */
import type { HEvent, PolityId, SettlementId } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import { seenFrom } from './chronicles.ts';
import type { Desk } from './desk.ts';
import type { Small } from './folk.ts';
import { royal } from './courts.ts';
import { ask_, Pen, that_, type Writer } from './letters.ts';
import type { Lore } from './lore.ts';
import type { Clause, ConceptId, Named, NP } from './say.ts';
import {
  I, a, about, against, and, asks, at, before, by, c, did, do_, does, dont, during, ere, for_, from, gap, got, has, he, if_, is, isit, it, may, my, named, not, of, on, our, pl, price, r, rel, since, some, that, the, the_, thepl, they, this1, through, to,
  wants, was, we, when, where, who, will, with_, you, your,
} from './say.ts';
import { dark, tale, townName } from './tidings.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

interface Post {
  key: string;
  /** From the governor to the king, or the other way. */
  up: boolean;
  governor: Small;
  king: Named;
  polity: PolityId;
  /** The governor's town and the king's. */
  town: SettlementId;
  seat: SettlementId;
  year: number;
  day: number;
  nth: number;
  events: number[];
  about: string;
  write(pen: Pen<Writer>, x: Post): void;
}

const nobody = some('no', 'person');
const man = he({ sex: 'm' });
const she = he({ sex: 'f' });
const lord = my('lord');
const ours = (id: ConceptId): NP => of(id, we);

/** The event itself, as the governor saw it. */
function tell(pen: Pen<Writer>, x: Post, e: HEvent, n: number): void {
  pen.p.say(...(tale(pen.s.lore, e, { ours: x.polity, here: x.town, rng: pen.s.rng.fork('tale') }) ?? []).slice(0, n)).true('event', { event: e.id });
}
const number = (pen: Pen<Writer>, key: string, from_: number, to_: number, step = 1): number => pen.s.rng.fork(key).between(from_, to_) * step;

// -- Upwards ----------------------------------------------------------------------------------------------------------

type Reported = 'flood' | 'plague' | 'raid' | 'siege' | 'quake' | 'eclipse' | 'building' | 'rebellion';
/** What has happened in the town, and what he has done about it, which is always enough. */
const REPORTS: { [K in Reported]: (pen: Pen<Writer>, x: Post, e: Of<K>) => void } = {
  flood: (pen, x, e) => {
    tell(pen, x, e, 1);
    pen.some(3, 'flood', [
      [did('call', I, the('people')), did('carry', they, c('earth', { def: false }), during(some(number(pen, 'days', 3, 9), 'day')))],
      [got('break', the('dam'), at(some(number(pen, 'holes', 2, 5), 'place')))],
      [is(c('water'), at(the('palace'))), is(the('archive'), 'dry')],
      [will('repair', I, the('dam'), ere(does('rise', the('river'), 'again')))],
      [do_('send', some(number(pen, 'men', 2, 9, 10), 'worker'), r(I)), do_('send', c('reed'), r(I))],
      [does('say', thepl('elder'), that(has('see', they, that_, 'never')))],
    ]);
  },
  plague: (pen, x, e) => {
    tell(pen, x, e, 1);
    pen.some(3, 'plague-report', [
      [may('drink', nobody, from(the('cup', rel(does('drink', the_('sick'), from(gap()))))))],
      [has('close', I, the('gate'))],
      [does('bury', we, the_('dead'), 'outside'), does('dig', thepl('soldier'), the('pit'))],
      [dont('come', to(townName(x.town)))],
      [does('lie-down', a('woman', { adj: ['sick'] }), at(ours('house'))), does('go', nobody, to(she))],
      [has('die', my('scribe')), does('write', I, 'now')],
    ]);
  },
  raid: (pen, x, e) => {
    tell(pen, x, e, 2);
    pen.some(2, 'raid', [
      [did('pursue', we, they, during(some(3, 'day')))],
      [did('find', we, of('ash', they)), was(it, 'warm', 'still')],
      [has('catch', I, some(number(pen, 'caught', 1, 6), 'person', { of: they })), does('say', they, that(did('do', c('person', { count: 'other', num: 'pl' }), it)))],
      [do_('send', some(number(pen, 'men', 2, 10, 10), 'soldier'), r(I))],
      [does('sleep', thepl('shepherd'), at(the('town')))],
    ]);
  },
  siege: (pen, x, e) => {
    pen.say(does('stand', the('army', { of: c('enemy', { def: true }) }), before(ours('gate')))).p.true('event', { event: e.id, settlement: x.town });
    pen.some(3, 'siege', [
      [does('eat', we, thepl('donkey'))],
      [is(the('well'), 'deep'), is(the('granary'), 'empty')],
      [does('throw', the('people'), pl('stone'), from(the('wall')))],
      [do_('come', before(the('new-moon')))],
      [does('go-down', this1('messenger'), from(the('wall')), on(c('night')), with_(a('rope')))],
    ]);
  },
  quake: (pen, x, e) => {
    tell(pen, x, e, 2);
    pen.some(2, 'quake', [
      [does('sleep', the('people'), at(the('field')))],
      [is(the('granary'), 'whole')],
      [does('dig', we, 'still'), does('hear', we, some('no', 'voice'), 'now')],
      [do_('send', and(c('timber'), pl('builder')), r(I))],
    ]);
  },
  eclipse: (pen, x, e) => {
    const { s, p } = pen;
    p.say({ ...dark(e.kind, seenFrom(s.lore, x.town, e)), obl: [on(s.f.dayNP(e.year, e.day))] }).true('date', { event: e.id });
    pen.some(3, 'eclipse', [
      [did('shout', the('people')), did('strike', they, thepl('drum'))],
      [ask_('what', does('do', I))],
      [did('ask', I, the('diviner')), did('weep', man)],
      [does('say', the('people'), that(did('return', the('light'), since(did('strike', they, thepl('drum'))))))],
      [did('to-sacrifice', I, some(7, 'sheep'), r(named(s.gods[0]!)), for_(of('life', lord)))],
    ]);
  },
  building: (pen, x, e) => {
    const kinds: readonly string[] = ['temple', 'palace', 'wall', 'canal', 'granary', 'tomb', 'bridge', 'harbour'];
    pen.say(does('grow', the(kinds.includes(e.what) ? (e.what as ConceptId) : 'house', rel(did('to-order', lord, gap()))), 'daily')).p.true('event', { event: e.id });
    pen.some(3, 'building', [
      [is(the('beam'), 'short'), does('say', the('carpenter'), that(is(the('house'), 'long')))],
      [did('fall', a('stone')), will('bury', I, some(2, 'worker'), 'today')],
      [do_('send', c('timber'), r(I))],
      [has('steal', the('overseer'), some(number(pen, 'bricks', 2, 9, 100), 'brick')), has('build', man, a('house', { adj: ['small'] }))],
      [has('receive', thepl('worker'), some('no', 'bread'), during(some(3, 'day'))), does('sit', they, at(the('shadow')))],
      [has('make', we, some(number(pen, 'made', 2, 30, 1000), 'brick'))],
    ]);
  },
  // Written some weeks before.
  rebellion: (pen, x, e) => {
    pen.say(is(the('town'), 'quiet')).p.claim('event', 'false', `${e.year > pen.s.year ? 'It was not. In the next year:' : 'It was not.'} ${pen.s.tell(e)}`, { event: e.id, settlement: x.town });
    pen.some(2, 'quiet', [
      [does('to-love', the('people'), the('king'))],
      [does('stand', pl('man'), at(the('market')), on(the('evening'))), does('say', they, that(does('speak', they, about(the('harvest')))))],
      [dont('send', pl('soldier')), is(c('bread'), 'expensive', 'here')],
      [does('buy', the('smith'), c('copper', { count: 'many' })), does('say', man, that(does('make', man, pl('sickle'))))],
    ]);
  },
};

interface Matter {
  about: string;
  write(pen: Pen<Writer>, x: Post): void;
}

/** What a governor writes about when nothing is the matter. */
const CARES: readonly Matter[] = [
  {
    about: 'about a wild beast',
    write: (pen) => {
      const { s, p } = pen;
      const { beast } = s.eco;
      const rng = s.rng.fork('beast');
      p.say(rng.pick([does('sit', a(beast), at(the('roof', { of: a('house') }))), does('sleep', a(beast), at(the('granary'))), did('go', a(beast), to(the('temple'))), does('stand', a(beast), before(the('well')))]));
      pen.some(rng.between(1, 2), 'beast', [
        [did('throw', we, a('dog'), r(it)), did('eat', the(beast), the('dog')), did('stay', it)],
        [has('eat', it, a('shepherd')), did('leave', it, the('sandal', { num: 'pl' }))],
        [does('sit', the('people'), at(pl('tree')))],
        [did('go', the('priest'), to(it)), did('return', man, 'quickly')],
        [is(it, 'old'), does('cough', it)],
      ]);
      p.say(is(thepl(beast), for_(the('king'))), ask_('what', does('do', I)));
    },
  },
  {
    about: 'about a prophet',
    write: (pen, x) => {
      const { s, p } = pen;
      const god = named(s.gods[0]!);
      const war = s.lore.ch.eventsOfState(x.polity).find((e): e is Of<'war'> => e.t === 'war' && e.year <= x.year && x.year <= e.endYear);
      p.say(did('stand', a('woman'), before(of('image', god))), did('shout', she));
      if (war) {
        const won = war.outcome === (war.attacker === x.polity ? 'attacker' : 'defender');
        p.say(did('say', she, that(will('break', god, the('enemy'), { role: 'like', np: a('jar') }))));
        p.claim('event', won ? 'true' : 'false', won ? undefined : 'The enemy was not broken.', { event: war.id });
      } else p.say(did('say', she, that(is(the('god'), 'hungry'))));
      pen.some(1, 'prophet', [[does('send', I, and(of('hair', she), of('belt', she)), r(lord))], [has('eat', she, some('no', 'bread'), during(some(7, 'day')))], [is(of('husband', she), a('baker'))]]);
    },
  },
  {
    about: 'about a count of the people',
    write: (pen, x) => {
      const { s, p } = pen;
      const men = Math.max(5, Math.round(s.lore.ch.populationOf(x.town, x.year) / 4.4));
      const hidden = Math.max(1, Math.round(men * s.rng.fork('hidden').range(0.04, 0.3)));
      p.say(has('to-count', I, the('people')), there(some(men - hidden, 'man'))).claim('quantity', 'false', `There were about ${men}. The rest were hidden.`, { settlement: x.town });
      pen.some(2, 'count', [[does('to-hide', thepl('mother'), of('son', they, { num: 'pl' }))], [is(some(number(pen, 'old', 20, 90), 'person', { of: they }), 'old')], [does('to-fear', they, the('tax'))]]);
    },
  },
  {
    about: 'about an overseer',
    write: (pen, x) => {
      const thief = pen.s.folk.officer(`${x.town}/palace`, 'overseer', x.town, x.year);
      pen.say(does('steal', named(thief, { appos: [the('overseer', { of: the('granary') })] }), lords_grain));
      pen.some(2, 'theft', [
        [does('wear', of('wife', man), some(number(pen, 'rings', 3, 9), 'bracelet'))],
        [does('say', man, that(did('eat', thepl('mouse'), it))), is(thepl('mouse'), 'thin')],
        [did('ask', I, man), did('weep', man, 'at-once')],
        [is(man, of('brother', of('wife', I)))],
      ]);
    },
  },
  {
    about: 'about a fugitive',
    write: (pen) => {
      pen.say(did('write', lord, r(I), about(a('potter', { rel: did('flee', gap()) }))), is(man, 'here', not));
      pen.p.claim('event', 'false', 'He was making pots for the governor.');
      pen.some(1, 'fugitive', [[has('ask', I, c('person', { count: 'every' }))], [does('know', nobody, of('name', man))], [is(our('potter', { num: 'pl' }), 'old')]]);
    },
  },
  {
    about: 'about the harvest',
    write: (pen, x) => {
      const { s, p } = pen;
      const bad = s.eco.dearth(x.year);
      p.say(is(the('harvest'), bad > 0.3 ? 'bad' : 'good')).true('quantity');
      p.say(does('send', I, s.eco.amount(s.eco.staple, number(pen, 'tax', 4, 60, 50)), as_tax, r(lord))).true('quantity');
      pen.some(1, 'harvest', bad > 0.3 ? [[does('sell', pl('person'), of('child', they, { num: 'pl' }))], [has('eat', pl('locust'), the('barley'))], [does('ask', the('people'), asks('where', is(the('king'), at(c('home')))))]] : [[is(thepl('granary'), 'full')], [does('sing', the('people'))], [has('to-count', I, it), do_('to-count', it, 'also')]]);
    },
  },
];
const lords_grain = c('grain', { of: lord });
/** "There are 230 men." */
const there = (x: NP): Clause => ({ t: 'clause', v: 'be', s: x, tense: 'pres' });
const as_tax = { role: 'as' as const, np: c('tax') };

// -- Downwards --------------------------------------------------------------------------------------------------------

/** Orders. A king who writes twice about the same thing is a weak king, and most kings write twice. */
const ORDERS: Record<string, Matter> = {
  scold: {
    about: 'who has not answered',
    write: (pen, x) => {
      pen.say(has('write', I, some(number(pen, 'times', 2, 5), 'letter'), r(you)));
      pen.some(2, 'scold', [
        [isit(you, a('child')), isit(some('no', 'beard'), at(your('face')))],
        [isit(your('hand'), 'sick')],
        [does('sleep', you, 'still')],
        [does('say', others, that(does('to-rule', your('wife'), townName(x.town))))],
        [did('write', your('father'), r(my('father')), 'daily')],
      ]);
      pen.say(do_('answer', r(I), 'at-once'));
    },
  },
  workers: {
    about: 'about workers',
    write: (pen) => {
      const n = number(pen, 'men', 2, 20, 10);
      pen.say(do_('send', some(n, 'worker'), r(I), before(the('new-moon'))));
      pen.some(2, 'workers', [
        [will('carry', you, thepl('brick'), if_(there(some(n - 1, 'man'))))],
        [do_('give', c('bread'), r(they), for_(some(10, 'day')))],
        [dont('send', the_('old')), dont('send', your('cousin', { num: 'pl' }))],
        [may('bring', c('person', { count: 'every' }), some(1, 'basket'))],
      ]);
    },
  },
  soldiers: {
    about: 'about soldiers',
    write: (pen) => {
      pen.say(do_('send', some(number(pen, 'men', 3, 30, 10), 'soldier'), r(I)));
      pen.some(2, 'soldiers', [
        [will('wait', the('harvest')), will('wait', the('enemy'), not)],
        [do_('give', c('bread'), r(they), for_(some(30, 'day')))],
        [will('lose', c('man', { count: 'every', rel: does('to-hide', gap(), at(c('home'))) }), of('field', man))],
        [do_('to-count', thepl('arrow'))],
      ]);
    },
  },
  widow: {
    about: 'about a petition',
    write: (pen, x) => {
      const { folk, comm } = pen.s;
      const [sex, trade] = pen.s.rng.fork('who').pick([['f', 'widow'], ['f', 'widow'], ['m', 'old-man'], ['m', 'shepherd'], ['f', 'orphan'], ['m', 'potter']] as const);
      const poor = folk.make({ id: `${x.key}/poor`, comm, town: x.town, sex, trade, born: x.year - (trade === 'orphan' ? 15 : number(pen, 'age', 30, 60)), lives: 70 });
      const what = pen.s.rng.fork('what').pick(['field', 'field', 'ox', 'house', 'donkey', 'garden'] as const);
      const other = folk.officer(`${x.town}/palace`, 'overseer', x.town, x.year);
      const it_ = he(poor);
      pen.say(did('come', named(poor, { appos: [a(trade)] }), before(I)), did('say', it_, that(has('take', named(other, { appos: [the('overseer')] }), of(what, it_)))));
      pen.some(1, 'widow', [
        [does('stand', it_, at(my('gate')), 'daily'), is(of('voice', it_), 'loud')],
        [did('weep', it_, not)],
        [did('show', it_, r(I), the('tablet'))],
        [has('come', it_, through(the('rain')))],
        [did('sit', it_, at(the('ground'))), does('sit', it_, 'there', 'still')],
      ]);
      pen.say(do_('to-judge', of('lawsuit', it_)), do_('give-back', the(what), r(it_), if_(is(it, 'true'))));
    },
  },
  grain: {
    about: 'about missing grain',
    write: (pen) => {
      pen.say(where(the('grain', { of: the('harvest', { adj: ['last'] }) })));
      pen.some(1, 'grain', [[{ ...did('eat', thepl('mouse'), it), mood: 'q' }, do_('send', thepl('mouse'), r(I))], [will('come', my('scribe')), do_('to-count', it, ere(does('to-count', man, it)))], [{ ...did('flee', it), mood: 'q' }, do_('send', it, r(I))]]);
    },
  },
  audit: {
    about: 'about an inspection',
    write: (pen, x) => {
      const scribe = pen.s.folk.officer(`${x.seat}/palace`, 'scribe', x.seat, x.year);
      pen.say(will('come', named(scribe, { appos: [my('scribe')] }), to(townName(x.town))));
      pen.some(2, 'audit', [[will('to-count', man, c('thing', { count: 'every' }))], [do_('to-count', it, ere(does('to-count', man, it)))], [dont('give', c('wine'), r(man))], [does('eat', man, much_fish), does('believe', man, some('no', 'word'))]]);
    },
  },
  feast: {
    about: 'about a feast',
    write: (pen, x) => {
      const { s } = pen;
      const t = Math.min(s.lore.yearDays - 1, x.day + 25);
      pen.say(do_('come', to(the('feast', { of: named(s.gods[0]!) })), on(s.f.dayNP(x.year, t))), do_('bring', some(number(pen, 'sheep', 1, 6, 5), 'sheep')));
      pen.some(1, 'feast-order', [[dont('bring', your('son', { num: 'pl' }))], [is(the('god'), 'hungry')], [do_('wear', a('garment', { adj: ['clean'] }))]]);
    },
  },
};
const others = c('person', { count: 'other', num: 'pl' });
const much_fish = c('fish', { count: 'many' });

/** The answer to the letter about the beast on the roof. */
const beastAnswer: Matter = {
  about: 'about a wild beast',
  write: (pen) => {
    pen.say(do_('put', the(pen.s.eco.beast), at(a('box'))), do_('send', it, r(I)), dont('to-hurt', it));
    pen.some(1, 'beast-answer', [[will('pay', I, the('dog'))], [did('do', you, that_, 'rightly')], [wants(my('son'), 'see', it)]]);
  },
};

/** The answer to a call for workers: some, and an excuse for the others. */
const fewWorkers: Matter = {
  about: 'about workers',
  write: (pen) => {
    pen.say(does('send', I, some(number(pen, 'sent', 11, 60), 'worker'), r(lord)), is(c('person', { count: 'other', num: 'pl', def: true }), 'sick')).p.claim('event', 'false', 'The others were bringing in the harvest of the governor.');
    pen.some(1, 'few', [[does('cough', they)], [is(they, 'old'), is(they, 'tired')], [did('see', I, they, 'today')]]);
  },
};

// -- Who writes when --------------------------------------------------------------------------------------------------

const cache = new WeakMap<Lore, Map<SettlementId, Post[]>>();
/** How often something of the kind makes a governor write, and how long after it he does. */
const TOLD: Record<Reported, [chance: number, from: number, to: number]> = { flood: [0.15, 3, 30], plague: [0.2, 5, 50], raid: [0.3, 3, 25], siege: [0.3, 10, 60], quake: [0.35, 2, 20], eclipse: [0.15, 1, 8], building: [0.15, -60, 60], rebellion: [0.4, -70, -15] };

/** All letters between the governor of a town and his kings. */
function posts(d: Desk, town: SettlementId): Post[] {
  const { lore, folk } = d;
  let known = cache.get(lore);
  if (!known) cache.set(lore, (known = new Map()));
  const old = known.get(town);
  if (old) return old;
  const out: Post[] = [];
  known.set(town, out);
  const { ch } = lore;
  const rng = lore.rng.fork('orders', town);
  const post = (key: string, up: boolean, year0: number, day0: number, m: Matter, x: { events?: number[]; nth?: number } = {}): boolean => {
    let year = year0;
    let day = day0;
    for (; day < 0; day += lore.yearDays) year--;
    for (; day >= lore.yearDays; day -= lore.yearDays) year++;
    const polity = ch.stateOf(town, year);
    const seat = polity < 0 ? -1 : ch.capitalOf(polity, year);
    const king = lore.ruler(polity, year);
    if (seat < 0 || seat === town || !king || ch.stateOf(seat, year) !== polity || d.tradition(year, seat) < 0 || d.tradition(year, town) < 0) return false;
    const governor = folk.officer(`${town}/palace`, 'governor', town, year);
    out.push({ key: `o${town}/${key}`, up, governor, king, polity, town, seat, year, day, nth: x.nth ?? 0, events: x.events ?? [], about: m.about, write: m.write });
    return true;
  };
  const kingOfYear = (year: number): number | undefined => (ch.stateOf(town, year) < 0 ? undefined : ch.reignAt(ch.stateOf(town, year), year)?.person);
  for (const e of ch.eventsOfTown(town)) {
    if (!(e.t in REPORTS) || (e.t === 'raid' && e.settlement !== town)) continue;
    const kind = e.t as Reported;
    const x = rng.fork('event', e.id);
    const [chance, a_, b] = TOLD[kind];
    if (!x.chance(chance) || (e.t === 'building' && (e.by < 0 || kingOfYear(e.year) !== e.by))) continue;
    post(`${kind[0]}${e.id}`, true, e.year, lore.dayOf(e) + x.fork('wait').between(a_, b), { about: kind === 'rebellion' ? 'about nothing in particular' : `about ${kind === 'eclipse' || kind === 'quake' ? 'an' : 'a'} ${kind === 'quake' ? 'earthquake' : kind}`, write: (pen, y) => (REPORTS[kind] as (pen: Pen<Writer>, y: Post, e: HEvent) => void)(pen, y, e) }, { events: [e.id] });
  }
  for (const span of lore.spans(town))
    for (let y = span.from; y < span.to; y++) {
      const x = rng.fork('year', y);
      if (!x.chance(0.0065)) continue;
      const day = x.int(lore.yearDays);
      const wait = x.between(20, 60);
      if (x.fork('who').chance(0.45)) {
        const k = x.fork('care').int(CARES.length);
        if (post(`c${y}`, true, y, day, CARES[k]!) && k === 0 && x.fork('answer').chance(0.6)) post(`c${y}/a`, false, y, day + wait, beastAnswer);
        continue;
      }
      const polity = ch.stateOf(town, y);
      if (polity < 0) continue;
      const seat = ch.capitalOf(polity, y);
      const works = ch.eventsOfTown(seat).some((e) => e.t === 'building' && Math.abs(e.year - y) <= 1);
      const war = ch.eventsOfState(polity).some((e) => e.t === 'war' && e.year <= y && y <= e.endYear);
      const kind = war && x.fork('war').chance(0.6) ? 'soldiers' : works && x.fork('works').chance(0.6) ? 'workers' : x.fork('order').pick(['scold', 'widow', 'widow', 'grain', 'audit', 'feast']);
      if (post(`k${y}`, false, y, day, ORDERS[kind]!) && kind === 'workers' && x.fork('answer').chance(0.6)) post(`k${y}/a`, true, y, day + wait, fewWorkers);
    }
  return out;
}

export function orders(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const add = (x: Post): void => {
    const from_ = x.up ? x.town : x.seat;
    const at_ = x.up ? x.seat : x.town;
    const draft = from_ === town;
    if (!draft && at_ !== town) return;
    if (draft && !lore.rng.fork('kept', x.key).chance(0.08)) return;
    const king = royal(lore, (x.king.ref as { id: number }).id);
    const by_: Writer = x.up ? x.governor : king;
    d.add({
      key: draft ? `${x.key}/draft` : x.key, genre: 'letter-royal', year: x.year, day: x.day, place: 'palace', voice: by_, to: x.up ? king : x.governor, events: x.events, care: draft ? 0.3 : 0.5,
      ...(x.up ? { comm: x.governor.comm } : {}), ...(draft ? { copy: { at: at_, key: x.key } } : { from: from_ }),
      write: (p, s) => {
        const pen = new Pen(p, s, by_, s.gods[0]!, x.nth);
        const governor = named(x.governor, { appos: [the('governor', { of: townName(x.town) })] });
        p.title = x.up ? `${s.call(governor)}, to the king ${x.about}` : `The king to ${s.call(governor)}, ${x.about}`;
        if (x.up) {
          s.f.address(p, named(x.governor, { appos: [your('servant')] }), lord);
          s.f.greet(p, [s.gods[0]!], 'up', lord);
        } else s.f.address(p, c('king', { def: true }), named(x.governor));
        x.write(pen, x);
        if (x.up) pen.close('up');
      },
    });
  };
  for (const x of posts(d, town)) add(x);
  // The capital asks for what its governors have written.
  const states = new Set(ch.town(town).rule.map((x) => x.polity).filter((x) => x >= 0 && ch.state(x).capital.some((y) => y.settlement === town)));
  if (states.size === 0) return;
  for (const t of lore.h.settlements) if (t.id !== town && t.rule.some((x) => states.has(x.polity))) for (const x of posts(d, t.id)) if (x.seat === town) add(x);
}
