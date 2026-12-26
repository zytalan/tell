/**
 * Gifts to gods, which say so themselves. The form is always the same: who, to whom, sometimes what is hoped for. What it was
 * for is where people forget the form and start to talk. Kings give what they have carried off elsewhere, and now and then a
 * thing remembers where it stood before.
 */
import type { HEvent, SettlementId } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { alive, called, rivalOf, type House, type Small } from './folk.ts';
import { presentFor, titles, type God } from './gods.ts';
import type { Line } from './letters.ts';
import type { Page } from './page.ts';
import type { ConceptId, NP, Named } from './say.ts';
import {
  a, and, asks, at, before, both, but, c, did, does, during, for_, from, gap, has, he, I, is, it, item, line, may, must, named, not, of, on,
  pl, price, r, since, some, that, the, thepl, they, this1, this_, through, to, was, will, with_,
} from './say.ts';
import { townName } from './tidings.ts';
import type { Support } from './types.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

/** What a thing is, seen as something to write on. */
const BODY: Partial<Record<ConceptId, Support>> = {
  bowl: 'vessel', cup: 'vessel', jar: 'vessel', lamp: 'vessel', basket: 'vessel', image: 'statue', tablet: 'stela', altar: 'stela', anchor: 'stela', stela: 'stela', spindle: 'bone', comb: 'bone', bow: 'bone',
  bracelet: 'ring', ring: 'ring', necklace: 'ring',
};
const METAL = new Set<ConceptId>(['sword', 'axe', 'shield', 'helmet', 'mirror', 'hammer', 'sickle', 'spear', 'scales', 'cauldron']);
/** Things that are set up; the rest is brought. */
const STANDS = new Set<ConceptId>(['image', 'altar', 'stela', 'anchor']);

/** Something fit for this god that these people can make, and what the words on it stand on. */
export function present(s: Pick<Scene, 'lore' | 'comm' | 'year'>, g: God, rng: Rng): { thing: ConceptId; support: Support } {
  const thing = presentFor(g, rng);
  if (METAL.has(thing)) return s.lore.knows(s.comm, 'bronze', s.year) ? { thing, support: 'bronze' } : { thing: 'bowl', support: 'vessel' };
  // Nobody writes on a basket.
  return thing === 'basket' ? { thing: 'jar', support: 'vessel' } : { thing, support: BODY[thing] ?? 'stela' };
}

interface Gift {
  s: Scene;
  g: God;
  /** The god by name. */
  G: NP;
  /** Whoever gives, once he has been named. */
  him: NP;
  w: Small;
  h: House;
  thing: ConceptId;
  rng: Rng;
}

interface Reason {
  /** Only from people of these trades. */
  trades?: readonly ConceptId[];
  fits?(x: Gift): boolean;
  say(x: Gift): Line[];
}

const man = (x: Gift): boolean => x.w.sex === 'm';
/** Whether somebody of this trade could have made the thing himself. */
const HANDIWORK: Partial<Record<ConceptId, readonly Support[]>> = { smith: ['bronze', 'ring'], potter: ['vessel'], carpenter: ['statue', 'bone'] };
const made = (x: Gift): boolean => HANDIWORK[x.w.trade]?.includes(METAL.has(x.thing) ? 'bronze' : (BODY[x.thing] ?? 'stela')) === true;

