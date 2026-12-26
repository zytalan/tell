/**
 * Words meant to do something. Curses, scratched into lead and dropped where the dead or the gods will find them, by people who
 * have no other court to go to; and prayers, which are the same thing the other way round. Kings write both: the names of their
 * enemies on pots that are then broken, and to the gods when the plague does not go away.
 */
import type { HEvent, PolityId } from '../history/types.ts';
import type { } from '../kernel/index.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { alive, called, rivalOf, type House, type Small } from './folk.ts';
import { titles, victimFor, type God } from './gods.ts';
import { ask_, kin, type Line } from './letters.ts';
import type { Page } from './page.ts';
import type { ConceptId, NP } from './say.ts';
import {
  I, a, against, along, and, asks, at, before, both, but, by, c, did, do_, does, doing, dont, during, for_, from, gap, has, he, if_, is, it, item, like, may, mayBe, mayGet, mayNot, my, named, not, of, on, our, pl, r, rel, some, that, the,
  thepl, they, this1, to, under, until, voc, wants, was, we, when, who, will, you, your,
} from './say.ts';
import { crown, stateName } from './tidings.ts';
import type { Support } from './types.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

const nobody = some('no', 'person');
const nothing = some('no', 'thing');
const full = (s: Scene, g: God): NP => named(g, { appos: titles(g, s.rng.fork('titles'), 1) });

// -- Curses -----------------------------------------------------------------------------------------------------------

/** Handing somebody over to a god, in the words of the school. */
function handOver(p: Page, s: Scene, g: God, whom: NP): void {
  p.say(
    ...s.f.one<() => Line[]>('curse-open', [
      () => [voc(full(s, g)), does('give', I, whom, r(you))],
      () => [does('give', I, whom, r(full(s, g)))],
      () => [does('tie', I, whom, before(full(s, g)))],
      () => [item(undefined, to(full(s, g))), does('write', I, the('name', { of: whom }))],
    ])(),
  );
}

/** Things that disappear from a house. */
const STOLEN: readonly ConceptId[] = ['cloak', 'sickle', 'cauldron', 'hen', 'ring', 'blanket', 'axe', 'goose', 'mirror', 'bracelet', 'hoe', 'lamp', 'comb', 'bucket', 'necklace', 'pig'];

function thief(p: Page, s: Scene, h: House, g: God): void {
  const { rng } = s;
  const thing = rng.pick(STOLEN);
  const him = he({ sex: 'm' });
  const T = the(thing);
  p.title = `Curse on whoever stole ${/^[aeiou]/.test(thing) ? 'an' : 'a'} ${thing}`;
  handOver(p, s, g, the('person', rel(did('steal', gap(), my(thing)))));
  p.say(...s.f.one<() => Line[]>('curse-whoever', [() => [does('know', I, of('name', him), not), does('know', you, it)], () => [did('see', nobody, him), did('see', you, him)], () => []])());
  p.say(mayNot('sleep', him, until(does('bring', him, T, to(your('temple'))))));
  if (rng.chance(0.6)) p.say(...rng.pick<Line[]>([[mayBe(of('bread', him), 'bitter')], [may('see', him, T, at(some('every', 'dream')))], [both(may('fall', of('tooth', him, { num: 'pl' })), may('stay', of('hunger', him)))], [may('shake', of('hand', him, { num: 'pl' }))]]));
  // Nobody accuses anybody.
  if (rng.chance(0.45)) p.say(does('say', I, not, that(did('steal', named(rivalOf(h, s.year)), T))), do_('ask', r(named(rivalOf(h, s.year)))));
  else if (rng.chance(0.5)) {
    p.line(thepl('person', rel(was(gap(), at(the('house'))))));
    for (const x of h.circle.filter((y) => alive(y, s.year, 14)).slice(0, rng.between(2, 4))) p.line(called(x, 'trade'));
  }
  p.say(...s.f.one<() => Line[]>('curse-share', [() => [will('give', I, a('third-part', { of: T }), r(you), when(does('return', T)))], () => [does('own', you, T, 'now'), do_('seek', T)], () => []])());
}

/** What a curse is compared with: the stuff it is written on. */
const matter = (on_: Support): NP => this1(on_ === 'lead' ? 'lead' : on_ === 'potsherd' || on_ === 'tablet' ? 'clay' : 'stone');

