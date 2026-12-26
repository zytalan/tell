/**
 * What stands on graves. The words around a life are always the same in one place and time: whose grave, how many years, a wish
 * for the dead, a threat for the robber. Between them is room for two or three lines about somebody who will not come back, and
 * those are true, because the neighbours can read them too. Only of kings nobody says what they died of.
 */
import { ramp, type Rng } from '../kernel/index.ts';
import type { HEvent, Person, PersonRole, PolityId } from '../history/types.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { alive, called, type House, type Small } from './folk.ts';
import type { Line } from './letters.ts';
import type { Page } from './page.ts';
import { doings, luckOf, reignOf, relate, yearsOf } from './past.ts';
import type { Clause, ConceptId, NP } from './say.ts';
import {
  I, a, about, along, and, asks, because, at, before, both, c, cry, did, do_, does, doing, dont, during, ere, for_, from, gap, has, he, if_, is, item, may, mayBe, my, named, not, of, on, over, pl, r, rel, some, someone, that, that1, the, thepl, they, this1,
  this_, through, to, under, until, voc, was, we, when, will, with_, without, you,
} from './say.ts';
import { crown, dark, stateName, townName } from './tidings.ts';
import type { Support } from './types.ts';

const it_: NP = { t: 'np', head: { t: 'pro', p: 3 }, num: 'sg' };
const that_: NP = { ...it_, dem: 'that' };
const nobody = some('no', 'person');
const many = some('many', 'person', { num: 'pl' });
/** "One of them." */
const one_: NP = { ...they, count: 1 };

interface Life {
  s: Scene;
  h: House;
  w: Small;
  /** "I" or "he", as graves speak here. */
  me: NP;
  /** Whole years. */
  age: number;
  /** Children he had, and those who can stand at the grave. */
  born: Small[];
  left: Small[];
  /** Husband or wife, dead or alive. */
  mate: Small | undefined;
  rng: Rng;
}

/** What a trade leaves to say. */
const TRADE_LIFE: Record<string, readonly ((x: Life) => Line[] | undefined)[]> = {
  smith: [({ me }) => [did('know', of('hand', me, { num: 'pl' }), the('fire')), is(they, 'cold', 'now')], ({ me }) => [did('forge', me, and(some(1000, 'sickle'), some(1, 'sword'))), did('remember', me, the('sword'))]],
  potter: [({ me }) => [does('drink', you, from(of('cup', me)))], ({ me }) => [did('make', me, pl('pot'), from(c('earth'))), does('make', the('earth'), a('pot'), from(me), 'now')]],
  weaver: [({ me }) => [did('weave', me, the('garment', rel(does('wear', me, gap()))))], () => [is(a('cloak'), at(the('loom'))), does('have', it_, some('no', 'hem'))]],
  baker: [({ me }) => [did('eat', the('street'), from(of('hand', me)))], ({ me, age }) => [did('rise', me, before(the('sun')), during(some(Math.max(5, age - 14), 'year'))), does('sleep', me, 'now')]],
  brewer: [() => [dont('weep'), do_('drink')], ({ me, age }) => (age > 58 ? [did('drink', me, c('water'), 'never'), was(me, 'old')] : undefined)],
  farmer: [
    ({ me, left, w }) => (w.father ? [did('to-plough', me, the('field', { of: of('father', me) })), left.some((k) => k.sex === 'm') ? does('to-plough', of('son', me), it_, 'now') : does('to-plough', a('stranger'), it_, 'now')] : undefined),
    ({ me }) => [did('feed', the('earth'), me), does('feed', me, it_, 'now')],
    ({ me }) => [did('look', me, the('sky'), 'daily'), does('need', me, some('no', 'rain'), 'now')],
  ],
  shepherd: [({ me }) => [did('to-count', me, of('sheep', me, { num: 'pl' }), on(some('every', 'evening'))), doing('wait', they, 'still')], ({ me }) => [did('know', me, some('every', 'sheep')), did('know', they, me)]],
  merchant: [({ me, rng }) => [did('see', me, some(rng.between(5, 14), 'town')), does('rest', me, at(the('town', rel(did('be-born', me, at(gap()))))))], ({ me }) => [did('pay', me, of('debt', me, { num: 'pl' })), does('owe', many, c('silver'), r(me))], ({ me }) => [was(of('scales', me), 'just'), do_('ask', r(of('enemy', me, { num: 'pl' })))]],
  sailor: [({ me }) => [did('take', the('sea'), me, not), did('take', a('fever'), me)], ({ me }) => [did('see', me, pl('star', rel(has('see', nobody, gap(), 'here'))))]],
  fisherman: [({ me }) => [did('see', me, the('fish', { adj: ['big'] }), 'once'), did('believe', nobody, me)]],
  physician: [({ me }) => [did('heal', me, many), did('die', they, 'afterwards')], ({ me }) => [did('know', me, of('name', c('sickness', { count: 'every' }))), did('know', the('sickness', { adj: ['last'] }), of('name', me))]],
  midwife: [({ me }) => [did('come', the('street', { count: 'half' }), through(of('hand', me, { num: 'pl' })), to(the('world')))], ({ me, rng }) => [did('hear', me, the('voice', { adj: ['first'], of: some(rng.between(3, 9) * 100, 'child', { num: 'pl' }) }))]],
  scribe: [({ me }) => [did('write', me, pl('letter'), for_(pl('person', { count: 'other' }))), is(this_, of('letter', me))], ({ me }) => [did('write', me, this_), is(some('no', 'mistake'), at(it_))]],
  priest: [
    ({ me, age }) => [did('open', me, the('gate', { of: the('temple') }), on(some('every', 'morning')), during(some(Math.max(4, age - 24), 'year'))), does('open', c('man', { count: 'other' }), it_, 'now')],
    ({ me }) => [did('feed', me, thepl('god')), did('eat', they, not), did('know', me, that_)],
  ],
  soldier: [({ me }) => [did('see', the('enemy'), of('back', me), not)], ({ me }) => [did('kill', me, pl('man', rel(did('know', me, gap(), not)))), does('see', me, they, 'now')]],
  carpenter: [({ me }) => [did('make', me, pl('coffin')), did('make', me, this1('coffin'), 'also'), is(it_, 'good')], ({ me }) => [did('make', me, the('bed', { num: 'pl', of: this1('street') })), does('sleep', me, at(the('earth')))]],
  overseer: [({ me }) => [did('to-love', nobody, me), is(the('wall'), 'straight')]],
};

