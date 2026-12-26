/**
 * Accounts of palaces, temples and gates: what came in, what went out, who got bread and what is still there. They were
 * kept for a few years in one room by the same three or four men, and that is how they are found: so rooms are planned
 * first, and then what was written in them.
 */
import type { Rng } from '../kernel/index.ts';
import type { EventId, Good, HEvent, SettlementId, Tech } from '../history/types.ts';
import type { Desk, Place, Scene, Times } from './desk.ts';
import { round } from './economy.ts';
import { called, reach, type Small } from './folk.ts';
import { giftOf, victimFor } from './gods.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import type { Genre, Support } from './types.ts';
import type { Clause, ConceptId, NP, Oblique, Sex, Utterance } from './say.ts';
import {
  a, about, against, along, and, as, asks, at, both, by, c, can, did, does, doing, dont, during, for_, from, gap, got, has, he, is, it, item, line, may, more, named, nm, not, of, on, over, pl, r,
  s, since, some, someone, that, the, their, thepl, they, this1, this_, to, under, was, we, when, who, why, will, with_,
} from './say.ts';
import { dark, giftSize, men, stateName, townName, work } from './tidings.ts';

interface Room {
  key: string;
  place: Place;
  from: number;
  to: number;
  /** The fire that ended it. */
  end?: EventId;
}

/** Everybody a room of accounts has to do with. */
interface Staff {
  room: Room;
  overseer: Small;
  clerk: Small;
  men: Small[];
  women: Small[];
}

interface Job extends Staff {
  p: Page;
  s: Scene;
  t: Times;
  rng: Rng;
  thing: ConceptId;
  /** What occasioned the document. */
  e?: HEvent;
  /** The clerks have only just begun to write: numbers, things and names, and hardly a verb. */
  early: boolean;
}

interface Pick {
  thing?: ConceptId;
  e?: HEvent | undefined;
  support?: Support;
}

interface Kind {
  genre: Genre;
  at: Place[];
  /** How often, given the times. */
  w(t: Times, d: Desk, year: number): number;
  pick?(t: Times, d: Desk, year: number, rng: Rng): Pick;
  write(j: Job): void;
  /** Needs sentences, so it is not for the first clerks. */
  wordy?: true;
}

// -- Pieces -----------------------------------------------------------------------------------------------------------

/** The line with the sum. One in forty is out by one, as in every office. */
export function tally(p: Page, s: Scene, np: (n: number) => NP, n: number): void {
  const rng = s.rng.fork('slip', p.length);
  const slip = n > 5 && rng.chance(1 / 40);
  p.sum(np(slip ? n + (rng.chance(0.5) ? 1 : -1) : n));
  if (slip) p.claim('quantity', 'false', `The entries add up to ${s.call(np(n))}. The scribe miscounted.`);
}

/** An entry: "12 sheep from Karu". The first clerks do without the little word between. */
function entry(j: Job, np: NP, who: NP, role: (x: NP) => Oblique): void {
  if (j.early) j.p.line({ ...np, appos: [who] });
  else j.p.line(np, role(who));
}

/** Who took it or gave it out, and when. */
function signed(j: Job, how: 'in' | 'out'): void {
  const { p, s } = j;
  if (j.early) {
    p.line(called(j.overseer));
    return;
  }
  const x = named(j.overseer, { appos: [c('overseer')] });
  const seal: Utterance = item(c('seal', { of: x }));
  const forms: (() => Clause | Utterance)[] =
    how === 'in'
      ? [() => did('receive', x, they), () => got('receive', they, by(x)), () => got('bring', they, to(of('storehouse', x))), () => seal]
      : [() => did('give', x, they), () => line(from(of('hand', x))), () => got('give', they, by(x)), () => seal];
  p.say(s.f.one(`signed-${how}`, forms)());
  s.f.dated(p, s.year, s.day, s.town);
}

const crowd = (j: Job, n: number, sex: Sex = 'm'): Small[] => j.rng.sample(sex === 'm' ? j.men : j.women, n);
const add = (xs: readonly number[]): number => xs.reduce((x, y) => x + y, 0);
/** Parts of a heap: plausible, and nobody has shared it out by formula. */
const shares = (j: Job, n: number, typical: number): number[] => Array.from({ length: n }, () => round(typical * j.rng.range(0.4, 1.7), j.rng, j.s.eco.base));
const cap = (x: string): string => x[0]!.toUpperCase() + x.slice(1);
const knows = (d: Desk, year: number, tech: Tech): boolean => d.lore.knows(d.lore.ch.peopleOf(d.town, year), tech, year);
const grown = (w: Small): NP => called(w, w.father ? 'father' : 'trade');

/** Why a town that owes its tax has not sent it: what really happened there this year or the last. */
function excuse(s: Scene, t: SettlementId): { why: Clause; e: HEvent } | undefined {
  const { ch } = s.lore;
  for (const e of ch.eventsOfTown(t)) {
    if (e.year < s.year - 1 || e.year > s.year) continue;
    if (e.t === 'plague') return { why: did('come', c('plague'), to(townName(t))), e };
    if (e.t === 'raid') return { why: did('take', nm({ t: 'people', id: e.by }), of('sheep', they, { num: 'pl' })), e };
    if (e.t === 'flood') return { why: did('take', the('river'), of('field', they, { num: 'pl' })), e };
    if (e.t === 'siege' || e.t === 'sack') return { why: did('burn-down', the('enemy'), of('storehouse', they, { num: 'pl' })), e };
    if (e.t === 'quake') return { why: did('fall', of('house', they, { num: 'pl' })), e };
    if (e.t === 'rebellion') return { why: has('to-rebel', they), e };
  }
  const cell = s.lore.cell(t);
  for (const e of ch.eventsBetween(s.year - 1, s.year))
    if (e.t === 'famine' && e.cells.includes(cell))
      return { why: e.because === 'locusts' ? did('eat', pl('locust'), the('harvest')) : e.because === 'flood' ? did('take', the('water'), the('harvest')) : did('fall', some('no', 'rain')), e };
  return undefined;
}

/** Why somebody had to pay. All of it is in the registers of some town or other. */
const OFFENCES: ((w: Small, other: Small) => Clause)[] = [
  (w) => did('strike', he(w), a('guard')),
  (w) => did('sleep', he(w), at(the('gate'))),
  (w) => did('sell', he(w), c('beer', { adj: ['bad'] })),
  (w) => did('bite', of('dog', he(w)), the('priest')),
  (w) => did('eat', of('donkey', he(w)), thepl('offering')),
  (w) => did('sing', he(w), on(the('night'))),
  (w, o) => did('pour', he(w), c('water', { adj: ['dirty'] }), over(named(o))),
  (w) => did('weigh', he(w), with_(a('weight', { adj: ['false'] }))),
  (w) => did('build', he(w), of('wall', he(w)), at(the('road'))),
  (w) => did('laugh', he(w), at(the('temple'))),
  (w) => did('bury', he(w), of('dog', he(w)), at(the('gate'))),
  (w, o) => did('move', he(w), the('boundary-stone', { of: named(o) })),
  (w, o) => did('call', he(w), named(o), as(a('thief'))),
  (w) => did('buy', he(w), c('grain', { adj: ['wet'] })),
];