function lawsuit(p: Page, s: Scene, h: House, g: God, on_: Support): void {
  const { rng } = s;
  const x = rivalOf(h, s.year);
  const him = he(x);
  p.title = `Curse on ${s.call(named(x))}, whom the writer will meet before the judge`;
  handOver(p, s, g, called(x, 'father'));
  p.say(does('tie', I, and(of('tongue', him), of('hand', him, { num: 'pl' }))));
  p.say(mayBe(of('heart', him), 'cold', like(matter(on_))));
  if (rng.chance(0.6)) p.say(...rng.pick<Line[]>([[wants(I, 'see', of('face', him), when(does('speak', the('judge'))))], [is(I, 'innocent'), dont('ask', r(nobodyElse))], [may('bring', him, pl('witness', { count: 'many' })), mayBe(they, 'drunk')], [may('forget', him, of('word', him, { num: 'pl' }), before(the('judge')))]]));
  p.say(will('give', I, a(victimFor(g)), r(you), when(does('return', I, from(the('judge'))))));
}
const nobodyElse = pl('person', { count: 'other' });

function desire(p: Page, s: Scene, me: Small, x: Small, g: God): void {
  const { rng } = s;
  const her = he(x);
  p.title = `Spell to bring ${s.call(named(x))} to ${s.call(named(me))}`;
  handOver(p, s, g, called(x, 'father'));
  p.say(both(mayNot('eat', her), mayNot('drink', her), mayNot('sleep', her, until(does('stand', her, before(my('door')))))));
  p.say(...rng.pick<Line[]>([[may('burn', of('heart', her), like(a('lamp')))], [mayBe(of('house', of('mother', her)), 'narrow', for_(her))], [may('hear', her, my('voice'), at(the('well')))], [may('forget', her, some('every', 'name')), may('know', her, my('name'))]]));
  p.say(...rng.pick<Line[]>([[does('want', I, some('no', 'silver')), does('want', I, her)], [did('laugh', her, 'yesterday'), may('laugh', her, 'again', along(I))], [does('know', of('father', her), nothing)], [does('sit', my('heart'), before(of('door', her)), like(a('dog')))]]));
}

/** What one wishes on the work of a competitor. */
const RIVALS: Record<string, (x: NP) => Line[]> = {
  potter: (x) => [may('break', of('kiln', x), of('pot', x, { num: 'pl' }))],
  brewer: (x) => [mayBe(of('beer', x), 'sour')],
  baker: (x) => [mayBe(of('bread', x), 'hard', like(a('stone')))],
  smith: (x) => [mayBe(of('blade', x, { num: 'pl' }), 'soft')],
  merchant: (x) => [may('say', of('scales', x), the('truth'))],
  weaver: (x) => [may('break', of('hand', x), of('thread', x))],
  physician: (x) => [may('speak', thepl('person', rel(did('heal', x, gap()))))],
  scribe: (x) => [may('read', the('king'), of('letter', x, { num: 'pl' }))],
  farmer: (x) => [may('grow', pl('thorn'), at(of('field', x)))],
  shepherd: (x) => [may('to-count', the('wolf'), of('sheep', x, { num: 'pl' }), 'daily')],
  fisherman: (x) => [mayBe(of('net', x), 'empty')],
  sailor: (x) => [mayNot('find', the('wind'), of('sail', x))],
  priest: (x) => [may('sleep', the('god'), when(does('speak', x)))],
  carpenter: (x) => [mayBe(of('door', x, { num: 'pl' }), 'crooked')],
};

function shop(p: Page, s: Scene, w: Small, x: Small, g: God, on_: Support): void {
  const him = he(x);
  p.title = `${s.call(called(w, 'trade'))} curses ${s.call(named(x))}, who has the same trade`;
  handOver(p, s, g, called(x, 'trade'));
  p.say(...RIVALS[w.trade]!(him));
  p.say(
    ...s.rng.pick<Line[]>([
      [may('come', thepl('person', rel(does('buy', gap(), from(him)))), to(my('door')))],
      [mayBe(of('storehouse', him), 'cold', like(matter(on_)))],
      [did('begin', him, it)],
      [does('say', him, that(is(I, a('thief')))), is(him, a('thief'))],
    ]),
  );
}

