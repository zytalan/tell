/**
 * What kings have carved. A stone speaks to gods and to kings not yet born, so it knows no defeats, no predecessors worth the
 * name and no costs. What it does say, who built what and against whom he marched, is mostly true, and that is why it gets read.
 */
import type { Good, HEvent, PersonId, PolityId, Reign, SettlementId, Work } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import type { Desk, Note, Place, Scene } from './desk.ts';
import type { God } from './gods.ts';
import { titles, victimFor } from './gods.ts';
import type { Page } from './page.ts';
import { before_, doings, luckOf, reignOf, relate, yearsOf } from './past.ts';
import type { Line } from './letters.ts';
import type { Clause, NP } from './say.ts';
import {
  I, a, and, as, at, before, both, but, c, cannot, did, does, for_, from, gap, has, he, is, item, like, line, may, more, my, named, not, of, on, over, pl, r, some, someone, that, the, the_, thepl,
  they, that1, this1, this_, to, under, until, v_, was, when, will, with_, without,
} from './say.ts';
import { feature, stateName, townName, work } from './tidings.ts';
import type { Support } from './types.ts';

type Building = Extract<HEvent, { t: 'building' }>;

/** The king on his stone, and whether the stone says "I" or "he". */
export interface Voice {
  who: PersonId;
  me: NP;
  first: boolean;
  polity: PolityId;
}

/** A town at the other end of a road by which a good comes here. */
export function source(s: { lore: Scene['lore']; town: SettlementId; year: number }, good: Good): SettlementId | undefined {
  for (const x of s.lore.ch.routesOf(s.town, s.year)) if (x.goods.some((g) => g.good === good && (g.toward === 'a' ? x.a : x.b) === s.town)) return x.a === s.town ? x.b : x.a;
  return undefined;
}

export function voiceOf(s: Scene, who: PersonId, polity: PolityId = s.polity): Voice {
  const first = s.f.one('royal-person', [true, true, true, false]);
  return { who, first, me: first ? I : he(s.lore.great(who)), polity };
}

/**
 * The first lines: who speaks. Whoever took the throne from somebody has a gap in his titles where other kings have a father,
 * or fills it with a better one.
 */
export function introduce(p: Page, s: Scene, v: Voice, g: God): void {
  const { lore } = s;
  const reign = reignOf(lore, v.polity, v.who, s.year);
  const last = reign && before_(lore, v.polity, reign);
  const seized = reign?.how === 'usurped' && last !== undefined;
  const claims = seized && s.lore.rng.fork('lineage', v.who).chance(0.45);
  const son = c(lore.h.persons[v.who]!.sex === 'f' ? 'daughter' : 'son', { of: claims ? named(lore.great(last.person)) : undefined });
  const full = claims ? s.f.titled(v.who, [g], 4, son) : s.f.titled(v.who, [g], 4);
  const xs: (() => Line[])[] = v.first ? [() => [is(I, full)], () => [is(I, full)], () => [item(undefined, for_(named(g, { appos: titles(g, s.rng.fork('title'), 1) }))), is(I, full)]] : [() => [item(full)], () => [item(this1('writing', { of: full }))], () => [item(undefined, for_(named(g, { appos: [...titles(g, s.rng.fork('title'), 1), of('lord', v.me)] }))), item(full)]];
  p.say(...s.f.one(v.first ? 'royal-open-i' : 'royal-open-he', xs)());
  const things = { person: v.who, polity: v.polity };
  p.true('reign', things);
  if (claims) p.claim('kinship', 'false', `${s.call(named(lore.great(last.person)))} was not his father. He had taken the throne from him.`, things);
  else if (seized) p.claim('kinship', 'omits', `He says nothing of how he came to the throne: he took it from ${s.call(named(lore.great(last.person)))}.`, things);
  p.say(
    ...s.f.one<() => Line[]>('royal-call', [
      () => [did('call', he(g), of('name', v.me), when(did('look', named(g), the('land'))))],
      () => [did('give', named(g), and(the('staff'), the('throne')), r(v.me))],
      () => [did('take', named(g), of('hand', v.me))],
      () => [did('choose', named(g), v.me, from(pl('man', { count: 'many' })))],
      () => [],
      () => [],
    ])(),
  );
}