/** Why somebody did not come to work. */
const ABSENT: ((w: Small, other: Small) => Clause)[] = [
  (w) => is(he(w), 'sick'),
  (w) => doing('brew', he(w), c('beer')),
  (w) => did('bite', a('scorpion'), he(w)),
  (w) => doing('bury', he(w), of('mother', he(w))),
  (w) => doing('build', he(w), of('house', he(w))),
  (w) => did('to-quarrel', he(w), along(of('wife', he(w)))),
  (w, o) => did('drink', he(w), along(named(o))),
  (w) => does('to-hurt', of('eye', he(w), { num: 'pl' }), he(w)),
  (w) => did('see', he(w), a('dream', { adj: ['bad'] })),
  (w) => has('flee', he(w)),
  (w, o) => doing('marry', of('daughter', he(w)), named(o)),
  (w) => doing('seek', he(w), of('donkey', he(w))),
];

/** What palaces and temples own, and of what it is made. */
const TREASURES: [ConceptId, ConceptId[]][] = [
  ['bowl', ['silver', 'gold', 'bronze']], ['cup', ['silver', 'gold', 'glass']], ['jug', ['silver', 'copper']], ['cauldron', ['bronze', 'copper']], ['lamp', ['bronze', 'silver']], ['mirror', ['bronze', 'copper']], ['necklace', ['gold', 'carnelian', 'lapis']], ['bracelet', ['gold', 'silver']],
  ['seat', ['ivory', 'cedar']], ['bed', ['ivory', 'cedar']], ['table', ['cedar', 'bronze']], ['box', ['cedar', 'ivory']], ['harp', ['cedar', 'silver']], ['comb', ['ivory', 'bone']], ['trumpet', ['silver', 'copper']], ['knife', ['bronze', 'iron']], ['image', ['cedar', 'gold']],
];
const ARMS: ConceptId[] = ['spear', 'shield', 'bow', 'helmet', 'sword', 'sling', 'armour', 'standard'];

const one = (x: NP): NP => ({ ...x, count: 1 });
/** The other towns of the same lord. */
const others = (d: { lore: Lore; town: SettlementId }, year: number): SettlementId[] => {
  const p = d.lore.ch.stateOf(d.town, year);
  return p < 0 ? [] : d.lore.ch.townsOf(p, year).filter((t) => t !== d.town);
};
const heading = (j: Job, np: NP, ...obl: Oblique[]): void => {
  if (!j.early) j.p.line(np, ...obl);
};
const storehouse = (j: Job): NP => the('storehouse', j.room.place === 'temple' ? { of: named(j.s.gods[0]!) } : {});

// -- What is written ---------------------------------------------------------------------------------------------------