/** The enemies of a king by name, on a pot that was made to be broken. */
function enemies(p: Page, s: Scene, foes: readonly PolityId[]): void {
  const { lore, year } = s;
  p.title = 'Names of the enemies, on a pot that was broken';
  for (const f of foes) {
    const reign = lore.ch.reignAt(f, year);
    if (!reign) {
      p.line(thepl('man', { of: stateName(f) }));
      continue;
    }
    const K = lore.great(reign.person);
    const title = crown(lore, reign.person, { of: stateName(f) });
    p.line(s.f.one('foe', [named(K, { appos: [title], and: [of('man', he(K), { num: 'pl' })] }), named(K, { appos: [title] }), named(K, { appos: [title], and: [of('son', he(K), { num: 'pl' })] })])).true('reign', { person: reign.person, polity: f });
  }
  p.line(
    s.f.one('foe-end', [
      c('person', { count: 'every', rel: will('to-rebel', gap()) }),
      c('person', { count: 'every', rel: does('think', gap(), c('evil')) }),
      c('mouth', { count: 'every', rel: does('speak', gap(), against(the('king'))) }),
    ]),
  );
  p.say(mayGet('break', they, like(this1('pot'))));
}

// -- Prayers ----------------------------------------------------------------------------------------------------------

/** The first words to a god, by school. */
function call(p: Page, s: Scene, g: God, W?: NP): void {
  const G = full(s, g);
  p.say(
    ...s.f.one<() => Line[]>('pray-open', [
      () => [voc(G), do_('hear', W ?? we)],
      () => (W ? [item(undefined, to(G)), does('speak', W, 'thus')] : [item(undefined, to(G))]),
      () => [voc(G), does('kneel', W ?? we, before(you))],
      () => [voc(G), does('lift', W ? I : we, W ? my('hand', { num: 'pl' }) : our('hand', { num: 'pl' }), to(you))],
    ])(),
  );
}

function amen(p: Page, s: Scene): void {
  p.say(...s.f.one<() => Line[]>('pray-end', [() => [{ t: 'cry', id: 'amen' }], () => [does('wait', we, of('word', you))], () => [], () => [dont('be-silent')], () => [will('praise', we, your('name'), 'daily')]])());
}

/** The last war of these kings against somebody to whom they had sworn peace. */
export function brokenOath(s: Pick<Scene, 'lore'>, polity: PolityId, year: number): { oath: Of<'treaty'>; war: Of<'war'> } | undefined {
  const events = s.lore.ch.eventsOfState(polity);
  for (let i = events.length - 1; i >= 0; i--) {
    const w = events[i]!;
    if (w.t !== 'war' || w.attacker !== polity || w.year > year || w.year < year - 80) continue;
    const oath = events.find((e): e is Of<'treaty'> => e.t === 'treaty' && e.year < w.year && e.year > w.year - 70 && (e.a === polity ? e.b : e.a) === w.defender);
    if (oath) return { oath, war: w };
  }
  return undefined;
}