/** Why somebody gives a god something. Nearly always it is a bill being paid. */
const REASONS: readonly Reason[] = [
  { say: ({ him, G }) => [was(him, 'sick'), did('look', G, him)] },
  { say: ({ him }) => [did('see', him, not), does('see', him, 'now')] },
  { say: ({ him, G }) => [did('take', thepl('physician'), of('silver', him)), did('take', G, of('fever', him))] },
  { say: ({ him, G, rng }) => [did('lie-down', him, during(some(rng.pick([9, 20, 30, 40]), 'day'))), did('lift', G, him)] },
  { fits: man, say: ({ him, G }) => [did('request', him, a('son'), r(G)), did('give', G, some(3, 'daughter'), r(him)), does('thank', him, G)] },
  { say: ({ him, G }) => [did('request', him, a('son'), r(G)), does('have', him, a('son'))] },
  { say: ({ him, G }) => [did('make', him, a('vow')), but(did('forget', him, it), did('forget', G, it, not))] },
  { fits: (x) => x.thing === 'image', say: ({ him, G }) => [did('request', G, a('ox'), r(him)), is(him, 'poor'), is(this_, a('ox', { of: c('clay') }))] },
  { say: ({ him, G, thing }) => [did('appear', G, r(him), at(a('dream'))), did('request', G, a(thing), r(him))] },
  { say: ({ him, G }) => [did('cut', him, a('branch'), from(of('tree', G))), did('take', G, of('eye', him, { num: 'pl' }), during(some(3, 'month'))), does('write', him, this_)] },
  { say: ({ him, G }) => [did('wash', him, of('foot', him, { num: 'pl' }), at(of('spring', G))), did('to-hurt', they, him, during(some(1, 'year'))), does('wash', him, they, at(c('home')), 'now')] },
  { say: ({ him, G }) => [did('ask', him, c('god', { count: 'other', num: 'pl' })), did('be-silent', they), did('answer', G)] },
  { fits: (x) => x.thing !== 'image' && x.w.sex === 'm' && alive(x.h.wife, x.s.year), say: ({ him, thing }) => [did('say', of('wife', him), that(must(him, 'give', this1(thing))))] },
  { say: ({ him, h, G, s }) => [did('accuse', named(rivalOf(h, s.year)), him), did('hear', G, the('truth'))] },
  { say: ({ him }) => [did('come', the('fire'), to(of('door', him))), did('turn', the('fire'))] },
  { say: ({ him }) => [did('fall', him, from(the('roof'))), did('rise', him), did('laugh', the('street'))] },
  { say: ({ him, G }) => [did('lose', him, a('ring')), did('find', him, it, at(of('belly', a('fish')))), does('know', him, that(did('see', G, it)))] },
  { say: ({ him, G }) => [did('request', him, some('many', 'thing', { num: 'pl' })), did('give', G, some('few', 'thing', { num: 'pl' })), was(they, 'enough')] },
  { say: ({ him, G }) => [did('sleep', him, at(the('temple', { of: G }))), both(did('wake', him), was(him, 'healthy'))] },
  { trades: ['merchant'], say: ({ him }) => [item(c('tenth-part', { def: false, of: of('profit', him) }))] },
  { trades: ['merchant'], say: ({ him }) => [did('take', pl('robber'), thepl('donkey')), did('take', they, him, not)] },
  { trades: ['merchant'], say: ({ him, G }) => [did('promise', him, r(G), that(will('give', him, a('third-part', { of: the('profit') })))), was(the('profit'), 'small')] },
  { trades: ['sailor', 'fisherman', 'merchant'], fits: (x) => x.s.lore.planet.coastal[x.s.lore.cell(x.s.town)] === 1, say: ({ him }) => [but(did('sink', of('ship', him)), did('sink', him, not))] },
  { trades: ['sailor'], say: ({ him, G }) => [was(the('sea'), 'black', during(some(3, 'day'))), did('call', him, some('all', 'god', { num: 'pl' })), did('come', G)] },
  { trades: ['farmer'], say: ({ him }) => [did('request', him, c('rain')), did('stay', c('rain', { def: true }), during(some(9, 'day'))), did('request', him, the('sun'))] },
  { trades: ['farmer', 'brewer', 'baker'], say: ({ him }) => [is(of('storehouse', him), 'full'), does('know', him, asks('who', did('fill', it, it)))] },
  { trades: ['shepherd'], say: ({ him, G }) => [did('lose', him, some(9, 'sheep')), did('find', him, some(10, 'sheep')), does('own', G, the('sheep', { adj: ['last'] }))] },
  { trades: ['shepherd'], say: ({ him, G }) => [did('come', the('wolf'), to(the('fold'))), did('see', it, G)] },
  { trades: ['smith', 'potter', 'carpenter'], fits: made, say: ({ him, G, thing }) => [is(this_, the(thing, { adj: ['first'], rel: did('make', him, gap()) })), is(it, 'crooked'), may('to-love', G, it)] },
  { trades: ['smith', 'potter', 'carpenter'], fits: made, say: ({ him, thing }) => [has('make', him, some(100, thing)), is(this_, the(thing, { rel: does('keep', him, gap()) }))] },
  { trades: ['physician'], say: ({ him }) => [did('heal', him, a('child')), does('know', him, not, asks('why', does('live', { t: 'np', head: { t: 'pro', p: 3, sex: 'm' } })))] },
  { trades: ['midwife'], say: ({ him }) => [did('come', some(100, 'child', { num: 'pl' }), through(of('hand', him, { num: 'pl' })))] },
  { trades: ['scribe'], say: ({ him }) => [did('make', him, a('mistake'), at(a('letter', { of: the('king') }))), did('see', some('no', 'person'), it)] },
  { trades: ['scribe', 'overseer'], say: ({ him, rng }) => [did('to-count', the('king'), of('jar', him, { num: 'pl' })), did('find', him, some(rng.pick([40, 60, 100]), 'jar'))] },
  { trades: ['priest'], say: ({ him, G, rng }) => [has('serve', him, G, during(some(rng.between(12, 34), 'year'))), did('speak', G, r(him), 'once')] },
  { trades: ['soldier'], say: ({ him, G }) => [did('strike', a('arrow'), of('shield', him)), did('hold', G, it)] },
  { trades: ['brewer'], say: ({ him, G }) => [did('drink', G, of('beer', him)), did('come', c('rain')), does('know', him, asks('why', did('come', it)))] },
  { trades: ['weaver'], say: ({ him, G, thing }) => [did('weave', him, a('garment'), for_(G)), does('write', some('no', 'person'), at(c('cloth'))), does('say', this1(thing), it)] },
];