const RECEIPTS: Kind[] = [
  // Beasts brought in.
  {
    genre: 'receipt', at: ['palace', 'temple'], w: () => 3,
    pick: (_t, d, year, rng) => ({ thing: rng.pick(d.eco.beasts(year)) }),
    write: (j) => {
      const { p, s, thing, rng } = j;
      const givers = crowd(j, rng.between(2, 6));
      const ns = shares(j, givers.length, thing === 'sheep' || thing === 'goat' ? 9 : 3);
      p.title = `Receipt for ${s.call(some(add(ns), thing))}`;
      if (rng.chance(0.5)) heading(j, pl(thing), for_(j.room.place === 'temple' ? named(s.gods[0]!) : the('palace')));
      givers.forEach((w, k) => entry(j, some(ns[k]!, thing), called(w, k === 0 && !j.early ? 'father' : 'bare'), from));
      if (givers.length > 1) tally(p, s, (n) => some(n, thing), add(ns));
      if (!j.early && rng.chance(0.2)) p.say(is(one(they), rng.pick(['lame', 'blind', 'sick'])));
      signed(j, 'in');
    },
  },
  // Metal for the smiths.
  {
    genre: 'receipt', at: ['palace', 'temple', 'workshop'], w: (t, d, y) => (knows(d, y, 'copper') ? (t.wars.length > 0 ? 4 : 1.4) : 0),
    pick: (_t, d, year, rng) => ({ thing: rng.pick(['iron', 'bronze', 'copper'].filter((x) => d.eco.known(x, year)).slice(0, 2)) }),
    write: (j) => {
      const { p, s, thing, rng, t } = j;
      const made = t.wars.length > 0 ? rng.pick(['spear', 'arrow', 'sword']) : rng.pick(['sickle', 'axe', 'nail', 'door', 'plough', 'cauldron']);
      const smiths = crowd(j, rng.between(2, 4));
      const ns = shares(j, smiths.length, 14);
      p.title = `${cap(thing)} given out to smiths`;
      heading(j, c(thing), to(thepl('smith')), for_(pl(made)));
      smiths.forEach((w, k) => entry(j, s.eco.amount(thing, ns[k]!), named(w), to));
      tally(p, s, (n) => s.eco.amount(thing, n), add(ns));
      if (!j.early && rng.chance(0.4)) p.line(c('remainder', { appos: [s.eco.amount(thing, rng.between(2, 30))] }));
      signed(j, 'out');
    },
  },
  // Grain from the fields of the palace or the god.
  {
    genre: 'receipt', at: ['palace', 'temple'], w: () => 3, pick: (_t, d) => ({ thing: d.eco.staple }),
    write: (j) => {
      const { p, s, thing, rng, t } = j;
      const farmers = crowd(j, rng.between(3, 7));
      const bad = t.famine;
      const ns = shares(j, farmers.length, 240 * (1 - 0.7 * bad)).map((n, k) => (rng.fork('none', k).chance(bad * 0.5 + 0.04) ? 0 : n));
      const all = add(ns);
      p.title = all === 0 ? 'A harvest that did not come in' : `Grain from ${farmers.length} farmers`;
      heading(j, the('harvest', { of: this1('year') }));
      let excused = false;
      farmers.forEach((w, k) => {
        if (ns[k]! > 0) entry(j, s.eco.amount(thing, ns[k]!), named(w), from);
        else if (j.early) p.line(named(w));
        else {
          p.say(did('bring', named(w), some('no', thing)));
          if (!excused) p.say(does('say', he(w), that(bad > 0.2 ? did('wither', the('field')) : rng.fork('x', k).pick([did('eat', pl('mouse'), it), did('take', the('wind'), it), has('pay', he(w), 'already')]))));
          excused = true;
        }
      });
      if (all > 0) tally(p, s, (n) => s.eco.amount(thing, n), all);
      signed(j, 'in');
    },
  },
  // What the towns of the land owe the king.
  {
    genre: 'receipt', at: ['palace'], w: (_t, d, y) => (d.isSeat(y) && others(d, y).length > 0 ? 2.4 : 0),
    wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const towns = rng.sample(others(s, s.year), 6);
      const thing = rng.fork('good').pick([s.eco.staple, s.eco.staple, 'wool', 'oil', 'sheep']);
      const typical = thing === 'sheep' ? 90 : thing === 'oil' ? 40 : thing === 'wool' ? 120 : 1200;
      p.title = `Tax of ${towns.length === 1 ? 'one town' : `${towns.length} towns`}`;
      p.line(the('tax', { of: pl('town', { def: true }) }), on(s.f.yearNP(s.year) ?? this1('year')));
      let all = 0;
      for (const t of towns) {
        const why = excuse(s, t);
        const n = why && rng.fork('late', t).chance(0.75) ? 0 : round(typical * rng.fork('n', t).range(0.4, 1.6), rng, s.eco.base);
        all += n;
        if (n > 0) p.line(s.eco.amount(thing, n), from(townName(t)));
        else {
          p.say(did('send', townName(t), some('no', thing)), why!.why);
          p.true('event', { event: why!.e.id, settlement: t }, s.tell(why!.e));
        }
      }
      if (all > 0) tally(p, s, (n) => s.eco.amount(thing, n), all);
      signed(j, 'in');
    },
  },
  // Provisions for people on the king's business.
  {
    genre: 'receipt', at: ['palace', 'gate'], w: (_t, d, y) => (d.lore.ch.stateOf(d.town, y) >= 0 ? 2 : 0), wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const { ch } = s.lore;
      const places = [...new Set([...ch.partnersOf(s.town, s.year), ...others(s, s.year)])];
      const states = ch.neighboursOf(s.polity, s.year).filter((x) => s.lore.ruler(x, s.year));
      p.title = 'Provisions for messengers';
      p.line(c('provisions'), for_(pl('messenger')));
      const drink = s.eco.drink(s.year);
      crowd(j, rng.between(2, 5)).forEach((w, k) => {
        const what = and(s.eco.amount('bread', rng.between(1, 4) * 2), s.eco.amount(drink, rng.between(1, 3)));
        const lord = k > 0 && states.length > 0 && rng.chance(0.5) ? rng.pick(states) : undefined;
        if (lord !== undefined) p.line(what, for_(of('messenger', the('king', { of: stateName(lord) }))));
        else p.line(what, for_(named(w)));
        const where = places.length > 0 ? rng.pick(places) : undefined;
        if (where !== undefined && lord === undefined && rng.chance(0.7)) p.say(rng.chance(0.6) ? does('go', he(w), to(townName(where))) : has('return', he(w), from(townName(where))));
        else if (lord !== undefined && rng.chance(0.5)) p.say(rng.pick([does('carry', he({ sex: 'm' }), a('letter')), does('wait', he({ sex: 'm' }), of('word', the('king'))), does('say', he({ sex: 'm' }), not, asks('what', does('want', he({ sex: 'm' }))))]));
      });
      signed(j, 'out');
    },
  },
  // The table of the gods.
  {
    genre: 'receipt', at: ['temple'], w: (t) => 4 + (t.signs.length > 0 ? 5 : 0),
    pick: (t, _d, _y, rng) => ({ e: t.signs.length > 0 && rng.chance(0.6) ? t.signs[0] : undefined }),
    write: (j) => {
      const { p, s, rng, e } = j;
      const gods = [s.gods[0]!, ...rng.sample(s.gods.slice(1), rng.between(1, 3))];
      const drink = s.eco.drink(s.year);
      p.title = e ? 'Offerings after a sign in the sky' : `Offerings for ${s.call(named(gods[0]!))}`;
      heading(j, pl('offering'), on(s.f.dayNP(s.year, s.day)));
      let sheep = 0;
      gods.forEach((g, k) => {
        const beast = victimFor(g);
        const n = k === 0 ? rng.between(2, 7) : rng.between(1, 3);
        if (beast === 'sheep') sheep += n;
        const more = k === 0 ? [s.eco.amount('bread', rng.between(3, 9) * 10), s.eco.amount(drink, rng.between(2, 8))] : rng.chance(0.4) ? [s.eco.amount(rng.pick(['oil', 'honey', 'flour']), rng.between(1, 4))] : [];
        entry(j, and(some(n, beast), ...more), named(g), for_);
      });
      if (!j.early && rng.chance(0.5)) p.line(rng.pick([c('head', { of: the('ox') }), s.eco.amount(drink, 1), c('hide', { num: 'pl', def: true })]), for_(rng.pick([thepl('singer'), the('guard', { of: the('door') }), the('overseer')])));
      if (sheep > 3) tally(p, s, (n) => some(n, 'sheep'), sheep);
      if (e && (e.t === 'eclipse' || e.t === 'comet' || e.t === 'newstar')) {
        p.say(did('give', the('king'), they, since(e.t === 'eclipse' ? dark(e.kind, e.magnitude) : did('appear', e.t === 'comet' ? a('comet') : a('star', { adj: ['new'] }), at(the('sky'))))));
        p.true('event', { event: e.id }, s.tell(e));
      }
      signed(j, 'out');
    },
  },
  // The shepherd gives account.
  {
    genre: 'receipt', at: ['palace', 'temple'], w: () => 2.2, wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const w = rng.pick(j.men);
      const ns = [rng.between(20, 80), rng.between(4, 14), rng.between(8, 40)] as const;
      const all = add(ns);
      p.title = `The flock of ${s.call(named(w))}`;
      p.line(the('herd', { of: called(w, 'trade', { appos: [c('shepherd')] }) }));
      p.line(some(ns[0], 'ewe')).line(some(ns[1], 'ram')).line(some(ns[2], 'lamb'));
      tally(p, s, (n) => some(n, 'sheep'), all);
      let left = all;
      const dead = rng.between(0, 6);
      if (dead > 0) {
        left -= dead;
        p.say(did('die', some(dead, 'sheep')), did('bring', he(w), of('hide', dead === 1 ? it : they, dead === 1 ? {} : { num: 'pl' })));
      }
      if (rng.chance(0.5)) {
        const n = rng.between(1, 4);
        left -= n;
        p.say(did('eat', a(rng.pick(['wolf', 'lion', 'bear'])), some(n, 'sheep'), { evid: 'heard' }));
      }
      if (rng.chance(0.45)) {
        const n = rng.between(1, 3);
        left -= n;
        p.say(does('be-silent', he(w), about(some(n, 'sheep'))));
      }
      p.line(c('remainder', { appos: [some(left, 'sheep')] }));
      signed(j, 'in');
    },
  },
  // Wool out to the weavers, cloth in.
  {
    genre: 'receipt', at: ['palace', 'temple', 'workshop'], w: () => 2,
    write: (j) => {
      const { p, s, rng } = j;
      const women = crowd(j, rng.between(3, 7), 'f');
      const each = rng.pick([4, 5, 6, 8]);
      const back = rng.chance(0.4) && !j.early;
      const ns = women.map((_, k) => (back ? rng.fork('n', k).between(1, 4) : each));
      const thing = back ? 'cloth' : 'wool';
      p.title = back ? 'Cloth from the weavers' : 'Wool for the weavers';
      heading(j, c(thing), back ? from(thepl('weaver')) : to(thepl('weaver')));
      women.forEach((w, k) => {
        entry(j, s.eco.amount(thing, ns[k]!), named(w), back ? from : to);
        if (!j.early && rng.fork('note', k).chance(0.16)) p.say(rng.fork('what', k).pick(back ? [is(it, 'bad'), is(it, 'dirty'), is(it, 'beautiful')] : [is(he(w), 'sick'), has('give-birth', he(w), a('daughter')), did('weep', he(w))]));
      });
      tally(p, s, (n) => s.eco.amount(thing, n), add(ns));
      signed(j, back ? 'in' : 'out');
    },
  },
  // Who had to pay, and for what.
  {
    genre: 'receipt', at: ['gate', 'palace'], w: () => 1.5, wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const ws = crowd(j, rng.between(2, 5) * 2);
      const why = rng.sample(OFFENCES, ws.length / 2);
      p.title = 'Fines';
      p.line(thepl('fine', { of: the('gate') }));
      let all = 0;
      why.forEach((f, k) => {
        const n = rng.fork('fine', k).between(1, 6);
        all += n;
        p.say(did('pay', named(ws[k]!), s.eco.pay(n, s.year), since(f(ws[k]!, ws[ws.length - 1 - k]!))));
      });
      if (s.eco.money(s.year) === 'silver') tally(p, s, (n) => s.eco.amount('silver', n), all);
      signed(j, 'in');
    },
  },
  // Toll.
  {
    genre: 'receipt', at: ['gate', 'market', 'palace'], w: (_t, d, y) => Math.min(3, d.lore.ch.routesOf(d.town, y).length), wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const routes = s.lore.ch.routesOf(s.town, s.year);
      const ship = s.lore.planet.coastal[s.lore.cell(s.town)] === 1;
      p.title = ship ? 'Toll of the harbour' : 'Toll of the gate';
      p.line(the('tax', { of: the(ship ? 'harbour' : 'gate') }));
      const men_ = crowd(j, rng.between(2, 4));
      men_.forEach((w, k) => {
        const route = rng.fork('route', k).pick(routes);
        const other = route.a === s.town ? route.b : route.a;
        const goods = route.goods.filter((g) => (g.toward === 'a' ? route.a : route.b) === s.town);
        const good = goods.length > 0 ? rng.fork('good', k).pick(goods).good : 'wool';
        const n = rng.fork('lot', k).between(2, 9) * (s.eco.unit(good) === undefined && good !== 'pot' ? 2 : 10);
        p.line(s.eco.amount(good, n), from(named(w, { appos: [c('merchant', { of: townName(other) })] })));
        p.line(c('tax', { appos: [s.eco.amount(good, Math.max(1, Math.round(n / 10)))] }));
        if (rng.fork('note', k).chance(0.25)) p.say(rng.fork('what', k).pick([did('say', he(w), that(has('pay', he(w), 'already'))), did('to-hide', he(w), s.eco.amount(good, 2), under(c('straw'))), did('weep', he(w))]));
      });
      signed(j, 'in');
    },
  },
  // Building works.
  {
    genre: 'receipt', at: ['palace', 'temple'], w: (t) => (t.buildings.length > 0 ? 7 : 0),
    pick: (t, _d, _y, rng) => ({ e: rng.pick(t.buildings) }),
    write: (j) => {
      const { p, s, rng } = j;
      const e = j.e as Extract<HEvent, { t: 'building' }>;
      const w = s.lore.ch.town(s.town).works.find((x) => x.id === e.work);
      const what = work(s.lore, e.what, w?.deity, townName(s.town));
      const brick = s.lore.knows(s.lore.ch.peopleOf(s.town, s.year), 'brick', s.year);
      const thing = brick ? 'brick' : 'stone';
      p.title = `${brick ? 'Bricks' : 'Stones'} for ${s.call(what)}`;
      heading(j, pl(thing), for_(what));
      p.true('event', { event: e.id }, s.tell(e));
      const gangs = crowd(j, rng.between(2, 5));
      const ns = shares(j, gangs.length, brick ? 2400 : 60);
      gangs.forEach((x, k) => entry(j, some(ns[k]!, thing), called(x), from));
      tally(p, s, (n) => some(n, thing), add(ns));
      if (!j.early) p.line(and(some(rng.between(3, 16), 'beam'), s.eco.amount('reed', rng.between(20, 90)), s.eco.amount('bitumen', rng.between(2, 12))));
      if (!j.early && rng.chance(0.4)) p.say(rng.pick([did('break', some(rng.between(20, 200), 'brick')), did('fall', some(1, 'man'), from(the('wall'))), got('steal', some(2, 'beam'))]));
      signed(j, 'in');
    },
  },
  // Off to war.
  {
    genre: 'receipt', at: ['palace', 'gate', 'workshop'], w: (t) => (t.wars.length > 0 ? 5 : 0), wordy: true,
    pick: (t, _d, _y, rng) => ({ e: rng.pick(t.wars) }),
    write: (j) => {
      const { p, s, rng } = j;
      const e = j.e as Extract<HEvent, { t: 'war' }>;
      const foe = e.attacker === s.polity ? e.defender : e.attacker;
      const n = rng.between(2, 12) * 20;
      p.title = `Provisions for the war against ${s.call(stateName(foe))}`;
      p.line(c('provisions'), for_(some(n, 'soldier', { rel: does('march', gap(), against(stateName(foe))) })));
      p.true('event', { event: e.id, polity: foe }, s.tell(e));
      p.line(s.eco.amount('bread', n * 2)).line(s.eco.amount('oil', Math.round(n / 10))).line(c('sandal', { count: n, unit: 'pair' }));
      if (rng.chance(0.6)) p.line(some(rng.between(4, 20), s.eco.carrier(s.year)), along(some(rng.between(2, 6), 'man')));
      if (rng.chance(0.5)) p.line(some(1, 'physician')).line(some(1, 'priest', { adj: ['old'] }));
      signed(j, 'out');
    },
  },
  // Tribute, counted by the one who has to store it.
  {
    genre: 'receipt', at: ['palace'], w: (t) => (t.tributes.length > 0 ? 12 : 0),
    pick: (t, _d, _y, rng) => ({ e: rng.pick(t.tributes) }),
    write: (j) => {
      const { p, s, rng } = j;
      const e = j.e as Extract<HEvent, { t: 'tribute' }>;
      p.title = `Tribute of ${s.call(stateName(e.from))}`;
      p.line(the('tribute', { of: stateName(e.from) }));
      p.true('event', { event: e.id, polity: e.from }, s.tell(e));
      for (const g of e.goods) p.line(giftSize(g.good, g.amount));
      if (!j.early && rng.chance(0.6)) {
        const g = rng.pick(e.goods);
        p.say(rng.pick([did('to-count', named(j.clerk), it, during(some(rng.between(2, 5), 'day'))), is(c(g.good, { count: 'half', def: true }), 'bad'), does('say', of('messenger', they), that(is(this_, c('thing', { count: 'every' }))))]));
      }
      signed(j, 'in');
    },
  },
  // Seed lent to farmers.
  {
    genre: 'receipt', at: ['temple', 'palace'], w: () => 1.6, wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const ws = crowd(j, rng.between(3, 6));
      const thing = s.eco.staple;
      const ns = shares(j, ws.length, 80);
      p.title = 'Seed lent to farmers';
      p.line(c('grain'), for_(thepl('field')));
      ws.forEach((w, k) => p.line(s.eco.amount(thing, ns[k]!), to(named(w))));
      tally(p, s, (n) => s.eco.amount(thing, n), add(ns));
      p.say(will('give-back', they, it, on(the('harvest')), along(s.f.one('seed-interest', [a('third-part'), c('interest'), a('fourth-part')]))));
      signed(j, 'out');
    },
  },
  // Tools that came back.
  {
    genre: 'receipt', at: ['palace', 'workshop', 'temple'], w: (_t, d, y) => (knows(d, y, 'copper') ? 0.9 : 0), wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const tool = rng.pick(['sickle', 'hoe', 'axe']);
      const n = rng.between(12, 60);
      const broken = rng.between(2, Math.floor(n / 3));
      const lost = rng.between(1, 4);
      p.title = `${cap(s.call(pl(tool)))} given back`;
      p.say(did('give', named(j.overseer), some(n, tool), r(thepl('worker'))));
      p.say(did('give-back', they, some(n - lost, tool)));
      p.say(got('break', { ...they, count: broken }));
      p.say(has('see', some('no', 'person'), c(tool, { count: 'other', num: 'pl', def: true })));
      signed(j, 'in');
    },
  },
];