/** A king in a plague. Somebody must have done something, and the archive knows who. */
function plague(p: Page, s: Scene, e: Of<'plague'>, since: number): void {
  const { lore, polity, rng } = s;
  const { ch } = lore;
  const me = (s.king!.ref as { id: number }).id;
  const g = s.gods[0]!;
  p.title = `Prayer of ${s.call(named(s.king!))} in the plague`;
  call(p, s, g, s.f.titled(me, s.gods, 2));
  p.say(ask_('what', has('do', you)), has('send', you, the('plague'), to(this1('town')))).true('event', { event: e.id, settlement: s.town });
  const n = s.year - since;
  p.say(n > 1 ? doing('die', we, 'already', during(some(n, 'year'))) : does('die', we, 'daily'));
  p.say(...rng.fork('dead').pick<Line[]>([[is(thepl('man', rel(did('to-plough', gap(), of('field', you, { num: 'pl' })))), 'dead'), is(thepl('woman', rel(did('bake', gap(), of('bread', you)))), 'dead')], [is(the('altar'), 'cold'), is(of('priest', you, { num: 'pl' }), under(the('earth')))]]));
  p.say(do_('remember', asks('who', did('feed', it, you)), when(is(you, 'hungry'))));
  const broken = polity < 0 ? undefined : brokenOath(s, polity, s.year);
  const swore = broken && ch.reignAt(polity, broken.oath.year)?.person;
  const broke = broken && ch.reignAt(polity, broken.war.year)?.person;
  if (broken && swore !== undefined && broke !== undefined) {
    const { oath, war } = broken;
    const other = stateName(war.defender);
    const king = (x: number): NP => (x === me ? I : named(lore.great(x)));
    const his = (x: number): NP => (x === me ? I : he(lore.great(x)));
    p.say(did('seek', I, at(the('archive'))), did('find', I, some(2, 'tablet')));
    p.say(did('make', king(swore), c('peace'), along(other)), did('swear', his(swore), by(your('name')))).true('event', { event: oath.id, polity: war.defender });
    p.say(did('march', king(broke), against(other))).true('event', { event: war.id, polity: war.defender });
    if (broke === me) p.say(did('do', I, it), has('do', the('child', { num: 'pl', of: this1('town') }), nothing));
    else if (lore.h.persons[me]!.father === broke) p.say(was(his(broke), my('father')), does('come', the('debt', { of: the('father') }), to(the('son'))));
    else p.say(did('do', I, it, not), but(does('pay', I, it), does('complain', I, not)));
  } else p.say(did('ask', I, thepl('diviner')), did('find', they, some('no', 'cause')));
  p.say(does('run', the('child', rel(has('break', gap(), a('jar')))), to(of('mother', he({ sex: 'm' })))), does('run', I, to(you)));
  const foe = polity < 0 ? undefined : ch.neighboursOf(polity, s.year, 500)[0];
  if (foe !== undefined && rng.fork('foe').chance(0.6)) p.say(do_('send', the('plague'), to(stateName(foe))), does('have', they, pl('god'), 'also'));
  amen(p, s);
}

function rain(p: Page, s: Scene, e: Of<'famine'>, g: God): void {
  const { rng } = s;
  p.title = 'Prayer for rain';
  call(p, s, g);
  const pool: Line[][] = [
    [both(does('come', thepl('cloud')), does('go', they)), does('look', they, we, like(pl('stranger')))],
    [is(the('well'), a('hole')), is(the('river'), a('road'))],
    [but(does('know', the('ox'), of('name', you), not), does('wait', it, you, 'also'))],
    [has('give', we, the('sheep', { adj: ['last'] }), r(you)), is(the('fold'), 'quiet')],
    [does('take', the('mother'), the('bowl'), from(the('table'))), does('ask', the('child'), not)],
  ];
  const order = rng.fork('pool').sample(pool.map((_, i) => i), 3).sort((x, y) => x - y);
  order.forEach((i, k) => {
    p.say(...pool[i]!);
    if (k === 0) p.true('event', { event: e.id, settlement: s.town });
  });
  p.say(...rng.fork('sin').pick<Line[]>([[ask_('what', has('do', the('grass')))], [has('do', we, c('evil')), has('do', the('field'), nothing)]]));
  p.say(do_('open', your('hand')));
  amen(p, s);
}

function sickChild(p: Page, s: Scene, w: Small, kid: Small, g: God): void {
  const { rng } = s;
  const him = he(kid);
  p.title = `${s.call(named(w))} prays for a sick child`;
  call(p, s, g, called(w));
  p.say(does('burn', kin(kid.sex === 'f' ? 'daughter' : 'son', kid), like(a('oven'))), has('see', him, some(Math.max(1, s.year - kid.born), 'winter')));
  p.say(...rng.fork('who').pick<Line[]>([[has('do', him, nothing), do_('look', I)], [do_('take', my('life'), if_(does('want', you, a('life'))))], [did('take', you, my('father')), did('say', I, nothing)]]));
  p.say(...rng.fork('vow').pick<Line[]>([[does('have', I, some(1, 'ox')), will('give', I, it, r(you), if_(does('live', him)))], [will('give', I, a(victimFor(g)), r(you), when(does('rise', him)))], [does('have', I, nothing), will('sweep', I, your('temple'), during(some(1, 'year')), if_(does('live', him)))]]));
  amen(p, s);
}

function childbirth(p: Page, s: Scene, w: Small, g: God): void {
  p.title = `Prayer of ${s.call(named(w))} before a birth`;
  call(p, s, g, called(w));
  p.say(
    ...s.rng.fork('birth').pick<Line[]>([
      [does('stand', a('guest'), before(the('door'))), is(the('door'), 'narrow'), do_('open', it)],
      [has('carry', I, it, during(some(9, 'month'))), do_('carry', I, during(some(1, 'night')))],
      [is(the('boat'), at(the('river-mouth'))), is(the('night'), 'dark'), do_('to-lead', it, to(the('harbour')))],
    ]),
  );
  p.say(...s.rng.fork('name').pick<Line[]>([[will('to-name', I, the('child'), { obl: [{ role: 'as', np: a('gift', { of: named(g) }) }] })], [does('request', I, a('son'), not), does('request', I, the('morning'), r(you))], [did('hear', you, my('mother'), 'also')]]));
  amen(p, s);
}