interface Word {
  w?: number;
  /** The sentences, or nothing if they would not be true. */
  say(x: Life): Line[] | false | undefined;
}

/** What can be said of anybody, if it is so. */
const ANYBODY: readonly Word[] = [
  { say: ({ me, s }) => s.lore.planet.coastal[s.lore.cell(s.town)] !== 1 && [did('want', me, that({ t: 'clause', v: 'see', a: me, p: the('sea') })), did('see', me, it_, not)] },
  { say: ({ me, age }) => age > 40 && [did('to-plant', me, a('tree'), before(the('door'))), has('give', it_, c('fruit'), 'not-yet')] },
  { say: ({ me, w }) => w.tone.anxious > 0.55 && [did('close', me, the('door'), on(some('every', 'evening'))), did('come', c('death'), not, through(the('door')))] },
  { say: ({ me, w }) => w.tone.dry > 0.55 && [did('say', the('physician'), that(will('live', me)))] },
  { say: ({ me, w }) => w.tone.blunt > 0.55 && [did('say', me, the('truth')), did('come', some('few', 'person', { num: 'pl' }), to(the('funeral')))] },
  { say: ({ me, w }) => w.tone.pious > 0.55 && [did('pray', me, 'daily'), does('know', me, not, asks('who', did('hear', it_, it_)))] },
  { w: 2, say: ({ me, h, w, s, rng }) => (w === h.head && alive(h.brother, s.year) ? [did('to-quarrel', me, along(of('brother', me)), during(some(rng.between(5, 20), 'year'))), did('carry', that1('brother'), me, to(this1('grave')))] : undefined) },
  { say: ({ me, h }) => h.wealth < 0.4 && [did('own', me, some(1, 'ox')), was(it_, a('ox', { adj: ['good'] }))] },
  { say: ({ me, h }) => h.wealth > 0.6 && [does('have', me, the('bread', rel(did('eat', me, gap())))), does('have', of('son', me, { num: 'pl' }), the('remainder'))] },
  { say: ({ me, h }) => [did('to-lie', me, r(named(h.rival)), 'once')] },
  { w: 1.5, say: ({ me, born, left }) => born.length - left.length > 0 && left.length > 0 && [did('bury', me, some(born.length - left.length, 'child', { num: 'pl' })), did('bury', some(left.length, 'child', { num: 'pl' }), me)] },
  { w: 1.5, say: ({ left }) => left.length > 1 && [does('stand', some(left.length, 'child', { num: 'pl' }), 'here')] },
  { w: 2, say: ({ me, mate, s, w }) => mate !== undefined && !alive(mate, s.year) && [does('lie-down', named(mate, { appos: [of(w.sex === 'f' ? 'husband' : 'wife', me)] }), 'here', 'also')] },
];