const RATIONS: Kind[] = [
  // Men by name.
  {
    genre: 'ration-list', at: ['palace', 'temple', 'workshop'], w: () => 3,
    write: (j) => {
      const { p, s, rng, t } = j;
      const [man] = s.eco.rations();
      const thing = s.eco.staple;
      const less = t.famine > 0.45 ? 0.5 : 1;
      const ws = crowd(j, rng.between(5, 10));
      p.title = `Rations for ${ws.length} men`;
      heading(j, pl('ration'), on(c('month', { of: s.f.monthNP(s.year, s.day) })));
      let all = 0;
      ws.forEach((w, k) => {
        const share = Math.round((rng.fork('share', k).chance(0.15) ? man * 1.5 : man) * less);
        const fate = j.early ? 1 : rng.fork('fate', k).float();
        if (fate < (t.plague ? 0.25 : 0.05)) {
          all += share;
          // The amount stands with her too, or nobody could add the list up again.
          p.say(has('die', named(w)));
          entry(j, s.eco.amount(thing, share), of('widow', he(w)), to);
        } else if (fate < 0.1) p.say(has('flee', named(w)));
        else {
          all += share;
          entry(j, s.eco.amount(thing, share), called(w, k % 3 === 0 && !j.early ? 'trade' : 'bare'), to);
        }
      });
      tally(p, s, (n) => s.eco.amount(thing, n), all);
      if (less < 1 && !j.early) p.say(is(this_, some('half', 'ration', { def: true })));
      signed(j, 'out');
    },
  },
  // Women and children at the looms.
  {
    genre: 'ration-list', at: ['palace', 'temple'], w: (_t, d, y) => (d.lore.ch.populationOf(d.town, y) > 1500 ? 2 : 0.4),
    write: (j) => {
      const { p, s, rng } = j;
      const [, woman, child] = s.eco.rations();
      const work_ = rng.pick(['weaver', 'spin', 'grind']);
      const nw = rng.between(6, 40);
      const nc = Math.round(nw * rng.range(0.3, 0.9));
      const no = rng.between(1, 4);
      const thing = s.eco.staple;
      p.title = `Rations for ${s.call(some(nw, 'woman'))} and their children`;
      heading(j, work_ === 'weaver' ? pl('weaver') : pl('woman', { rel: does(work_, gap(), c(work_ === 'spin' ? 'wool' : 'flour')) }), under(of('hand', named(j.women[0]!))));
      p.line(some(nw, 'woman')).line(s.eco.amount(thing, nw * woman));
      p.line(some(nc, 'child')).line(s.eco.amount(thing, nc * child));
      p.line(some(no, 'old-woman')).line(s.eco.amount(thing, no * child));
      tally(p, s, (n) => s.eco.amount(thing, n), nw * woman + (nc + no) * child);
      if (!j.early && rng.chance(0.5)) p.say(rng.pick([was(some(rng.between(2, 5), 'woman'), 'sick'), did('be-born', some(1, 'boy')), did('die', some(1, 'child')), has('flee', some(1, 'woman'), along(of('child', someone('f'))))]));
      signed(j, 'out');
    },
  },
  // Everybody on the roll, by trade.
  {
    genre: 'ration-list', at: ['palace', 'temple'], w: () => 1.6,
    write: (j) => {
      const { p, s, rng } = j;
      const temple = j.room.place === 'temple';
      const trades = rng.sample(temple ? ['priest', 'singer', 'baker', 'brewer', 'guard', 'shepherd', 'weaver', 'potter', 'diviner'] : ['scribe', 'guard', 'smith', 'messenger', 'weaver', 'singer', 'physician', 'brewer', 'carpenter'], rng.between(4, 7));
      const thing = s.eco.staple;
      const [man] = s.eco.rations();
      let all = 0;
      let heads = 0;
      p.title = temple ? 'Those who eat the bread of the temple' : 'Those who eat the bread of the palace';
      heading(j, pl('person', { rel: does('eat', gap(), the('bread', { of: the(temple ? 'temple' : 'palace') })) }));
      for (const t of trades) {
        const n = t === 'guard' || t === 'weaver' ? rng.between(5, 24) : rng.between(1, 6);
        all += n * man;
        heads += n;
        p.line({ ...some(n, t), appos: [s.eco.amount(thing, n * man)] });
      }
      if (!temple && !j.early && rng.chance(0.35)) {
        const beast = rng.pick(['lion', 'bear', 'monkey', 'elephant']);
        p.line(some(1, beast, { appos: [beast === 'lion' || beast === 'bear' ? some(1, 'sheep') : s.eco.amount(thing, man)] }));
        if (beast === 'monkey' || beast === 'elephant') all += man;
        if (beast === 'lion') {
          p.line(some(1, 'guard', { of: the('lion'), adj: ['new'], appos: [s.eco.amount(thing, man)] }));
          all += man;
          heads++;
        }
      }
      p.sum(some(heads, 'person', { num: 'pl' }));
      tally(p, s, (n) => s.eco.amount(thing, n), all);
      signed(j, 'out');
    },
  },
  // The watch.
  {
    genre: 'ration-list', at: ['gate', 'palace'], w: (t) => 1 + (t.wars.length > 0 ? 2 : 0),
    write: (j) => {
      const { p, s, rng, t } = j;
      const ws = crowd(j, rng.between(4, 8));
      const drink = s.eco.drink(s.year);
      p.title = 'The watch and its beer';
      heading(j, thepl('guard'), on(the('night')));
      const where: NP[] = [the('gate'), the('tower'), the('harbour'), the('bridge'), the('storehouse')].filter((x) => x.head.t !== 'c' || x.head.id !== 'harbour' || s.lore.planet.coastal[s.lore.cell(s.town)] === 1);
      ws.forEach((w, k) => (j.early ? p.line(named(w)) : p.line(named(w), at(where[k % where.length]!))));
      p.line(s.eco.amount('bread', ws.length * 2)).line(s.eco.amount(drink, Math.ceil(ws.length / 2)));
      if (!j.early && rng.chance(0.5)) p.say(t.wars.length > 0 ? may('sleep', some('no', 'person')) : rng.pick([did('sleep', named(ws[0]!)), did('hear', they, some('no', 'thing')), did('hear', they, a('dog')), did('sing', named(ws[1]!))]));
      signed(j, 'out');
    },
  },
  // People who were brought here.
  {
    genre: 'ration-list', at: ['palace', 'temple', 'workshop'], w: (t) => (t.deported.length > 0 ? 14 : 0),
    pick: (t) => ({ e: t.deported[0] }),
    write: (j) => {
      const { p, s, rng } = j;
      const e = j.e as Extract<HEvent, { t: 'deportation' }>;
      const [man, woman, child] = s.eco.rations().map((x) => x / 2) as [number, number, number];
      const n = Math.max(6, Math.round(e.people * rng.range(0.03, 0.12)));
      const nm_ = Math.round(n * 0.25);
      const nw = Math.round(n * 0.4);
      const nc = n - nm_ - nw;
      const thing = s.eco.staple;
      p.title = `Rations for captives from ${s.call(townName(e.from))}`;
      p.line(pl('captive'), from(townName(e.from)));
      p.true('event', { event: e.id, settlement: e.from }, s.tell(e));
      p.line(some(nm_, 'man')).line(some(nw, 'woman')).line(some(nc, 'child'));
      p.sum(some(n, 'person', { num: 'pl' }));
      tally(p, s, (x) => s.eco.amount(thing, x), Math.round(nm_ * man + nw * woman + nc * child));
      if (!j.early) p.say(rng.pick([does('understand', some('no', 'person'), of('language', they)), did('die', some(rng.between(2, 9), 'person', { num: 'pl' }), at(the('road'))), does('weep', they), does('ask', they, about(of('god', they, { num: 'pl' })))]));
      signed(j, 'out');
    },
  },
  // Who did not come to work.
  {
    genre: 'ration-list', at: ['palace', 'temple', 'workshop'], w: (t) => 1.6 + (t.buildings.length > 0 ? 3 : 0), wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const ws = crowd(j, rng.between(4, 7) + 3);
      const absent = ws.slice(3);
      const why = rng.sample(ABSENT, absent.length);
      p.title = 'Those who did not come to work';
      p.line(pl('worker', { rel: did('come', gap(), not) }), on(s.f.dayNP(s.year, s.day)));
      why.forEach((f, k) => p.line(named(absent[k]!)).say(f(absent[k]!, ws[k % 3]!)));
      p.say(did('come', c('worker', { count: 'other', num: 'pl', def: true })));
    },
  },
];