/** Things that history knows about as well: what the town went through in these years, and who came out of it. */
function outcome(x: Gift): { e: HEvent; say: Line[] } | undefined {
  const { him, G, rng } = x;
  const { lore, town, year } = x.s;
  const cell = lore.cell(town);
  for (const e of lore.ch.eventsBetween(year - 1, year)) {
    if (e.year === year && lore.dayOf(e) >= x.s.day) continue;
    if (e.t === 'plague' && e.settlements.includes(town)) return { e, say: [did('come', the('plague'), to(this1('town'))), did('enter', it, of('house', him), not)] };
    if (e.t === 'quake' && e.settlements.includes(town)) return { e, say: [did('shake', the('earth')), but(did('shake', of('house', him)), did('fall', it, not))] };
    if (e.t === 'flood' && e.settlements.includes(town)) return { e, say: [did('come', the('river'), to(of('door', him))), did('turn', it)] };
    if (e.t !== 'famine' || !e.cells.includes(cell)) continue;
    if (e.because === 'locusts') return { e, say: [did('eat', pl('locust'), thepl('field')), but(did('come', they, to(of('field', him))), did('eat', they, it, not))] };
    return { e, say: [was(c('famine'), at(the('land'))), did('to-count', him, of('child', him, { num: 'pl' }), on(some('every', 'evening'))), did('lose', him, some('no', 'child'))] };
  }
  const polity = lore.ch.stateOf(town, year);
  if (polity < 0 || x.w.sex === 'f' || !rng.chance(0.5)) return undefined;
  const e = lore.ch.eventsOfState(polity).find((y): y is Of<'battle'> => y.t === 'battle' && y.year >= year - 1 && y.year <= year && (y.year < year || lore.dayOf(y) < x.s.day));
  if (!e) return undefined;
  const n = rng.between(5, 14);
  return { e, say: [did('go', some(n, 'man', { of: of('street', him) }), to(townName(e.near)), with_(the('army'))), did('return', him, with_(some(rng.between(2, Math.ceil(n / 2)), 'person', { of: they })))] };
}

/** How a gift is worded where these people live. */
function formula(p: Page, s: Scene, W: NP, g: God, id: ConceptId, x: Partial<NP> = {}): void {
  const G = named(g);
  const full = (): NP => named(g, { appos: titles(g, s.rng.fork('titles'), 1) });
  const thing = this1(id, x);
  p.say(
    ...s.f.one<() => Line[]>('dedication', [
      () => [did('give', W, I, r(G))],
      () => [item(undefined, for_(full())), did('give', W, thing)],
      () => [STANDS.has(id) ? did('set-up', W, thing, for_(G)) : did('bring', W, thing, r(G))],
      () => [item(the(id, { ...x, of: G })), did('give', W, it)],
      () => [item(the('vow', { of: W }), to(G))],
      () => [did('give', W, thing, r(full()))],
      () => [does('own', G, I), did('give', W, I)],
    ])(),
  );
  p.true('ownership');
}