function wind(p: Page, s: Scene, w: Small, g: God): void {
  p.title = `${s.call(named(w))} prays for wind`;
  call(p, s, g, called(w, 'trade'));
  p.say(do_('send', c('wind', { def: false }), r(we)), dont('send', { ...it, count: 'all' }, r(we)));
  p.say(is(the('ship'), 'old'));
  p.say(who('bring', 'fut', the(victimFor(g), rel(did('promise', I, gap()))), r(you), if_(does('sink', we))));
  amen(p, s);
}

function clerk(p: Page, s: Scene, w: Small, g: God): void {
  p.title = 'A scribe prays before work';
  call(p, s, g, called(w));
  p.say(mayBe(my('line'), 'straight'), mayBe(of('word', the('king'), { num: 'pl' }), 'short'));
  p.say(...s.rng.pick<Line[]>([[may('find', I, my('mistake', { num: 'pl' })), mayNot('find', of('scribe', the('king')), they)], [has('write', I, the('name', { of: c('god', { count: 'every' }) })), did('write', I, your('name'), 'rightly')], [may('stay', this1('tablet'), when(is(I, 'dead')))]]));
  amen(p, s);
}

/** Before the liver of a lamb is read: the town sleeps, and one man is awake and wants to know something. */
function night(p: Page, s: Scene): void {
  p.title = 'Prayer to the stars at night';
  const refrain = s.f.one('night-refrain', [does('stand', you, 'there'), do_('look', 'down'), both(does('see', you), does('be-silent', you))]);
  p.say(voc(thepl('star', { of: the('night') })));
  p.say(has('lie-down', of('voice', the('town')), like(a('dog'))), refrain);
  const xs: Line[][] = [
    [has('close', the('judge'), of('door', he({ sex: 'm' }))), has('quench', the('widow'), of('lamp', he({ sex: 'f' })))],
    [doing('sleep', the('king'), like(a('shepherd'))), doing('sleep', the('shepherd'), like(a('king')))],
    [has('go-down', the('sun'), to(the_dead)), doing('sit', the('moon'), at(of('house', it)))],
    [has('finish', the('thief'), of('prayer', he({ sex: 'm' }))), has('begin', the('dog'), of('prayer', it))],
  ];
  for (const x of s.rng.fork('night').sample(xs, 2)) p.say(...x, refrain);
  p.say(will('slaughter', I, this1('lamb')), do_('put', the('truth'), at(it)));
  p.say(...s.rng.fork('truth').pick<Line[]>([[may('speak', it, like(a('scribe'))), mayNot('speak', it, like(a('priest')))], [does('want', I, some(1, 'word')), mayBe(it, 'short')], [will('hear', the('king'), it, on(the('morning')))]]));
}
const the_dead: NP = { t: 'np', head: { t: 'adj', id: 'dead' }, num: 'pl', def: true };

/** Somebody has done something, and some god is angry about it. Nobody can say more. */
function unknown(p: Page, s: Scene): void {
  p.title = 'Prayer to whichever god it is';
  p.say(voc(c('god', { rel: is(gap(), 'angry') })));
  p.say(does('know', I, the('evil', rel(has('do', I, gap()))), not), does('know', I, of('name', you), not));
  const xs = [has('trample', I, a('thing', { adj: ['holy'] })), has('swear', I, by(a('god', { adj: ['small'] }))), has('laugh', I, at(a('temple'))), has('forget', I, a('feast')), has('eat', I, the('bread', { of: a('god') }))];
  for (const x of s.rng.fork('sins').sample(xs, 3)) p.say({ ...x, mood: 'q' }, does('know', I, not));
  p.say(...s.rng.fork('blind').pick<Line[]>([[both(is(pl('person'), 'deaf'), is(they, 'blind')), ask_('what', does('know', they))], [but(does('fall', the('man', { adj: ['blind'] })), does('strike', nobody, he({ sex: 'm' })))]]));
  p.say(do_('forgive', I, if_(is(you, 'angry'))), do_('speak', along(he({ sex: 'm' })), if_(is(c('god', { count: 'other' }), 'angry'))));
  amen(p, s);
}