/** What stands in a treasury: things of a material that people here can have. */
function treasure(s: Scene, rng: Rng, n: number): NP[] {
  const list: NP[] = [];
  for (const [thing, stuffs] of rng.sample(TREASURES, TREASURES.length)) {
    const stuff = stuffs.filter((x) => s.eco.known(x, s.year));
    if (stuff.length === 0 || list.length >= n) continue;
    list.push(c(thing, { count: thing === 'image' || thing === 'bed' ? 1 : rng.between(1, 9), of: c(rng.pick(stuff)) }));
  }
  return list;
}

const INVENTORIES: Kind[] = [
  // The treasure changes hands, and not all of it is there.
  {
    genre: 'inventory', at: ['palace', 'temple'], w: () => 1.8,
    write: (j) => {
      const { p, s, rng } = j;
      const temple = j.room.place === 'temple';
      const things = treasure(s, rng, rng.between(4, 8));
      p.title = temple ? `The treasure of ${s.call(named(s.gods[0]!))}` : 'The treasure of the palace';
      heading(j, pl('thing', { of: temple ? named(s.gods[0]!) : the('palace') }));
      things.forEach((x, k) => {
        p.line(x);
        if (j.early) return;
        const w = rng.fork('note', k);
        const [these, one_] = x.count === 1 ? [it, it] : [they, one(they)];
        if (w.chance(0.2)) p.say(w.pick([is(one_, 'old'), got('break', one_), has('see', some('no', 'person'), these), is(these, 'heavy'), does('know', some('no', 'person'), of('owner', these))]));
      });
      if (temple && rng.chance(0.5)) p.line(giftOf(s.gods[0]!));
      if (!j.early && rng.chance(0.45)) {
        const old = rng.pick(j.men);
        const lost = rng.pick(things);
        p.say(did('give', named(old), they, r(named(j.overseer, { appos: [c('overseer')] }))));
        p.say(does('lack', we, { ...lost, count: 1 }), rng.pick([does('say', named(old), that(did('see', he(old), it, 'never'))), does('say', named(old), that(did('take', the('king'), it))), does('swear', named(old), that(did('give', he(old), it)))]));
      }
      signed(j, 'in');
    },
  },
  {
    genre: 'inventory', at: ['palace', 'gate'], w: (t, d, y) => (knows(d, y, 'copper') ? 0.7 + (t.wars.length > 0 ? 2 : 0) : 0),
    write: (j) => {
      const { p, s, rng } = j;
      p.title = 'Weapons in the storehouse';
      heading(j, pl('weapon'), at(the('storehouse')));
      for (const x of rng.sample(ARMS.filter((y) => s.eco.known(y, s.year)), 5)) p.line(some(x === 'standard' ? 1 : round(40 * rng.range(0.3, 4), rng, s.eco.base), x));
      if (s.eco.known('chariot', s.year)) p.line(some(rng.between(2, 40), 'chariot')).line(some(rng.between(2, 9), 'chariot', { rel: does('have', gap(), some('no', 'wheel')) }));
      if (!j.early && rng.chance(0.4)) p.say(is(pl('bow', { def: true }), rng.pick(['old', 'wet'])));
      signed(j, 'in');
    },
  },
  // The keeper of the tablets looks for a tablet.
  {
    genre: 'inventory', at: ['palace', 'temple'], w: () => 0.9, wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const { ch } = s.lore;
      p.title = 'What is in the archive';
      p.line(pl('tablet'), at(the('archive')));
      const kings = ch.neighboursOf(s.polity, s.year).filter((x) => s.lore.ruler(x, s.year)).slice(0, 2);
      const about_: NP[] = [pl('sheep'), pl('field'), c('wool'), pl('slave'), the('tax'), pl('debt'), pl('oath'), c('silver')];
      for (const x of rng.sample(about_, rng.between(3, 5))) {
        const y = s.year - rng.fork('y', x.head.t === 'c' ? x.head.id : '').between(0, 12);
        const when = s.f.yearNP(y);
        p.line(some(1, 'basket', { appos: [pl('tablet')] }), about(x), ...(when ? [on(when)] : []));
      }
      for (const k of kings) p.line(pl('letter', { count: rng.between(2, 30) }), from(the('king', { of: stateName(k) })));
      if (rng.chance(0.5)) p.line(some(rng.between(1, 5), 'tablet', { rel: can(some('no', 'person'), 'read', gap()) }));
      if (rng.chance(0.4)) p.say(did('eat', pl('mouse'), some(1, 'basket')));
      signed(j, 'in');
    },
  },
  // The cellar.
  {
    genre: 'inventory', at: ['palace', 'temple', 'market'], w: () => 1.2,
    write: (j) => {
      const { p, s, rng } = j;
      const things = rng.sample(['oil', s.eco.drink(s.year), 'honey', 'salt', 'fish', 'flour', 'wool', 'cloth', 'onion', ...s.eco.fruit, 'cheese'], 6);
      p.title = 'What is in the storehouse';
      heading(j, the('storehouse'));
      for (const x of things) p.line(s.eco.amount(x, round(36 * rng.fork(x).range(0.2, 3), rng, s.eco.base)));
      signed(j, 'in');
      // What the overseer adds when the list is closed.
      if (!j.early && rng.chance(0.5)) p.say(rng.pick([has('eat', pl('mouse'), the('flour')), is(the('oil'), 'bad'), is(the('roof'), 'wet')]));
    },
  },
  // Booty of a town that was taken.
  {
    genre: 'inventory', at: ['palace', 'temple'], w: (_t, d, y) => (d.isSeat(y) && won(d, y).length > 0 ? 9 : 0), wordy: true,
    pick: (_t, d, y, rng) => ({ e: rng.pick(won(d, y)) }),
    write: (j) => {
      const { p, s, rng } = j;
      const e = j.e as Extract<HEvent, { t: 'sack' }>;
      p.title = `Booty from ${s.call(townName(e.settlement))}`;
      p.line(c('booty'), from(townName(e.settlement)));
      p.true('event', { event: e.id, settlement: e.settlement }, s.tell(e));
      const [first, ...more] = treasure(s, rng, 4);
      for (const x of [first, ...more]) if (x) p.line(x);
      p.line(some(rng.between(3, 30) * 10, 'sheep')).line(some(rng.between(4, 60), 'woman')).line(some(rng.between(2, 40), 'child'));
      if (rng.chance(0.6)) p.line(the('god', { of: townName(e.settlement) }));
      signed(j, 'in');
    },
  },
];