/** What is asked for in return. */
function wish(p: Page, s: Scene, v: Voice, g: God): void {
  p.say(
    ...s.f.one<() => Line[]>('royal-wish', [
      () => [both(may('look', named(g), of('work', v.me)), may('give', named(g), a('life', { adj: ['long'] }), r(v.me)))],
      () => [line(for_(and(of('life', v.me), of('life', of('son', v.me, { num: 'pl' })))))],
      () => [may('stay', of('name', v.me), 'here', 'forever')],
      () => [may('speak', named(g), about_good(v.me), before(thepl('god')))],
      () => [may('stand', of('throne', v.me), like(the('mountain')))],
    ])(),
  );
}
const about_good = (me: NP): { role: 'for'; np: NP } => ({ role: 'for', np: me });

/** To the kings who will come: repair it, and leave my name where it is. */
function posterity(p: Page, s: Scene, v: Voice, thing: NP, gods: readonly God[], n: number, rng: Rng): void {
  const him = someone('m');
  if (s.f.one('royal-heir', [true, false, false, true]) && rng.chance(0.75)) {
    p.say(may('repair', the('king', { rel: will('reign', gap(), on(that1('day', { num: 'pl' }))) }), it_, when(is(thing, 'old'))));
    p.say(both(may('read', him, of('name', v.me)), may('pour', him, c('oil'), over(this1('writing'))), may('put', him, it_, at(of('place', it_)))));
    p.say(will('hear', named(gods[0]!), of('prayer', him)));
  }
  const deed = s.f.one<(x: NP) => Clause>('royal-breaker', [
    (x) => does('erase', x, of('name', v.me)),
    (x) => does('break', x, this1('writing')),
    (x) => does('write', x, of('name', him), at(of('place', of('name', v.me)))),
    (x) => does('throw', x, this1('stone'), to(the('river'))),
    (x) => does('say', x, that(is(this_, of('work', him)))),
  ]);
  s.f.curse(p, deed, gods, rng, n, true);
}
const it_: NP = { t: 'np', head: { t: 'pro', p: 3 }, num: 'sg' };

// -- Buildings --------------------------------------------------------------------------------------------------------

interface Site {
  s: Scene;
  v: Voice;
  g: God;
  e: Building;
  w: Work | undefined;
}