/** A husband on his wife. He is the one who speaks. */
const HER: readonly Word[] = [
  { say: ({ me }) => [did('to-quarrel', me, along(my('mother')), 'never'), does('say', my('mother'), it_)] },
  { say: ({ me }) => [both(did('spin', me, c('wool')), did('keep', me, the('house')), did('laugh', me))] },
  { w: 2, say: () => [is(the('bed'), 'wide', 'now')] },
  { say: ({ me, age }) => age > 30 && [did('live', we, at(some(1, 'house')), during(some(Math.max(2, age - 18), 'year'))), does('know', me, all_)] },
  { w: 4, say: ({ me, age, rng }) => age < 27 && [did('give-birth', me, a(rng.fork('child').chance(0.5) ? 'son' : 'daughter')), did('hear', me, of('voice', it_), not)] },
];
const all_ = some('every', 'thing');

/** Small graves. */
const CHILD: readonly ((me: NP, months: number, rng: Rng) => Line[] | false)[] = [
  (me, m) => m > 30 && [did('to-fear', me, the('darkness')), do_('leave', a('lamp'))],
  (me, m) => m > 12 && [did('give', of('mother', me), of('necklace', someone('f')), r(me)), does('touch', it_, of('foot', me, { num: 'pl' }))],
  (me, m) => m > 36 && [did('ask', me, asks('where', does('go', the('sun')))), does('know', me, it_, 'now')],
  (_me, m) => m > 24 && [doing('wait', the('dog'), before(the('door')))],
  (me, m, rng) => m > 12 && m < 34 && [did('know', me, some(rng.between(4, 15), 'word')), was(one_, of('name', the('dog')))],
  (me, m, rng) => m >= 5 && m < 16 && [did('have', me, some(rng.between(2, 6), 'tooth'))],
  (me, m) => m > 30 && [did('want', me, a('horse')), is(this_, a('horse', { of: c('clay') }))],
  (me) => [dont('put', a('stone', { adj: ['heavy'] }), over(me))],
  (me, m) => m > 30 && [did('have', me, a('song')), does('sing', we, it_, not)],
  (me, m) => m > 40 && [did('show', me, a('frog'), r(some('every', 'person')))],
  (me, m) => m > 24 && [was(me, 'angry', because(the('rain')))],
  (me, m) => m > 30 && [did('to-hide', me, under(the('table')), on(some('every', 'evening'))), does('look', we, 'there', 'still')],
  (me, m) => m > 30 && [did('think', me, that(was(the('moon'), a('cake')))), did('say', we, that_, 'also')],
  (me, m) => m > 14 && [did('run', me, ere(did('walk', me)))],
  (me, m) => m > 60 && [did('to-lead', me, thepl('goose'), to(the('water'))), doing('stand', they, before(of('house', me)))],
  (me, m) => m < 9 && [did('die', me, ere(did('know', me, of('name', me))))],
];

/** The first words on a stone, by school: whose it is. */
function whose(p: Page, s: Scene, W: NP, first: boolean, by?: NP): void {
  p.say(
    ...(first
      ? s.f.one<() => Line[]>('grave-i', [() => [is(I, W)], () => [item(W), does('rest', I, 'here')], () => [does('rest', I, 'here'), is(I, W)]])()
      : s.f.one<() => Line[]>('grave-he', [
          () => [is(this_, the('grave', { of: W }))],
          () => [item(the('grave', { of: W }))],
          () => [does('rest', W, 'here')],
          () => [item(the('house', { adj: ['eternal'], of: W }))],
          () => (by ? [did('set-up', by, this1('stone'), for_(W))] : [item(the('stone', { of: W }))]),
          () => [item(undefined, to(thepl('god', { of: the('underworld') }))), item(W)],
        ])()),
  );
}

/** How the years of a life are given. Whoever got really old is a hundred. */
function aged(p: Page, s: Scene, me: NP, age: number, months?: number): void {
  if (months !== undefined && age < 2) return void p.say(did('live', me, during(some(Math.max(1, months), 'month'))));
  const old = age > 74 && s.rng.fork('hundred').chance(0.4);
  const n = some(old ? 100 : age, 'year');
  const xs: (() => Line[])[] = [() => [did('live', me, during(n))], () => [did('see', me, some(old ? 100 : age, 'summer'))], () => [did('eat', me, c('bread'), during(n))], () => [did('live', me, during(n))], () => []];
  const said = s.f.one('grave-age', xs)();
  p.say(...said);
  if (said.length > 0 && old) p.claim('quantity', 'inflated', `It was ${age}.`);
}