const LABELS: Kind[] = [
  {
    genre: 'label', at: ['palace', 'temple', 'workshop'], w: () => 2.4, pick: (_t, d, y, rng) => ({ thing: rng.pick(['oil', d.eco.drink(y), 'honey']), support: 'vessel' }),
    write: (j) => {
      const { p, s, rng, thing } = j;
      p.title = `Jar of ${s.call(c(thing))}`;
      // Wine and oil come from where they grow, beer from where it is brewed and kept.
      const [his_, hers] = thing === 'wine' ? ['vineyard', 'vineyard'] : thing === 'beer' ? ['house', 'storehouse'] : ['garden', 'garden'];
      p.line(c(thing, { count: 1, unit: 'jar' }), ...(j.early ? [] : [from(rng.pick([of(his_!, named(rng.pick(j.men))), the(hers!, { of: the('palace') })]))]));
      const y = s.f.yearNP(s.year);
      if (y && !j.early) p.line(undefined, on(y)).true('date');
      if (!j.early && rng.chance(0.25)) p.say(rng.pick([is(it, 'good'), dont('open', it), is(it, 'sweet')]));
    },
  },
  {
    genre: 'label', at: ['palace', 'temple', 'gate', 'market'], w: () => 1.6, pick: () => ({ support: 'tablet' }),
    write: (j) => {
      const { p, s, rng } = j;
      const what = rng.pick(['wool', 'salt', 'cloth', 'grain', 'oil']);
      p.title = what === 'oil' ? 'Seal on some jars' : what === 'cloth' ? 'Seal on a bale' : 'Seal on a sack';
      p.line(s.eco.amount(what, rng.between(1, 12))).line(c('seal', { of: called(j.overseer, 'trade') }));
      if (!j.early && rng.chance(0.4)) p.line(undefined, for_(named(rng.pick([...j.men, ...j.women]))));
    },
  },
  {
    genre: 'label', at: ['palace', 'market'], w: (_t, d, y) => (d.lore.ch.stateOf(d.town, y) >= 0 ? 0.8 : 0), pick: () => ({ support: 'bronze' }), wordy: true,
    write: (j) => {
      const { p, s, rng } = j;
      const n = rng.pick([1, 5, 10, 30]);
      p.title = `A weight of ${s.call(some(n, 'pound'))}`;
      p.line(some(n, 'pound'));
      if (s.king) p.line(c('weight', { of: named(s.king, { appos: [the('king', { of: stateName(s.polity) })] }) })).true('reign', { polity: s.polity });
      if (rng.chance(0.4)) p.say(is(it, 'true'));
    },
  },
  {
    genre: 'label', at: ['palace', 'market'], w: (_t, d, y) => (knows(d, y, 'coinage') && d.isSeat(y) ? 2 : 0), pick: () => ({ support: 'coin' }), wordy: true,
    write: (j) => {
      const { p, s } = j;
      p.title = s.king ? `Coin of ${s.call(named(s.king))}` : `Coin of ${s.call(stateName(s.polity))}`;
      p.line(s.king ? named(s.king) : c('coin', { of: stateName(s.polity) })).true('reign', { polity: s.polity });
      p.line(s.f.one('coin', [the('king', { of: stateName(s.polity) }), named(s.gods[0]!), c('peace'), c('justice')]));
    },
  },
];