/** What a king has to say about a building of each kind: some of it is said, in this order. */
const DETAILS: Record<Work['kind'], (x: Site) => (Line[] | false | undefined)[]> = {
  temple: ({ s, v, g }) => {
    const m = v.me;
    const cedar = source(s, 'timber');
    const bronze = s.eco.known('bronze', s.year);
    return [
      [did('dig', m, until(did('see', m, c('water')))), did('put', m, of('foundation', it_), at(the('rock')))],
      [did('carry', m, some(1, 'basket', { of: c('earth') }), at(of('head', m)))],
      [did('put', m, and(c('silver'), c('oil'), c('honey')), under(of('threshold', it_)))],
      cedar !== undefined && [did('bring', m, pl('beam', { of: c('cedar') }), from(townName(cedar)))],
      bronze && [did('cover', m, of('door', it_, { num: 'pl' }), with_(c('bronze')))],
      [did('set-up', m, c('lion', { count: 2, of: c('stone') }), before(of('gate', it_)))],
      [did('make', m, of('image', named(g)), from(c(s.eco.known('gold', s.year) ? 'gold' : 'wood')))],
      [did('give', m, and(some(s.rng.fork('flock').between(3, 30) * 10, 'sheep'), some(s.rng.fork('field').between(2, 20), 'field')), r(the('god')))],
      [did('slaughter', m, some(s.rng.fork('victim').between(2, 12), victimFor(g)), for_(named(g))), did('eat', the('people'), during_(some(7, 'day')))],
      [both(did('enter', named(g), of('house', he(g))), did('sit', he(g), at(of('seat', he(g)))))],
    ];
  },
  palace: ({ s, v }) => [
    [did('bring', v.me, pl('stone', { adj: ['white'] }), from(the('mountain')))],
    s.eco.known('ivory', s.year) && [did('cover', v.me, of('wall', it_, { num: 'pl' }), with_(c('ivory')))],
    [did('to-plant', v.me, pl('tree', { rel: { ...does('grow', gap(), not, at(of('land', v.me))) } }), at(of('garden', it_)))],
    [did('set-up', v.me, some(4, 'lion', { of: c('stone') }), before(the('door')))],
    [did('invite', v.me, and(the_('great'), the_('small')), to(the('table'))), did('drink', they, during_(some(10, 'day')))],
    [has('build', some('no', 'king', { rel: did('live', gap(), before(v.me)) }), a('house', { rel: is(gap(), like(this_)) }))],
  ],
  wall: ({ s, v }) => [
    [did('dig', v.me, a('ditch'), before(it_)), did('fill', v.me, it_, with_(c('water')))],
    [more(it_, 'high', the('wall', { adj: ['old'] }), 'pres')],
    [did('carry', the('town', { count: 'all' }), pl('brick'), 'daily'), did('stand', v.me, at(the('sun')), along_(thepl('builder')))],
    [did('put', v.me, pl('door', { of: c(s.eco.known('bronze', s.year) ? 'bronze' : 'oak') }), at(of('gate', it_)))],
    [both(will('look', the('enemy'), it_), will('return', someone('m'), to(of('house', someone('m')))))],
    [cannot(a('cat'), 'enter', 'secretly')],
  ],
  canal: ({ s, v }) => {
    const river = s.lore.river(s.town);
    return [
      river && [did('to-lead', v.me, the('water', { of: feature(river) }), to(thepl('field')))],
      [did('dig', some(s.rng.fork('men').between(5, 40) * 100, 'man'), it_, during_(some(s.rng.fork('years').between(2, 4), 'year')))],
      [does('stand', c(s.eco.staple), 'now', at(the('place', { rel: did('grow', pl('thorn'), at(gap())) })))],
      [has('forget', the('field'), the('thirst'))],
      [does('swim', pl('fish'), at(the('place', { rel: did('die', pl('ox'), at(gap()), from(c('thirst'))) })))],
    ];
  },
  granary: ({ v }) => [[did('fill', v.me, it_, until(did('touch', c('grain'), of('roof', it_))))], [will('die', some('no', 'person'), because_(c('hunger')))], [will('eat', the('widow'), from(of('hand', v.me)))]],
  harbour: ({ s, v }) => {
    const there = s.lore.ch.partnersOf(s.town, s.year).find((t) => s.lore.planet.coastal[s.lore.cell(t)] === 1);
    return [
      [did('throw', v.me, pl('stone', { count: 'many' }), to(the('sea'))), did('move', the('sea'))],
      there !== undefined && [does('come', pl('ship'), from(townName(there)), to(of('door', v.me)))],
      [does('sleep', thepl('ship'), at(it_), like(c('calf', { num: 'pl' })))],
    ];
  },
  archive: ({ v }) => [
    [did('gather', v.me, thepl('tablet', { rel: did('write', thepl('scribe', { adj: ['old'] }), gap()) }))],
    [did('read', v.me, they)],
    [did('put', v.me, they, at(pl('basket'))), did('write', v.me, a('name'), for_(some('every', 'basket')))],
  ],
  market: ({ v }) => [[did('set-up', v.me, the('weight', { adj: ['true'] }), before(the('gate')))], [cannot(the('merchant'), 'to-lie', 'here')], [does('sell', the('shepherd'), of('cheese', someone('m')), beside_(the('king')))]],
  workshop: ({ v }) => [[did('bring', v.me, pl('smith', { adj: ['good'] }), from(the('land', { count: 'all' })))], [does('sing', thepl('hammer'), 'daily')]],
  tomb: ({ v }) => [[is(this_, of('house', v.me, { adj: ['last'] }))], [did('prepare', v.me, it_, when(was(v.me, 'young')))], [is(some('no', 'gold'), at(it_))]],
  stela: () => [],
};
const during_ = (np: NP): { role: 'during'; np: NP } => ({ role: 'during', np });
const because_ = (np: NP): { role: 'because'; np: NP } => ({ role: 'because', np });
const along_ = (np: NP): { role: 'along'; np: NP } => ({ role: 'along', np });
const beside_ = (np: NP): { role: 'before'; np: NP } => ({ role: 'before', np });