// -- Who curses, who prays --------------------------------------------------------------------------------------------

export function spells(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const cell = lore.cell(town);
  const add = (n: Note): void => d.add(n);

  for (const h of d.folk.houses(town)) {
    const rng = d.rng('spell', h.key);
    const gods = lore.gods(h.comm, h.from);
    const goodAt = (...domains: God['domain'][]): God => gods.find((g) => domains.includes(g.domain)) ?? h.god;
    if (rng.fork('curse').chance(0.1)) {
      const r_ = rng.fork('curse', 0);
      const year = r_.between(h.from, h.to);
      const young = [...h.sons, ...h.daughters].find((k) => year - k.born >= 16 && year - k.born < 28);
      const kind = r_.pickWeighted(['thief', 'lawsuit', 'shop', 'desire'] as const, (k) => (k === 'thief' ? 4 : k === 'lawsuit' ? (alive(rivalOf(h, year), year, 18) ? 2.4 : 0) : k === 'shop' ? (RIVALS[h.trade] && alive(h.head, year) ? 2 : 0) : young ? 2.4 : 0))!;
      const support: Support = d.eco.known('lead', year) && r_.fork('on').chance(0.8) ? 'lead' : 'potsherd';
      const w = kind === 'desire' ? young! : alive(h.head, year) ? h.head : h.wife;
      const base = { key: `${h.key}/curse`, genre: 'curse' as const, year, day: r_.fork('day').int(lore.yearDays), voice: w, comm: w.comm, support, scribe: d.hand(w, year) };
      if (kind === 'thief') {
        const g = goodAt('sun', 'healing', 'river');
        add({ ...base, place: 'temple', to: g, write: (p, s) => thief(p, s, h, g) });
      } else if (kind === 'lawsuit') {
        const g = goodAt('death', 'earth');
        add({ ...base, place: 'tomb', to: g, write: (p, s) => lawsuit(p, s, h, g, support) });
      } else if (kind === 'shop') {
        const g = goodAt('death', 'fate');
        const x = d.folk.make({ id: `${h.key}/competitor`, town, comm: h.comm, sex: h.head.sex, born: h.head.born + r_.fork('b').between(-9, 9), trade: h.trade, lives: 80 });
        add({ ...base, place: 'tomb', to: g, write: (p, s) => shop(p, s, w, x, g, support) });
      } else {
        const g = goodAt('love', 'moon');
        const sex = w.sex === 'm' ? 'f' : 'm';
        const x = d.folk.make({ id: `${h.key}/desired`, town, comm: h.comm, sex, born: w.born + r_.fork('b').between(-3, 6), trade: sex === 'f' ? 'weaver' : 'shepherd', lives: 40, father: d.folk.make({ id: `${h.key}/desiredfather`, town, comm: h.comm, sex: 'm', born: w.born - 26, trade: 'farmer' }) });
        add({ ...base, place: 'tomb', to: g, write: (p, s) => desire(p, s, w, x, g) });
      }
    }
    if (rng.fork('prayer').chance(0.14)) {
      const r_ = rng.fork('prayer', 0);
      const kids = [...h.sons, ...h.daughters].filter((k) => k.born <= h.to - 1 && k.born + 8 >= h.from);
      const sea = lore.planet.coastal[cell] === 1 && (h.trade === 'sailor' || h.trade === 'merchant');
      const kind = r_.pickWeighted(['child', 'birth', 'wind', 'clerk'] as const, (k) => (k === 'child' ? (kids.length > 0 ? 2 : 0) : k === 'birth' ? (kids.some((x) => x.born >= h.from) && h.wife.sex === 'f' ? 1.5 : 0) : k === 'wind' ? (sea ? 3 : 0) : h.trade === 'scribe' ? 3 : 0));
      if (kind === undefined) continue;
      const kid = kind === 'birth' ? kids.find((x) => x.born >= h.from)! : kids[0];
      const year = kind === 'birth' ? kid!.born : kind === 'child' ? Math.min(h.to, Math.max(h.from, kid!.born + r_.between(1, 8))) : Math.min(h.to, r_.between(h.from, Math.max(h.from, h.head.died)));
      const w = kind === 'birth' ? h.wife : kind === 'child' && r_.fork('who').chance(0.5) && h.wife.sex === 'f' ? h.wife : alive(h.head, year) ? h.head : h.wife;
      const g = kind === 'birth' ? goodAt('moon', 'love', 'healing') : kind === 'child' ? goodAt('healing') : kind === 'wind' ? goodAt('sea', 'sky') : goodAt('writing');
      add({
        key: `${h.key}/prayer`, genre: 'prayer', year, day: r_.fork('day').int(lore.yearDays), place: kind === 'clerk' ? 'school' : 'house', voice: w, to: g, comm: w.comm, scribe: d.hand(w, year),
        write: (p, s) => (kind === 'birth' ? childbirth(p, s, w, g) : kind === 'child' ? sickChild(p, s, w, kid!, g) : kind === 'wind' ? wind(p, s, w, g) : clerk(p, s, w, g)),
      });
    }
  }

  for (const e of ch.eventsOfTown(town)) {
    if (e.t !== 'plague') continue;
    // It is a year from one town to the next.
    const arrived = e.year + Math.min(12, e.settlements.indexOf(town));
    const rng = d.rng('plague', e.id);
    const year = arrived + rng.between(0, 3);
    if (!d.isSeat(year) || !ch.reignAt(ch.stateOf(town, year), year) || !rng.chance(0.85)) continue;
    add({ key: `plague${e.id}`, genre: 'prayer', year, day: rng.int(lore.yearDays), place: 'palace', voice: lore.ruler(ch.stateOf(town, year), year)!, to: lore.patron(town), events: [e.id], care: 0.8, write: (p, s) => plague(p, s, e, arrived) });
  }

  for (const e of lore.dearths()) {
    if (e.because !== 'drought' || !e.cells.includes(cell) || !ch.inhabited(town, e.year)) continue;
    const rng = d.rng('rain', e.id);
    if (!rng.chance(0.2 + 0.3 * (ch.populationOf(town, e.year) > 3000 ? 1 : 0))) continue;
    const gods = lore.gods(ch.peopleOf(town, e.year), e.year);
    const g = gods.find((x) => x.domain === 'storm') ?? gods.find((x) => x.domain === 'sky') ?? lore.patron(town);
    add({ key: `rain${e.id}`, genre: 'prayer', year: e.year, day: Math.min(lore.yearDays - 1, lore.dayOf(e) + rng.between(5, 40)), place: 'temple', to: g, events: [e.id], write: (p, s) => rain(p, s, e, g) });
  }

  for (const span of d.spans) {
    const learned = lore.tradition(span.tradition).purpose === 'ritual' ? 0.7 : 0.28;
    for (let block = Math.floor(span.from / 100); block * 100 < span.to; block++) {
      const rng = d.rng('chapel', block);
      const year = block * 100 + rng.int(100);
      if (year < span.from || year >= span.to || ch.populationOf(town, year) < 2500) continue;
      if (rng.fork('night').chance(learned)) add({ key: `night${block}`, genre: 'prayer', year, day: rng.fork('nd').int(lore.yearDays), place: 'temple', write: night });
      if (rng.fork('unknown').chance(learned)) add({ key: `unknown${block}`, genre: 'prayer', year: Math.min(span.to - 1, year + rng.fork('uy').int(40)), day: rng.fork('ud').int(lore.yearDays), place: 'temple', write: unknown });
    }
  }

  for (const polity of new Set(ch.town(town).rule.map((x) => x.polity).filter((x) => x >= 0)))
    for (const e of ch.eventsOfState(polity)) {
      if (e.t !== 'war' || ch.capitalOf(polity, e.year) !== town || ch.stateOf(town, e.year) !== polity) continue;
      const rng = d.rng('enemies', e.id);
      if (!rng.chance(0.22)) continue;
      const first = e.attacker === polity ? e.defender : e.attacker;
      const foes = [first, ...ch.neighboursOf(polity, e.year, 700).filter((x) => x !== first)].slice(0, rng.between(2, 7));
      add({ key: `foes${e.id}`, genre: 'curse', year: e.year, day: Math.max(0, lore.dayOf(e) - rng.between(1, 9)), place: 'palace', support: 'vessel', events: [e.id], write: (p, s) => enemies(p, s, foes) });
    }
}