const KINDS = [...RECEIPTS, ...RATIONS, ...INVENTORIES, ...LABELS];

/** Towns the state of this town plundered in a year. */
const won = (d: { lore: Lore; town: SettlementId }, year: number): Extract<HEvent, { t: 'sack' }>[] => {
  const p = d.lore.ch.stateOf(d.town, year);
  return p < 0 ? [] : d.lore.ch.eventsOfState(p).filter((e): e is Extract<HEvent, { t: 'sack' }> => e.t === 'sack' && e.year === year && e.by === p && e.dead > 0);
};

// -- Rooms ------------------------------------------------------------------------------------------------------------

function rooms(d: Desk): Room[] {
  const { ch } = d.lore;
  const out: Room[] = [];
  const peak = Math.max(1, ...ch.town(d.town).population);
  for (const span of d.spans) {
    for (let y = span.from; y < span.to; y += 25) {
      const pop = ch.populationOf(d.town, y);
      if (pop <= 0) continue;
      const rng = d.rng('rooms', y);
      const seat = d.isSeat(y);
      const good = 0.5 + 0.7 * (pop / peak);
      const temple = ch.worksOf(d.town, y).some((w) => w.work.kind === 'temple');
      const rate: [Place, number][] = [
        ['palace', (seat ? 0.12 + pop / 40000 : 0.02 + pop / 90000) * good],
        ['temple', (temple ? 0.03 + pop / 60000 : 0) * good],
        ['workshop', (pop / 130000) * good],
        ['gate', (pop > 2500 ? 0.01 + pop / 180000 : 0) * good],
        ['market', (ch.routesOf(d.town, y).length > 1 ? 0.01 : 0) * good],
      ];
      for (const [place, lambda] of rate)
        for (let k = rng.fork(place).poisson(lambda); k > 0; k--) {
          const from_ = y + rng.fork(place, 'from', k).int(25);
          const to_ = from_ + rng.fork(place, 'len', k).between(2, place === 'palace' ? 18 : 10);
          if (from_ < span.to) out.push({ key: `${place}${y}.${k}`, place, from: from_, to: Math.min(to_, span.to - 1) });
        }
    }
    // What the enemy burned is what we have.
    for (const e of ch.eventsOfTown(d.town)) {
      if (e.t !== 'sack' || !e.burned || e.year <= span.from + 5 || e.year > span.to) continue;
      const rng = d.rng('burned', e.id);
      const pop = ch.populationOf(d.town, e.year - 1);
      const places: Place[] = d.isSeat(e.year - 1) || pop > 2500 ? ['palace'] : [];
      if (ch.worksOf(d.town, e.year - 1).some((w) => w.work.kind === 'temple') && rng.chance(0.5)) places.push('temple');
      if (places.length === 0 && rng.chance(0.6)) places.push('gate');
      // The year of the fire belongs to the archive only as long as the old masters wrote in it.
      const last = d.tradition(e.year) >= 0 ? e.year : e.year - 1;
      for (const place of places) out.push({ key: `${place}s${e.id}`, place, from: Math.max(span.from, e.year - rng.fork(place).between(1, 16)), to: last, end: e.id });
    }
  }
  return out;
}