/** In what state a king says he found the place, and in what state it was. */
function found(p: Page, x: Site): void {
  const { s, v, e, w } = x;
  const { lore } = s;
  const thing = it_;
  const kind = e.what;
  if (e.again && w) {
    const last = w.history.filter((h) => h.year < e.year).pop();
    const ruined = last && last.what !== 'rebuilt' ? last : undefined;
    if (ruined) {
      const foe = lore.ch.eventsOfTown(s.town).find((y): y is Extract<HEvent, { t: 'sack' }> => y.t === 'sack' && y.year === ruined.year);
      const long = e.year - ruined.year;
      if (ruined.what === 'burned' || ruined.what === 'robbed') p.say(did(ruined.what === 'burned' ? 'burn-down' : 'plunder', foe && foe.by >= 0 ? thepl('man', { of: stateName(foe.by) }) : the('enemy'), thing));
      else p.say(did('fall', thing, to(the('ground'))));
      p.true('event', { ...(foe ? { event: foe.id } : {}), settlement: s.town }, `It had lain so for ${long} years.`);
      if (long > 40) p.say(did('live', pl('owl'), at(it_)));
      return;
    }
    // It was in good order. A king who repairs something would rather have found a ruin.
    const since_ = e.year - (last?.year ?? w.built);
    p.say(...s.f.one<() => Line[]>('ruin', [() => [was(thing, 'old'), did('fall', of(kind === 'wall' ? 'gate' : kind === 'canal' ? 'bank' : 'roof', it_))], () => [did('find', v.me, it_, { obl: [as(a('ruin'))] })], () => [did('forget', thepl('king', { rel: was(gap(), before(v.me)) }), it_)], () => [did('grow', c('grass'), at(of('wall', it_, { num: 'pl' })))]])());
    p.claim('event', since_ < 90 ? 'false' : 'true', since_ < 90 ? `It was standing. It had been ${last ? 'repaired' : 'built'} only ${since_} years before.` : undefined, { event: e.id, settlement: s.town });
    return;
  }
  const older = lore.ch.town(s.town).works.find((y) => y.id !== e.work && y.kind === kind && y.built < e.year && (kind !== 'temple' || y.deity === w?.deity));
  const xs: (() => Line)[] = [() => did('build', some('no', 'king', { rel: was(gap(), before(v.me)) }), a(kind, { ...(kind === 'temple' ? { of: named(x.g) } : {}) }), 'here'), () => was(some('no', kind), 'here', 'formerly')];
  if (s.rng.fork('found').chance(kind === 'temple' || kind === 'palace' || kind === 'wall' || kind === 'canal' ? 0.5 : 0.15)) {
    p.say(s.f.one('unbuilt', xs)());
    p.claim('event', older ? 'false' : 'true', older ? `There had been one since long before, built ${e.year - older.built} years earlier${older.by >= 0 ? ` by ${s.call(named(lore.great(older.by)))}` : ''}.` : undefined, { event: e.id, settlement: s.town });
  }
}

export function building(p: Page, s: Scene, e: Building, who: PersonId, long: boolean): void {
  const { lore, rng } = s;
  const w = lore.ch.town(e.settlement).works.find((x) => x.id === e.work);
  const g = w?.deity !== undefined ? lore.god(w.deity, 0) : s.gods[0]!;
  const v = voiceOf(s, who);
  const x: Site = { s, v, g, e, w };
  const thing = work(lore, e.what, w?.deity, townName(e.settlement));
  const verb = e.again ? 'repair' : 'build';
  p.title = `${s.call(named(lore.great(who)))} ${e.again ? 'repairs' : 'builds'} ${s.call(thing)}`;
  if (!long) {
    // What is pressed into every hundredth brick.
    const full = s.f.titled(who, [g], 2);
    p.say(
      ...s.f.one<() => Line[]>('brick', [
        () => [did(verb, full, thing)],
        () => [item(full), does('own', v.me, this1('house'))].slice(0, 1).concat([did(verb, he(lore.great(who)), thing)]),
        () => [line(for_(named(g, { appos: [of('lord', he(lore.great(who)))] }))), did(verb, full, this1(e.what === 'temple' || e.what === 'palace' ? 'house' : e.what))],
        () => [item(the(e.what, { of: full }))],
      ])(),
    );
    p.true('event', { event: e.id, person: who, settlement: e.settlement });
    p.true('reign', { person: who, polity: s.polity });
    return;
  }
  introduce(p, s, v, g);
  const done = (): void => {
    p.say(did(verb, v.me, thing, ...(e.what === 'temple' ? [for_(of('lord', v.me))] : [])));
    p.true('event', { event: e.id, person: who, settlement: e.settlement });
  };
  const ruinFirst = s.f.one('ruin-first', [true, false]);
  if (ruinFirst) {
    p.say(did('want', v.me, that(v_(verb, v.me, thing)), ...(e.again ? [] : [{ adv: ['long-ago'] }]))).true('event', { event: e.id, settlement: e.settlement });
    found(p, x);
  } else {
    done();
    found(p, x);
  }
  const pool = DETAILS[e.what](x).filter((y): y is Line[] => Array.isArray(y) && y.length > 0);
  const pick = rng.fork('details').sample(pool.map((_, i) => i), Math.min(pool.length, rng.fork('n').between(2, 4))).sort((i, j) => i - j);
  for (const i of pick) p.say(...pool[i]!);
  if (ruinFirst) p.say(both(did(verb, v.me, it_, from(the('foundation')), to(the('roof'))), did('make', v.me, it_, { obl: [like(the('mountain'))] })));
  wish(p, s, v, g);
  if (e.what !== 'stela') posterity(p, s, v, this1(e.what === 'temple' ? 'temple' : e.what), s.gods, rng.fork('curses').between(1, 3), rng.fork('curse'));
  s.f.dated(p, s.year, s.day);
}