/** The last words, which are for whoever passes by. */
function parting(p: Page, s: Scene, me: NP): void {
  p.say(
    ...s.f.one<() => Line[]>('grave-end', [
      () => [voc(c('traveller')), do_('pour', c('water'), for_(me))],
      () => [mayBe(the('earth'), 'lightweight', for_(me))],
      () => [do_('say', of('name', me)), does('live', me, when(does('say', you, it_)))],
      () => [may('find', of('ghost', me), and(c('bread'), c('water')))],
      () => [cry('farewell')],
      () => [voc(c('traveller')), dont('weep')],
      () => [],
    ])(),
  );
}

/** Who opens this, and what becomes of him. */
function guard(p: Page, s: Scene, what: ConceptId, me: NP, n: number, royal = false): void {
  const deed = s.f.one<(x: NP) => Clause>('grave-breaker', [(x) => does('open', x, this1(what)), (x) => does('to-hurt', x, of('bone', me, { num: 'pl' })), (x) => does('put', x, a('stranger'), at(this1(what)))]);
  const gods = [...s.gods.filter((g) => g.domain === 'death'), ...s.gods.filter((g) => g.domain !== 'death')];
  s.f.curse(p, deed, gods, s.rng.fork('guard'), n, royal);
}

/** Something from outside that these years had in them, as the chronicle has it. */
function witnessed(x: Life): { e: HEvent; say: Line[] } | undefined {
  const { s, w, me, rng } = x;
  const { lore, town } = s;
  const { ch } = lore;
  const from_ = w.born + 6;
  const here = ch.eventsOfTown(town).filter((e) => e.year >= from_ && (e.year < s.year || (e.year === s.year && lore.dayOf(e) <= s.day)));
  const end = here.filter((e) => e.year >= s.year - 1);
  for (const e of end) {
    if (e.t === 'plague') return { e, say: [did('take', the('plague'), me)] };
    if (e.t === 'sack' && w.sex === 'm') return { e, say: [did('fall', me, before(the('gate')), when(did('come', e.by >= 0 ? thepl('man', { of: stateName(e.by) }) : pl('stranger'))))] };
    if (e.t === 'quake') return { e, say: [did('shake', the('earth')), did('fall', the('roof'), over(me))] };
  }
  const talked = until(did('die', me));
  const found = here.flatMap((e): { e: HEvent; say: Line[] }[] => {
    if (e.t === 'eclipse' && e.kind === 'solar' && e.magnitude > 0.6) {
      const child = e.year - w.born < 14 && rng.fork('small', e.id).chance(0.6);
      return [{ e, say: [did('see', me, the('day', rel({ ...dark(e.kind, e.magnitude), obl: [on(gap())] }))), child ? was(me, a('child'), 'then') : did('speak', me, about(it_), talked)] }];
    }
    if (e.t === 'plague') return [{ e, say: [did('enter', the('plague'), of('house', me)), did('leave', it_, me)] }];
    if (e.t === 'sack' && e.burned) return [{ e, say: [did('see', me, this1('town'), at(c('fire'))), did('build', me, of('house', me), 'again')] }];
    if (e.t === 'siege' && !e.taken) return [{ e, say: [did('eat', me, c('grass'), when(did('stand', thepl('man', { of: stateName(e.by) }), before(the('wall'))))), did('go', they, 'afterwards'), did('stay', me)] }];
    if (e.t === 'flood') return [{ e, say: [did('see', me, the('river'), at(the('street')))] }];
    if (e.t === 'building' && e.what === 'canal') return [{ e, say: [did('dig', me, the('canal')), does('drink', you, from(it_))] }];
    if (e.t === 'building' && (e.what === 'wall' || e.what === 'temple') && w.sex === 'm' && x.h.wealth < 0.6) return [{ e, say: [did('carry', me, pl('stone'), for_(the(e.what))), does('stand', it_, 'still')] }];
    return [];
  });
  const polity = ch.stateOf(town, s.year);
  if (w.sex === 'm' && polity >= 0 && w.trade !== 'priest')
    for (const e of ch.eventsOfState(polity)) {
      if (e.t !== 'battle' || e.year < w.born + 17 || e.year > Math.min(s.year, w.born + 45)) continue;
      const king = lore.ruler(polity, e.year);
      if (king && lore.rng.fork('campaign', w.ref.id, e.id).chance(w.trade === 'soldier' ? 0.7 : 0.12)) found.push({ e, say: [did('march', me, along(named(king, { appos: [crown(lore, (king.ref as { id: number }).id)] })), to(townName(e.near))), did('return', me)] });
    }
  return found.length > 0 ? rng.fork('witnessed').pick(found) : undefined;
}