/** What is hoped for in return, which is also always the same. */
function hope(p: Page, s: Scene, him: NP, g: God, id: ConceptId): void {
  const G = named(g);
  p.say(
    ...s.f.one<() => Line[]>('dedication-end', [
      () => [may('bless', G, him, since(did('hear', he(g), of('voice', him))))],
      () => [may('bless', G, him)],
      () => [],
      () => [may('take', G, of('eye', c('man', { def: true, rel: does('steal', gap(), this1(id)) }), { num: 'pl' }))],
      () => [line(for_(and(of('life', him), of('life', of('son', him, { num: 'pl' })))))],
      () => [may('hear', G, of('prayer', him))],
      () => [],
    ])(),
  );
}

const titled = (p: Page, s: Scene, w: NP, id: ConceptId, g: God): void => {
  p.title = `${s.call(w)} ${w.num === 'pl' ? 'give' : 'gives'} ${/^[aeiou]/.test(id) ? 'an' : 'a'} ${id.replace(/-/g, ' ')} to ${s.call(named(g))}`;
};

/** A private person pays what he owes a god. */
function gift(p: Page, s: Scene, h: House, w: Small, g: God, thing: ConceptId): void {
  const rng = s.rng.fork('gift');
  titled(p, s, named(w), thing, g);
  formula(p, s, called(w, w.father ? 'father' : 'trade'), g, thing);
  const x: Gift = { s, g, G: named(g), him: he(w), w, h, thing, rng };
  if (!rng.fork('bare').chance(0.12)) {
    const real = outcome(x);
    if (real) p.say(...real.say).true('event', { event: real.e.id, settlement: s.town });
    else {
      const fit = REASONS.filter((y) => !y.fits || y.fits(x));
      const own = fit.filter((y) => y.trades?.includes(w.trade));
      const all = fit.filter((y) => !y.trades);
      p.say(...rng.pick(own.length > 0 && rng.chance(0.45) ? own : all).say(x));
    }
  }
  hope(p, s, x.him, g, thing);
}

/** What a king brings home. One time in three the thing itself says where it stood. */
function booty(p: Page, s: Scene, e: Of<'sack' | 'conquest'>, king: Named, g: God, thing: ConceptId): void {
  const { lore } = s;
  const rng = s.rng.fork('booty');
  const K = s.f.titled((king.ref as { id: number }).id, s.gods, 2);
  const there = townName(e.settlement);
  const theirs = lore.patron(e.settlement);
  titled(p, s, named(king), thing, g);
  const facts = { event: e.id, settlement: e.settlement };
  if (e.t === 'sack' && rng.fork('speaks').chance(0.4)) {
    p.say(did('stand', I, at(the('temple', { of: named(theirs) })), at(there)));
    p.say(did('carry', K, I, from(there), to(this1('town')))).true('event', facts);
    if (theirs.deity.id === g.deity.id) p.say(did('come', named(g), with_(I)));
    else p.say(does('own', named(g), I, 'now'));
    if (rng.chance(0.5)) p.say(did('ask', some('no', 'person'), I));
    return;
  }
  formula(p, s, K, g, thing, s.eco.known('gold', s.year) && BODY[thing] === 'vessel' ? { of: c('gold') } : {});
  p.say(line(from(the('booty', { of: there })))).true('event', facts);
  hope(p, s, he(king), g, thing);
}

/** Gifts for somebody else's life: a servant's for the king, or that of a whole trade for its own. */
function forLife(p: Page, s: Scene, w: Small, king: NP, g: God, thing: ConceptId): void {
  titled(p, s, named(w), thing, g);
  p.line(undefined, for_(of('life', king))).true('reign');
  formula(p, s, called(w, 'trade'), g, thing);
}