// -- Victories --------------------------------------------------------------------------------------------------------

function victory(p: Page, s: Scene, war: Extract<HEvent, { t: 'war' }>, who: PersonId, events: readonly HEvent[], where: SettlementId): void {
  const { lore, rng } = s;
  const foe = war.attacker === s.polity ? war.defender : war.attacker;
  const g = s.gods.find((x) => x.domain === 'war' || x.domain === 'storm') ?? s.gods[0]!;
  const v = voiceOf(s, who);
  const vain = Math.min(1, 0.25 + 0.8 * lore.h.persons[who]!.traits.vain);
  p.title = `Victory of ${s.call(named(lore.great(who)))} over ${s.call(stateName(foe))}`;
  introduce(p, s, v, s.gods[0]!);
  if (war.attacker === s.polity && rng.fork('oracle').chance(0.6))
    p.say(
      ...s.f.one<() => Line[]>('royal-oracle', [
        () => [did('to-order', named(g), v.me, that(v_('march', v.me)))],
        () => [did('go', named(g), before(v.me)), did('sink', of('heart', thepl('enemy'), { num: 'pl' }))],
        () => [did('ask', v.me, named(g)), did('give', he(g), a('sign', { adj: ['good'] }), r(v.me))],
        () => [did('trust', v.me, named(g))],
      ])(),
    );
  const eye = { ...(v.first ? { me: who } : { him: who }), ours: s.polity, rng: rng.fork('eye') };
  relate(p, s, events, { eye, vain, bold: vain > 0.55 }, 7);
  if (rng.fork('spoil').chance(0.6)) {
    const spoil = rng.fork('spoils').pick<Line[]>([
      [did('put', v.me, of('sword', of('king', stateName(foe)), {}), at(the('temple', { of: named(g) })))],
      [does('weep', thepl('woman', { of: stateName(foe) })), does('dance', thepl('woman', { of: stateName(s.polity) }))],
      [did('take', v.me, and(of('horse', they, { num: 'pl' }), of('chariot', they, { num: 'pl' }), of('gold', they)))],
      [did('flee', of('king', stateName(foe)), 'alone', like(a('mouse')))],
    ]);
    p.say(...spoil);
  }
  p.say(did('set-up', v.me, this1('stela'), where === lore.ch.capitalOf(s.polity, s.year) ? before(the('gate', { of: the('temple', { of: named(g) }) })) : at(townName(where)), ...(rng.fork('see').chance(0.5) ? [{ link: 'so-that' as const, c: may('see', some('every', 'person'), it_) }] : [])));
  posterity(p, s, v, this1('stela'), s.gods, rng.fork('curses').between(1, 3), rng.fork('curse'));
}

// -- How somebody came to the throne ----------------------------------------------------------------------------------