/** A grave of the street: a father, a wife, an old mother. */
function grave(p: Page, s: Scene, h: House, w: Small): void {
  const { rng } = s;
  const hers = w === h.wife && w.sex === 'f' && alive(h.head, s.year) && rng.fork('hers').chance(0.7);
  const first = !hers && s.f.one('grave-voice', [true, false, false, true, false]);
  const me = first ? I : he(w);
  const born = w === h.head || w === h.wife ? [...h.sons, ...h.daughters].filter((k) => k.born <= s.year) : w === h.father || w === h.mother ? [h.head, h.brother, h.sister] : [];
  const mate = w === h.head ? h.wife : w === h.wife ? h.head : w === h.father ? h.mother : w === h.mother ? h.father : undefined;
  const x: Life = { s, h, w, me, age: s.year - w.born, born, left: born.filter((k) => alive(k, s.year)), mate, rng };
  const heir = x.left.find((k) => k.sex === 'm');
  const setter = hers ? named(h.head, { appos: [of('husband', he(w))] }) : heir ? named(heir, { appos: [of('son', he(w))] }) : undefined;
  p.title = `Grave of ${s.call(called(w, 'trade'))}`;
  whose(p, s, h.home !== undefined ? named(w, { appos: [c(w.trade === 'merchant' ? 'merchant' : w.sex === 'f' ? 'woman' : 'man', { of: townName(h.home) })] }) : called(w, w.father ? 'father' : 'trade'), first, setter);
  aged(p, s, me, x.age);
  const seen = rng.fork('seen').chance(0.4) ? witnessed(x) : undefined;
  if (seen) p.say(...seen.say).true('event', { event: seen.e.id, settlement: s.town });
  const lines: { w: number; say: Line[] }[] = [];
  for (const f of TRADE_LIFE[w.trade] ?? []) {
    const say = f(x);
    if (say) lines.push({ w: 2.2, say });
  }
  for (const y of [...(hers ? HER : []), ...ANYBODY]) {
    const say = y.say(x);
    if (say) lines.push({ w: (y.w ?? 1) * (hers && HER.includes(y) ? 4 : 1), say });
  }
  if (h.home !== undefined) lines.push({ w: 3, say: [do_('say', 'there', that(did('eat', me, 'rightly')), if_(does('go', you, to(townName(h.home)))))] });
  const n = (seen ? 0 : 1) + (rng.fork('n').chance(0.45) ? 1 : 0);
  for (let k = 0; k < n && lines.length > 0; k++) {
    const pick = rng.fork('line', k).weighted(lines.map((l) => l.w));
    p.say(...lines[pick]!.say);
    lines.splice(pick, 1);
  }
  parting(p, s, me);
  if (h.wealth > 0.55 && s.f.one('grave-guard', [true, false, true])) guard(p, s, 'grave', me, 1);
}

function smallGrave(p: Page, s: Scene, h: House, kid: Small, months: number): void {
  const me = he(kid);
  p.title = `Grave of a child, ${s.call(named(kid))}`;
  const parent = alive(h.head, s.year) ? h.head : h.wife;
  whose(p, s, named(kid, { appos: [of(kid.sex === 'f' ? 'daughter' : 'son', named(parent))] }), false, named(parent, { appos: [of(parent.sex === 'f' ? 'mother' : 'father', me)] }));
  aged(p, s, me, Math.floor(months / 12), months);
  const pool = CHILD.map((f, i) => f(me, months, s.rng.fork('child', i))).filter((y): y is Line[] => y !== false);
  p.say(...s.rng.fork('pick').pick(pool));
  if (s.rng.fork('end').chance(0.3)) parting(p, s, me);
}

/** Somebody who belonged to somebody. */
function slaveGrave(p: Page, s: Scene, h: House): void {
  const w = h.slave;
  const me = he(w);
  p.title = `Grave of ${s.call(named(w))}, a slave`;
  whose(p, s, named(w, { appos: [c(w.sex === 'f' ? 'slave-woman' : 'slave', { of: named(h.head) })] }), false, named(h.head));
  const xs: Line[][] = [
    [did('give', we, this1('name'), r(me)), did('have', me, a('name', { count: 'other' })), does('know', nobody, it_)],
    w.sex === 'f' ? [did('feed', me, my('son', { num: 'pl' })), does('weep', they)] : [did('carry', me, my('son', { num: 'pl' }), at(of('shoulder', me, { num: 'pl' }))), does('carry', they, me, 'now')],
    [did('speak', me, on(c('night'))), did('understand', nobody, of('language', me))],
  ];
  p.say(...s.rng.fork('slave').pick(w.comm === h.comm ? xs.slice(1, 2) : xs));
  if (s.rng.fork('end').chance(0.5)) parting(p, s, me);
}