const GUILDS: readonly ConceptId[] = ['smith', 'potter', 'weaver', 'baker', 'brewer', 'carpenter', 'shepherd', 'fisherman', 'sailor', 'builder', 'singer', 'scribe', 'guard', 'midwife'];

function guild(p: Page, s: Scene, trade: ConceptId, g: God, thing: ConceptId): void {
  const W = thepl(trade, { of: townName(s.town) });
  titled(p, s, W, thing, g);
  formula(p, s, W, g, thing);
  const G = named(g);
  const xs: Line[][] = [
    [line(for_(of('life', of('child', they, { num: 'pl' }))))],
    [did('give', they, c('fourth-part', { of: of('wage', they), def: false }), during(some(1, 'year')))],
    [may('see', G, of('hand', they, { num: 'pl' }))],
    [did('to-quarrel', they, during(some(9, 'month'))), did('choose', they, this1(thing))],
    [did('lose', they, of('house', they)), did('build', they, it, 'again')],
    [did('drink', they, 'together', during(some(3, 'day')))],
    [may('give', G, c('work'), r(they)), may('give', G, a('fever'), r(thepl(trade, { of: c('town', { count: 'other', num: 'pl' }) })))],
    [does('stand', they, 'daily', before(G)), does('to-work', they, 'also')],
  ];
  p.say(...s.rng.fork('guild').pick(xs));
}

/** Traders abroad thank two gods, because one never knows whose road it is. */
function host(p: Page, s: Scene, home: SettlementId, thing: ConceptId): void {
  const here = s.lore.patron(s.town);
  const there = s.lore.patron(home);
  const W = thepl('merchant', { of: townName(home) });
  titled(p, s, W, thing, here);
  const same = here.deity.id === there.deity.id;
  formula(p, s, { ...W, rel: does('dwell', gap(), at(townName(s.town))) }, here, thing);
  const xs: Line[][] = [
    same ? [did('come', named(here), with_(they)), did('find', they, he(here), 'already', 'here')] : [did('give', they, a(thing), r(named(there)), 'also')],
    [may('keep', named(here), the('road', { adj: ['long'] }))],
    [did('buy', they, it, price(s.eco.pay(s.rng.fork('price').range(8, 40), s.year)))],
    [is(it, for_(of('life', they)))],
  ];
  p.say(...s.rng.fork('host').pick(xs));
}

// -- Who gives --------------------------------------------------------------------------------------------------------