function apology(p: Page, s: Scene, r_: Reign, old: Reign): void {
  const { lore, rng } = s;
  const v: Voice = { who: r_.person, me: I, first: true, polity: s.polity };
  const g = s.gods[0]!;
  const O = lore.great(old.person);
  const his = lore.h.persons[old.person]!.traits;
  p.title = `${s.call(named(lore.great(r_.person)))} explains how he came to the throne`;
  introduce(p, s, v, g);
  const x = { person: old.person, polity: s.polity };
  p.say(did('sit', named(O), at(the('throne')), before(I)));
  const faults: [Line[], boolean, string][] = [
    [[did('come', the('widow'), to(of('door', he(O)))), did('sleep', he(O))], his.just > 0.45, 'He had been known as a fair judge.'],
    [[did('forget', he(O), thepl('god')), did('grow', c('grass'), at(of('altar', they, { num: 'pl' })))], his.pious > 0.45, 'He had been generous to the temples.'],
    [[but(did('to-count', he(O), of('gold', he(O))), did('to-count', he(O), of('soldier', he(O), { num: 'pl' }), not))], his.vain < 0.5, 'Nobody else says so.'],
    [[did('to-fear', he(O), the('enemy'))], his.martial > 0.45, 'He had fought more than one war.'],
  ];
  for (const [xs, lie, truth] of rng.fork('faults').sample(faults, 2)) {
    p.say(...xs);
    p.claim('authority', lie ? 'false' : 'true', lie ? truth : undefined, x);
  }
  p.say(did('turn', of('face', named(g)), from(he(O))));
  const how = { killed: 'was killed', assassinated: 'was murdered', deposed: 'was driven out', battle: 'fell in battle', died: 'died', abdicated: 'gave up the throne', plague: 'died of the plague', 'end-of-state': 'fell with his state' }[old.end];
  p.say(rng.fork('end').pick<Clause>([did('die', he(O), on(some(1, 'night'))), did('leave', he(O), the('house'), { adv: ['alone'] }), did('take', c('sickness'), he(O))]));
  p.claim('event', old.end === 'died' || old.end === 'plague' ? 'true' : 'false', old.end === 'died' || old.end === 'plague' ? undefined : `${s.call(named(O))} ${how}, and ${s.call(named(lore.great(r_.person)))} knew who had done it.`, x);
  p.say(did('want', I, the('throne'), not));
  p.say(did('come', the('people'), to(my('door')), on(c('night'))), did('say', I, that(is(I, a('man', { adj: ['small'] })))), did('return', they, on(c('day', { ord: 3 }))));
  p.claim('authority', 'false', `Nobody came. He took the throne with the help of his soldiers.`, { person: r_.person, polity: s.polity });
  p.say(...s.f.one<() => Line[]>('new-king', [() => [did('release', I, thepl('debt', { of: the_('poor') }))], () => [did('open', I, thepl('prison'))], () => [did('give-back', I, thepl('field', { rel: did('take', he(O), gap()) }))]])());
  p.say(does('say', pl('person', { adj: ['wicked'] }), { ...that(did('kill', I, he(O))) }), does('to-lie', they));
  p.claim('event', old.end === 'killed' || old.end === 'assassinated' ? 'false' : 'true', old.end === 'killed' || old.end === 'assassinated' ? 'They did not lie.' : undefined, x);
  posterity(p, s, v, this1('writing'), s.gods, 2, rng.fork('curse'));
}

/** A whole reign on one stone, while there is still somebody to order it. */
function deeds(p: Page, s: Scene, r_: Reign): void {
  const { lore, rng } = s;
  const v = voiceOf(s, r_.person);
  const vain = Math.min(1, 0.3 + 0.7 * lore.h.persons[r_.person]!.traits.vain);
  const all = doings(lore, s.polity, s.town, r_.from, s.year);
  const good = all.filter((e) => luckOf(lore, e, s.polity) > 0 || (e.t === 'building' && e.by === r_.person && e.what !== 'stela' && e.what !== 'tomb') || (e.t === 'reform' && e.person === r_.person));
  // One battle stands for a war.
  const wars = new Set<number>();
  const best = good.filter((e) => e.t !== 'battle' || (!wars.has(e.war) && wars.add(e.war))).sort((x, y) => y.weight - x.weight || x.id - y.id).slice(0, 7).sort((x, y) => x.year - y.year || lore.dayOf(x) - lore.dayOf(y) || x.id - y.id);
  p.title = `The deeds of ${s.call(named(lore.great(r_.person)))}`;
  introduce(p, s, v, s.gods[0]!);
  p.say(did('reign', v.me, { obl: [{ role: 'during', np: some(yearsOf({ ...r_, to: s.year }), 'year') }] })).true('reign', { person: r_.person, polity: s.polity });
  relate(p, s, best, { eye: { ...(v.first ? { me: r_.person } : { him: r_.person }), ours: s.polity, rng: rng.fork('eye') }, vain }, 7);
  const lost = all.filter((e) => luckOf(lore, e, s.polity) < 0 && e.t !== 'famine').sort((x, y) => y.weight - x.weight || x.id - y.id)[0];
  if (lost) p.claim('event', 'omits', `Not mentioned: ${s.tell(lost)}`, { event: lost.id });
  const hungry = all.find((e) => e.t === 'famine');
  const boasts: [Line[], string | undefined][] = [
    [[did('die', some('no', 'person'), because_(c('hunger')), on(of('day', v.me, { num: 'pl' })))], hungry && s.tell(hungry)],
    [[did('sleep', the('maiden'), at(the('road')))], undefined],
    [[was(some('no', 'thief'), at(the('land')))], undefined],
    [[did('eat', and(the('wolf'), the('lamb')), 'together')], undefined],
    [[did('strike', v.me, some('no', 'person'), without(a('cause')))], undefined],
  ];
  for (const [xs, lie] of rng.fork('boasts').sample(boasts, 2)) {
    p.say(...xs);
    if (lie) p.claim('event', 'false', lie, { event: hungry!.id });
  }
  wish(p, s, v, s.gods[0]!);
  posterity(p, s, v, this1('stela'), s.gods, 2, rng.fork('curse'));
}