// -- The great --------------------------------------------------------------------------------------------------------

const ALMS: readonly ((me: NP) => Line[])[] = [
  (me) => [both(did('give', me, c('bread'), r(the_hungry)), did('give', me, c('water'), r(the_thirsty)))],
  (me) => [did('speak', me, before(the('king')), for_(the('widow')))],
  (me) => [did('take', me, some('no', 'gift')), did('say', me, the('truth'), r(the('king')))],
  (me) => [did('do', me, c('evil'), 'never'), does('know', the('town'), it_)],
];
const the_hungry: NP = { t: 'np', head: { t: 'adj', id: 'hungry' }, num: 'pl', def: true };
const the_thirsty: NP = { t: 'np', head: { t: 'adj', id: 'thirsty' }, num: 'pl', def: true };
const nothing = some('no', 'thing');

function kingGrave(p: Page, s: Scene, x: Person, polity: PolityId): void {
  const { lore, rng } = s;
  const K = lore.great(x.id);
  const r_ = reignOf(lore, polity, x.id, s.year);
  const first = s.f.one('king-grave-voice', [true, false, true]);
  const me = first ? I : he(K);
  const full = s.f.titled(x.id, s.gods, 3);
  const heir = lore.ch.reignAt(polity, s.year);
  const son = heir && heir.person !== x.id && lore.h.persons[heir.person]!.father === x.id ? lore.great(heir.person) : undefined;
  p.title = `Coffin of ${s.call(named(K))}`;
  const things = { person: x.id, polity };
  p.say(
    ...s.f.one<() => Line[]>('king-grave', [
      () => [is(first ? I : this_, full)],
      () => (son ? [item(the('coffin', rel(did('make', named(son, { appos: [crown(lore, (son.ref as { id: number }).id, { of: stateName(polity) })] }), gap(), for_(full))))), ...(first ? [is(I, named(K))] : [])] : [item(the('coffin', { of: full }))]),
      () => [item(the('house', { adj: ['eternal'], of: full })), ...(first ? [is(I, named(K))] : [])],
      () => [does('rest', first ? I : full, 'here'), ...(first ? [is(I, full)] : [])],
    ])(),
  );
  p.true('reign', things);
  if (r_) {
    const n = yearsOf({ ...r_, to: Math.min(r_.to, s.year) });
    if (n > 0) p.say(did('reign', me, during(some(n, 'year')))).true('reign', things);
    const best = doings(lore, polity, s.town, r_.from, s.year)
      .filter((e) => luckOf(lore, e, polity) > 0 || (e.t === 'building' && e.by === x.id && e.what !== 'tomb' && e.what !== 'stela'))
      .sort((p_, q) => q.weight - p_.weight || p_.id - q.id)
      .slice(0, 3)
      .sort((p_, q) => p_.year - q.year || p_.id - q.id);
    relate(p, s, best, { eye: { ...(first ? { me: x.id } : { him: x.id }), ours: polity, rng: rng.fork('eye') }, vain: 0.2 + 0.5 * x.traits.vain }, 3);
    const end = r_.end;
    if (end === 'battle') p.say(did('fall', me, at(the('battle')))).true('event', things);
    else if (end !== 'died') {
      p.say(did('call', named(s.gods[0]!), me));
      p.claim('event', 'omits', { killed: 'He was killed.', assassinated: 'He was murdered.', deposed: 'He had been driven from the throne.', abdicated: 'He had given up the throne.', plague: 'It was the plague.', 'end-of-state': 'He was the last. His state was no more.' }[end], things);
    }
  }
  const bare = s.f.one<() => Line[]>('no-gold', [
    () => [did('take', me, nothing, along(me))],
    () => [does('have', me, some('no', 'gold'))],
    () => [did('come', me, without(c('gold')))],
    () => [],
  ])();
  p.say(...bare);
  guard(p, s, 'coffin', me, rng.fork('curses').between(2, 4), rng.fork('royal').chance(0.6));
}