export function gifts(d: Desk): void {
  const { lore } = d;
  const { ch } = lore;
  const { town } = d;
  const add = (n: Omit<Note, 'genre' | 'place'>): void => d.add({ genre: 'dedication', place: 'temple', ...n });
  const day = (rng: Rng): number => rng.int(lore.yearDays);

  for (const h of d.folk.houses(town)) {
    const rng = d.rng('gift', h.key);
    for (let k = 0, n = Math.min(3, rng.fork('n').poisson(0.03 + 0.2 * h.wealth + 0.16 * h.head.tone.pious)); k < n; k++) {
      const r_ = rng.fork(k);
      const year = r_.between(h.from, h.to);
      const w = r_.pickWeighted([h.head, h.wife, h.mother, h.father, h.brother, h.sister, h.sons[0]!, ...h.daughters.slice(0, 1)].filter((x) => alive(x, year, 15)), (x) => (x === h.head ? 4 : x === h.wife ? 1.6 : 0.6));
      if (!w) continue;
      // One goes to the god who is good for such things, or to the one the family has always gone to.
      const gods = [h.god, lore.patron(town), ...lore.gods(h.comm, year)];
      const g = r_.fork('god').chance(0.5) ? h.god : (gods.find((x) => x.domain === (w.sex === 'f' ? 'love' : w.trade === 'sailor' ? 'sea' : w.trade === 'smith' ? 'craft' : 'healing')) ?? lore.patron(town));
      const { thing, support } = present({ lore, comm: w.comm, year }, g, r_.fork('thing'));
      add({ key: `${h.key}/v${k}`, year, day: day(r_.fork('day')), voice: w, to: g, comm: w.comm, support, scribe: d.hand(w, year), write: (p, s) => gift(p, s, h, w, g, thing) });
    }
  }

  // Merchants of another town, in their own language and in that of the priests who take the gift.
  for (const q of ch.town(town).quarters) {
    const rng = d.rng('host', q.from, q.home);
    for (let year = q.from + rng.between(4, 30), k = 0; year < q.to; year += rng.between(40, 130), k++) {
      const { thing, support } = present({ lore, comm: q.comm, year }, lore.patron(town), rng.fork('thing', k));
      const people = ch.peopleOf(town, year);
      add({ key: `host${q.from}.${q.home}.${k}`, year, day: day(rng.fork('day', k)), to: lore.patron(town), comm: q.comm, support, ...(people !== q.comm ? { also: [{ comm: people }] } : {}), write: (p, s) => host(p, s, q.home, thing) });
    }
  }

  for (const span of d.spans) {
    for (let block = Math.floor(span.from / 50); block * 50 < span.to; block++) {
      const rng = d.rng('temple', block);
      const pop = ch.populationOf(town, block * 50 + 25);
      // Trades that are organised at all are organised in large towns.
      if (rng.fork('guild').chance(Math.min(0.5, pop / 14000))) {
        const year = block * 50 + rng.fork('gy').int(50);
        const trade = rng.fork('trade').pick(GUILDS.filter((t) => (t !== 'sailor' || lore.planet.coastal[lore.cell(town)] === 1) && (t !== 'smith' || lore.knows(ch.peopleOf(town, year), 'copper', year))));
        const gods = lore.gods(ch.peopleOf(town, year), year);
        const g = rng.fork('god').chance(0.5) ? lore.patron(town) : (gods[rng.fork('which').int(Math.min(4, gods.length))] ?? lore.patron(town));
        const { thing, support } = present({ lore, comm: ch.peopleOf(town, year), year }, g, rng.fork('thing'));
        if (year >= span.from && year < span.to) add({ key: `guild${block}`, year, day: day(rng.fork('gd')), to: g, support, write: (p, s) => guild(p, s, trade, g, thing) });
      }
      for (let k = 0; k < 2; k++) {
        const r_ = rng.fork('life', k);
        const year = block * 50 + r_.int(50);
        if (!r_.chance(0.35) || year < span.from || year >= span.to || !d.isSeat(year)) continue;
        const king = lore.ruler(ch.stateOf(town, year), year);
        if (!king) continue;
        const g = lore.patron(town);
        const office = r_.fork('office').pick<ConceptId>(['scribe', 'overseer', 'physician', 'commander', 'priest', 'singer', 'guard']);
        const comm = d.chancery(year);
        const w = d.folk.officer(`${town}/palace`, office, town, year);
        const { thing, support } = present({ lore, comm, year }, g, r_.fork('thing'));
        add({ key: `life${block}.${k}`, year, day: day(r_.fork('day')), voice: w, to: g, support, write: (p, s) => forLife(p, s, w, named(king), g, thing) });
      }
    }
  }

  // What the king brought home from other people's temples.
  for (const polity of new Set(ch.town(town).rule.map((x) => x.polity).filter((x) => x >= 0))) {
    for (const x of ch.eventsOfState(polity)) {
      if ((x.t !== 'sack' && x.t !== 'conquest') || x.by !== polity || x.settlement === town || ch.capitalOf(polity, x.year) !== town) continue;
      // Where a town was stormed and taken, one thing is given for both.
      if (x.t === 'conquest' && ch.eventsOfTown(x.settlement).some((y) => y.t === 'sack' && y.year === x.year)) continue;
      const king = lore.ruler(polity, x.year);
      const rng = d.rng('booty', x.id);
      if (!king || !rng.chance(0.3 + 0.5 * lore.h.persons[(king.ref as { id: number }).id]!.traits.pious)) continue;
      const comm = d.chancery(x.year);
      const g = (rng.fork('god').chance(0.4) ? lore.gods(comm, x.year).find((y) => y.domain === 'war') : undefined) ?? lore.patron(town);
      const { thing, support } = present({ lore, comm, year: x.year }, g, rng.fork('thing'));
      add({ key: `booty${x.id}`, year: x.year, day: Math.min(lore.yearDays - 1, lore.dayOf(x) + 12), voice: king, to: g, support, events: [x.id], care: 0.85, write: (p, s) => booty(p, s, x, king, g, thing) });
    }
  }
}