function statue(p: Page, s: Scene, who: PersonId): void {
  const { rng } = s;
  const g = s.gods[0]!;
  const full = s.f.titled(who, s.gods, 3);
  const him = he(s.lore.great(who));
  p.title = `Image of ${s.call(named(s.lore.great(who)))}`;
  p.say(...s.f.one<() => Line[]>('statue', [() => [item(the('image', { of: full }))], () => [is(I, full)], () => [is(this_, full)], () => [item(full)]])());
  p.true('reign', { person: who, polity: s.polity });
  if (rng.chance(0.5)) p.say(...rng.pick<Line[]>([[does('stand', him, before(named(g))), does('sleep', him, not)], [does('pray', him, r(named(g)), 'always')], [does('see', him, the('gate', { of: the('temple') }))], [is(the('stone'), 'hard'), is(of('word', him), 'true')]]));
}

// -- What gets a stone ------------------------------------------------------------------------------------------------

const WHERE: Partial<Record<Work['kind'], Place>> = { temple: 'temple', palace: 'palace', wall: 'gate', harbour: 'gate', market: 'market', tomb: 'tomb', workshop: 'workshop' };

export function kings(d: Desk): void {
  const { lore } = d;
  const { ch } = lore;
  const { town } = d;
  /** Further languages: that of the townspeople beside that of the court. */
  const also = (year: number, rng: Rng, p = 0.45): Pick<Note, 'also'> => {
    const p_ = ch.stateOf(town, year);
    const court = p_ < 0 ? -1 : d.chancery(year);
    const people = ch.peopleOf(town, year);
    return court >= 0 && people !== court && rng.fork('also').chance(p) ? { also: [{ comm: people }] } : {};
  };
  const add = (n: Omit<Note, 'genre' | 'support'> & { support: Support }): void => d.add({ genre: 'royal-inscription', ...n });

  const erased = new Map<PersonId, NonNullable<Reign['erasedBy']>>();
  for (const e of ch.eventsOfTown(town)) {
    if (e.t !== 'building' || e.by < 0) continue;
    const rng = d.rng('stone', e.id);
    const polity = ch.stateOf(town, e.year);
    if (polity < 0) continue;
    const reign = reignOf(lore, polity, e.by, e.year);
    if (!reign || reign.to < e.year) continue;
    if (reign.erasedBy) erased.set(e.by, reign.erasedBy);
    const { traits } = lore.h.persons[e.by]!;
    const big = ['temple', 'palace', 'wall', 'canal'].includes(e.what);
    const day = Math.min(lore.yearDays - 1, lore.dayOf(e) + 1);
    const place = WHERE[e.what] ?? 'open';
    const voice = lore.great(e.by);
    if (rng.fork('long').chance((big ? 0.7 : 0.35) + 0.3 * traits.vain))
      add({ key: `b${e.id}`, year: e.year, day, place, voice, events: [e.id], support: rng.fork('on').pick(e.what === 'wall' || e.what === 'canal' ? ['stela', 'wall'] : ['cylinder', 'wall', 'stela']), ...also(e.year, rng), write: (p, s) => building(p, s, e, e.by, true) });
    if (big && rng.fork('brick').chance(0.75)) add({ key: `k${e.id}`, year: e.year, day, place, voice, events: [e.id], support: 'tablet', care: 0.5, write: (p, s) => building(p, s, e, e.by, false) });
    // A later king who could not bear the name had it cut out and put his own in its place.
    const by = reign.erasedBy;
    if (by && big && ch.stateOf(town, by.year) === polity && rng.fork('cut').chance(0.6))
      add({
        key: `c${e.id}`, year: by.year, day: rng.fork('cutday').int(lore.yearDays), place, voice: lore.great(by.person), events: [e.id], support: 'wall',
        write: (p, s) => {
          building(p, s, e, by.person, false);
          p.claim('authority', 'false', `It was ${s.call(named(voice))} who built it, ${by.year - e.year} years earlier. The name was cut out and this one put in its place.`, { event: e.id, person: e.by });
        },
      });
  }

  // Wars, reigns and statues where the kings live, and stelae where they won.
  const states = [...new Set(ch.town(town).rule.map((x) => x.polity).filter((x) => x >= 0))];
  for (const polity of states) {
    const st = ch.state(polity);
    const reigns = st.reigns;
    const here = (year: number): boolean => ch.capitalOf(polity, year) === town && ch.stateOf(town, year) === polity;
    reigns.forEach((r_, i) => {
      if (d.tradition(r_.from) < 0 && d.tradition(r_.to) < 0) return;
      const rng = d.rng('reign', polity, i);
      const next = reigns[i + 1]?.from ?? r_.to;
      const at_ = (x: number): number => Math.min(Math.max(r_.from, next - 1), r_.from + x);
      const person = lore.h.persons[r_.person]!;
      const voice = lore.great(r_.person);
      const old = reigns[i - 1];
      const y = at_(rng.fork('ay').between(0, 3));
      if (old && r_.how === 'usurped' && here(y) && rng.fork('apology').chance(0.35 + 0.5 * person.traits.vain)) add({ key: `a${polity}.${i}`, year: y, day: rng.int(lore.yearDays), place: 'palace', voice, events: [], support: rng.fork('on').pick(['stela', 'rock', 'cylinder']), ...also(y, rng), write: (p, s) => apology(p, s, r_, old) });
      const z = at_(rng.fork('sy').between(1, 15));
      if (here(z) && rng.fork('statue').chance(0.25 + 0.45 * person.traits.vain)) add({ key: `s${polity}.${i}`, year: z, day: rng.fork('sd').int(lore.yearDays), place: rng.fork('where').pick(['temple', 'palace', 'gate']), voice, support: 'statue', write: (p, s) => statue(p, s, r_.person) });
      const late = next - 1;
      if (late - r_.from >= 12 && here(late) && rng.fork('deeds').chance(0.2 + 0.4 * person.traits.vain)) add({ key: `d${polity}.${i}`, year: late, day: rng.fork('dd').int(lore.yearDays), place: 'temple', voice, support: rng.fork('on').pick(['stela', 'wall', 'rock']), ...also(late, rng), write: (p, s) => deeds(p, s, r_) });
    });
    for (const e of ch.eventsOfState(polity)) {
      if (e.t !== 'war' || (d.tradition(e.year) < 0 && d.tradition(e.endYear) < 0)) continue;
      const rng = d.rng('war', e.id, polity);
      // One stone for one king's part in the war, once there is something to show for it.
      const part = ch.eventsOfWar(e.war).filter((x) => ['battle', 'siege', 'sack', 'conquest', 'deportation', 'treaty', 'tribute'].includes(x.t));
      const wins = part.filter((x) => luckOf(lore, x, polity) > 0 && x.t !== 'treaty' && x.t !== 'tribute');
      const lastOne = part.filter((x) => x.t !== 'treaty' && x.t !== 'tribute').pop();
      const year = (wins[wins.length - 1] ?? lastOne)?.year;
      if (year === undefined) continue;
      const r_ = ch.reignAt(polity, year);
      if (!r_) continue;
      const { vain } = lore.h.persons[r_.person]!.traits;
      if (wins.length === 0 && !(vain > 0.6 && part.some((x) => x.t === 'battle'))) continue;
      const mine = [...(e.year >= r_.from ? [e as HEvent] : []), ...part.filter((x) => x.year >= r_.from && x.year <= year)];
      const place = wins.find((x) => 'settlement' in x && x.settlement === town);
      const seat = here(year);
      if (!(seat && rng.fork('home').chance(0.45 + 0.5 * vain)) && !(place && ch.stateOf(town, year) === polity && rng.fork('there').chance(0.25 + 0.3 * vain))) continue;
      add({ key: `w${e.id}.${polity}`, year, day: Math.min(lore.yearDays - 1, Math.max(...mine.filter((x) => x.year === year).map((x) => lore.dayOf(x)), 0) + 20), place: seat ? 'temple' : 'gate', voice: lore.great(r_.person), events: mine.map((x) => x.id), support: rng.fork('on').pick(['stela', 'stela', 'rock', 'wall']), ...also(year, rng), write: (p, s) => victory(p, s, e, r_.person, mine, town) });
    }
  }
}