/** Queens, generals, governors, priests: people who were there when it happened. */
function greatGrave(p: Page, s: Scene, x: Person, role: PersonRole, polity: PolityId): void {
  const { lore, rng } = s;
  const { ch } = lore;
  const K = lore.great(x.id);
  const first = s.f.one('grave-voice', [true, false, false, true, false]);
  const me = first ? I : he(K);
  const office: Partial<Record<PersonRole, ConceptId>> = { general: 'commander', governor: 'governor', priest: x.sex === 'f' ? 'priestess' : 'priest', prophet: 'prophet', scribe: 'scribe', heir: x.sex === 'f' ? 'daughter' : 'son', consort: x.sex === 'f' ? 'wife' : 'husband', merchant: 'merchant' };
  const lord = ch.reignAt(polity, Math.max(x.born, s.year - 1));
  const mate = role === 'consort' ? x.spouses.find((y) => ch.state(polity).reigns.some((r_) => r_.person === y)) : undefined;
  const whom = role === 'consort' ? (mate === undefined ? undefined : named(lore.great(mate), { appos: [crown(lore, mate, { of: stateName(polity) })] })) : role === 'heir' ? (x.father >= 0 ? named(lore.great(x.father)) : undefined) : role === 'general' && lord ? named(lore.great(lord.person)) : role === 'governor' ? townName(s.town) : role === 'priest' ? named(s.gods[0]!) : undefined;
  p.title = `Grave of ${s.call(named(K))}, ${office[role] ?? role}`;
  whose(p, s, named(K, { appos: [c(office[role] ?? 'servant', whom ? { of: whom } : {})] }), first);
  p.true(role === 'consort' || role === 'heir' ? 'kinship' : 'authority', { person: x.id, polity });
  aged(p, s, me, s.year - x.born);
  const facts = ch.eventsOfPerson(x.id).filter((e) => e.year <= s.year);
  let told = 0;
  for (const e of facts) {
    if (told >= 3) break;
    if (e.t === 'marriage' && role === 'consort' && e.between[0] !== e.between[1]) {
      const home = e.b === x.id ? e.between[1] : e.between[0];
      if (home === polity) continue;
      const n = e.year - x.born;
      p.say(did('come', me, from(stateName(home)), 'here', ...(n > 5 && n < 40 ? [when(was(me, 'young'))] : []))).true('event', { event: e.id, person: x.id, polity: home });
      p.say(...rng.fork('bride').pick<Line[]>([[did('ask', nobody, me)], [did('understand', me, nobody)], [did('teach', me, of('song', me, { num: 'pl' }), r(of('child', me, { num: 'pl' })))]]));
      told++;
    } else if (e.t === 'battle' && (e.commanders[0] === x.id || e.commanders[1] === x.id)) {
      const won = e.commanders[0] === x.id;
      if (!won) {
        const fell = facts.some((y) => y.t === 'death' && y.how === 'battle' && y.year === e.year);
        if (fell) p.say(did('fall', me, before(townName(e.near)))).true('event', { event: e.id, person: x.id });
        else p.claim('event', 'omits', `Not mentioned: ${s.tell(e)}`, { event: e.id });
        continue;
      }
      p.say(did('defeat', me, the('army', { of: stateName(e.loser) }), before(townName(e.near)))).true('event', { event: e.id, person: x.id });
      told++;
    } else if (e.t === 'building' && e.by === x.id) {
      p.say(did(e.again ? 'repair' : 'build', me, the(e.what))).true('event', { event: e.id, person: x.id });
      told++;
    }
  }
  const made = lore.h.traditions.find((t) => t.inventor === x.id);
  if (made) p.say(did('make', me, thepl('sign')), does('see', c('person', { count: 'every', rel: does('read', gap(), this_) }), with_(of('eye', me, { num: 'pl' })))).true('authority', { person: x.id }, 'He did make them.');
  const own: Partial<Record<PersonRole, readonly Line[][]>> = {
    heir: [[doing('wait', the('throne'), me), did('come', me, not)], [did('teach', of('father', me), thepl('law'), r(me)), does('know', me, they, 'still')]],
    prophet: [[did('say', me, the('thing', { num: 'pl', rel: will('come', gap()) })), did('laugh', they), did('come', they)], [did('speak', the('god'), through(of('mouth', me))), was(of('mouth', me), 'dry', 'afterwards')]],
    priest: [[did('hear', me, the('god'), 'once'), did('say', he({ sex: 'm' }), of('name', me))], [did('close', me, the('temple'), on(some('every', 'evening'))), does('close', c('man', { count: 'other' }), it_, 'now')]],
    consort: [[did('sit', me, before(the('throne'))), did('see', me, of('face', c('person', { count: 'every' })))], [did('to-love', me, the('garden')), do_('pour', c('water'), over(it_))]],
    general: [[did('return', pl('soldier', { count: 'many' }), along(me)), does('know', of('mother', they, { num: 'pl' }), of('name', me))], [did('eat', me, along(thepl('soldier')))]],
    governor: [[did('ask', the('king'), me, about(the('tax'))), did('answer', me, r(the('king')), about(the('rain')))]],
  };
  const ownLines = own[role];
  if (told < 2 && ownLines) p.say(...rng.fork('own').pick(ownLines));
  if (rng.fork('alms').chance(0.5)) p.say(...s.f.one('alms', ALMS)(me));
  parting(p, s, me);
  if (s.f.one('grave-guard', [true, false, true])) guard(p, s, 'grave', me, 2);
}