function hire(d: Desk, room: Room): Omit<Staff, 'overseer' | 'room'> {
  const comm = d.lore.ch.peopleOf(d.town, room.from);
  const rng = d.rng('staff', room.key);
  const worker = (id: string, sex: Sex): Small => {
    const born = room.from - rng.fork(id).between(20, 48);
    const father = rng.fork(id, 'f').chance(0.45) ? d.folk.make({ id: `${d.town}/${room.key}/${id}f`, town: d.town, comm, sex: 'm', born: born - 28, trade: 'farmer' }) : undefined;
    return d.folk.make({ id: `${d.town}/${room.key}/${id}`, town: d.town, comm, sex, born, lives: reach(born, room.to, 60), trade: rng.fork(id, 't').pick(sex === 'f' ? ['weaver', 'weaver', 'baker', 'singer', 'brewer'] : ['farmer', 'farmer', 'smith', 'shepherd', 'carpenter', 'potter', 'messenger', 'guard', 'baker', 'fisherman', 'builder', 'overseer']), ...(father ? { father } : {}) });
  };
  // Some of them have papers of their own at home.
  const known = d.folk.houses(d.town).filter((h) => !h.home && h.head.born + 18 <= room.from && room.to <= h.head.died).map((h) => h.head);
  const men_ = [...rng.fork('known').sample(known, 4), ...Array.from({ length: 14 }, (_, k) => worker(`m${k}`, 'm'))];
  return { clerk: worker('clerk', 'm'), men: men_, women: Array.from({ length: 10 }, (_, k) => worker(`w${k}`, 'f')) };
}

export function accounts(d: Desk): void {
  for (const room of rooms(d)) {
    const { ch } = d.lore;
    const pop = ch.populationOf(d.town, room.from);
    const end = room.end === undefined ? undefined : ch.event(room.end);
    const rng = d.rng('room', room.key);
    let staff: ReturnType<typeof hire> | undefined;
    const n = Math.round((room.place === 'palace' ? 5 + Math.min(20, pop / 600) : 3 + Math.min(9, pop / 1200)) * rng.range(0.5, 1.6) * (end ? 1.5 : 1));
    const hand = { training: rng.range(0.6, 0.97), care: rng.range(0.25, 0.8), hand: `${d.town}/${room.key}/clerk` };
    for (let k = 0; k < n; k++) {
      const x = rng.fork('doc', k);
      const year = end && x.chance(0.45) ? room.to : x.between(room.from, room.to);
      const id = d.tradition(year);
      if (id < 0) continue;
      const last = end && year === end.year ? Math.max(2, d.lore.dayOf(end)) : d.lore.yearDays;
      const day = x.fork('day').int(last);
      const t = d.times(year);
      const w = d.lore.tradition(id);
      const early = w.purpose === 'accounts' && w.parent < 0 && year - w.year < 90;
      const kinds = KINDS.filter((q) => q.at.includes(room.place) && !(early && q.wordy) && d.allows(q.genre, year));
      const kind = x.fork('kind').pickWeighted(kinds, (q) => q.w(t, d, year));
      if (!kind) continue;
      const pick = kind.pick?.(t, d, year, x.fork('pick')) ?? {};
      d.add({
        key: `${room.key}/${k}`, genre: kind.genre, year, day, place: room.place, scribe: hand,
        ...(pick.e ? { events: [pick.e.id] } : {}),
        ...(pick.support ? { support: pick.support } : {}),
        write: (p, s) => {
          staff ??= hire(d, room);
          const overseer = d.folk.officer(`${d.town}/${room.place === 'temple' ? 'temple' : 'palace'}`, 'overseer', d.town, year);
          kind.write({ ...staff, room, overseer, p, s, t, rng: s.rng, thing: pick.thing ?? s.eco.staple, early, ...(pick.e ? { e: pick.e } : {}) });
        },
      });
    }
  }
}