// -- Who gets a stone -------------------------------------------------------------------------------------------------

const STONES: readonly Support[] = ['stela', 'stela', 'stela', 'wall', 'rock'];

export function tombs(d: Desk): void {
  const { lore } = d;
  const { ch } = lore;
  const { town } = d;
  const add = (n: Omit<Note, 'genre' | 'place'>): void => d.add({ genre: 'epitaph', place: 'tomb', ...n });

  for (const h of d.folk.houses(town)) {
    // Peoples who leave their dead to the birds have nothing to write on.
    const custom = lore.comm(h.comm).customs.burial;
    const p = (custom === 'exposure' ? 0.04 : 0.19) * (0.35 + h.wealth);
    const rng = d.rng('grave', h.key);
    const sheet = (r_: Rng): Support => (custom === 'jar' || custom === 'cremation' ? (r_.chance(0.6) ? 'vessel' : 'stela') : h.wealth < 0.3 && r_.chance(0.5) ? 'wood' : r_.pick(STONES));
    for (const w of [h.head, h.wife, h.father, h.mother]) {
      const r_ = rng.fork(w.ref.id);
      if (w.died < h.from - 2 || w.died > h.to + 15 || !r_.chance(p)) continue;
      add({ key: `${w.ref.id}/grave`, year: w.died, day: r_.int(lore.yearDays), voice: w, comm: w.comm, support: sheet(r_.fork('on')), scribe: d.hand(w, w.died), ...(h.home !== undefined ? { also: [{ comm: ch.peopleOf(town, w.died) }] } : {}), write: (p_, s) => grave(p_, s, h, w) });
    }
    // Many children die; few of them get a stone.
    if (rng.fork('child').chance(p * 0.75) && h.head.sex === 'm') {
      const r_ = rng.fork('child', 0);
      const months = r_.chance(0.35) ? r_.between(1, 20) : r_.between(20, 130);
      const died = r_.between(h.from, h.to);
      const kid: Small = { ...d.folk.make({ id: `${h.key}/lost`, town, comm: h.comm, sex: r_.chance(0.5) ? 'm' : 'f', born: died - Math.floor(months / 12), trade: 'child', father: h.head, taken: [...h.sons, ...h.daughters].map((k) => k.ref.seed) }), died };
      add({ key: `${h.key}/lost`, year: died, day: r_.int(lore.yearDays), voice: kid, comm: h.comm, support: sheet(r_.fork('on')), scribe: d.hand(h.head, died), write: (p_, s) => smallGrave(p_, s, h, kid, months) });
    }
    if (h.wealth > 0.45 && h.slave.died <= h.to && rng.fork('slave').chance(0.07)) add({ key: `${h.key}/slavegrave`, year: h.slave.died, day: rng.fork('slave', 0).int(lore.yearDays), voice: h.slave, comm: h.comm, support: 'stela', scribe: d.hand(h.head, h.slave.died), write: (p_, s) => slaveGrave(p_, s, h) });
  }

  for (const { who: x, role, polity } of lore.buried(town)) {
    const rng = d.rng('tomb', x.id);
    const vain = x.traits.vain;
    if (role === 'ruler') {
      const r_ = reignOf(lore, polity, x.id, x.died);
      const after = ch.reignAt(polity, x.died);
      // Nobody carves a coffin for the man he has driven out.
      const p = after && after.how === 'usurped' && after.person !== x.id ? 0.06 : 0.2 + 0.3 * vain;
      if (r_ && rng.chance(p * ramp(x.died - r_.from, 0, 6))) add({ key: `king${x.id}`, year: x.died, day: rng.int(lore.yearDays), voice: lore.great(x.id), support: rng.fork('on').pick<Support>(['stela', 'wall', 'rock']), care: 0.95, write: (p_, s) => kingGrave(p_, s, x, polity) });
    } else if (role !== 'rebel' && rng.chance(role === 'general' || role === 'consort' ? 0.22 : 0.45))
      add({ key: `great${x.id}`, year: x.died, day: rng.int(lore.yearDays), voice: lore.great(x.id), support: rng.fork('on').pick(STONES), care: 0.9, write: (p_, s) => greatGrave(p_, s, x, role, polity) });
  }
}
