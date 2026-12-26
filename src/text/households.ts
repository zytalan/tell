/**
 * What families kept: each house of the townsfolk gets two to six stories from its own circumstances, and each story leaves
 * the papers it would leave. A marriage leaves a contract and later a daughter's letter, a loan leaves a deed, a receipt
 * and, if it goes wrong, some of the best prose of the place.
 */
import type { EventId, Good, HEvent, SettlementId } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import { adoption, apprentice, division, judgement, loan, marriage, owed, partPaid, partnership, release, sale, type Loan, type Ware } from './deeds.ts';
import type { Desk, Note, Place, Scene } from './desk.ts';
import { tally } from './accounts.ts';
import { alive, called, friends, master, reach, rivalOf, type House, type Small } from './folk.ts';
import {
  Pen, condolence, demand, fromBrother, fromCamp, fromDaughter, fromFather, fromHusband, fromMother, fromPhysician, fromPupil, fromWife, hunger, invitation, love, note, petition, plea, recommendation, runaway, toSteward, toTheDead, warning,
} from './letters.ts';
import type { Page } from './page.ts';
import { prices } from './trade.ts';
import type { Genre } from './types.ts';
import type { ConceptId, NP } from './say.ts';
import {
  a, along, and, as, at, between, c, did, does, from, gap, has, he, I, is, it, my, named, nm, not, of, on, price, pro, r, s, some, that, the, thepl, they, to, under, very, we, will, without,
} from './say.ts';
import { men } from './tidings.ts';

type Extra = Partial<Pick<Note, 'to' | 'from' | 'events' | 'care' | 'goods' | 'support' | 'copy'>> & { place?: Place; nth?: number; key?: string };

/** A year and a day, counted on. */
export function later(d: { lore: { yearDays: number } }, t: { year: number; day: number }, days: number): { year: number; day: number } {
  const n = d.lore.yearDays;
  const x = t.day + days;
  return { year: t.year + Math.floor(x / n), day: ((x % n) + n) % n };
}

/** The papers of one house while they are being thought up. */
class Chest {
  readonly d: Desk;
  readonly h: House;
  readonly rng: Rng;
  /** Where brothers go and daughters marry. */
  readonly abroad: SettlementId | undefined;
  private n = 0;

  constructor(d: Desk, h: House) {
    this.d = d;
    this.h = h;
    this.rng = d.rng('house', h.key);
    this.abroad = abroad(d, h);
  }

  /** A moment in the life of the house, with so many years to go after it, and before somebody's death if it is about him. */
  moment(rng: Rng, left = 0, until = this.h.to): { year: number; day: number } {
    const last = Math.max(this.h.from, Math.min(this.h.to - left, until));
    return { year: rng.between(this.h.from, last), day: rng.int(this.d.lore.yearDays) };
  }

  /** Neighbours who can be asked to look on. */
  witnesses(rng: Rng, year: number, not: readonly Small[] = []): Small[] {
    return rng.sample(friends(this.h, year, not), rng.between(2, 4));
  }

  private put(genre: Genre, t: { year: number; day: number }, voice: Small, write: Note['write'], x: Extra): void {
    const { h, d } = this;
    // Nothing is kept from before the house or after its end.
    const end = h.end === undefined ? undefined : d.lore.ch.event(h.end);
    if (t.year > h.to || t.year < h.from || (end && t.year === end.year && t.day >= d.lore.dayOf(end))) return;
    // Nothing is written by the dead, and to them only what is laid in their graves.
    const to = x.to as Small | undefined;
    if (!alive(voice, t.year) || (to?.died !== undefined && !alive(to, t.year) && x.place !== 'tomb')) return;
    const { place = 'house', nth: _nth, key, ...rest } = x;
    d.add({ key: key ?? `${h.key}/${this.n++}`, genre, year: t.year, day: t.day, place, voice, comm: voice.comm, scribe: d.hand(voice, t.year), write, ...rest });
  }

  letter(t: { year: number; day: number }, w: Small, write: (pen: Pen) => void, x: Extra = {}): void {
    this.put('letter-private', t, w, (p, s) => write(new Pen(p, s, w, w.town === this.h.town || w.comm === this.h.comm ? this.h.god : s.gods[0]!, x.nth ?? 0)), x);
  }

  deed(t: { year: number; day: number }, w: Small, write: Note['write'], x: Extra = {}): void {
    this.put('contract', t, w, write, { care: 0.65, ...x });
  }

  paper(genre: Genre, t: { year: number; day: number }, w: Small, write: Note['write'], x: Extra = {}): void {
    this.put(genre, t, w, write, x);
  }

  /** Somebody who appears only in this story. */
  extra(id: string, x: { sex: 'f' | 'm'; born: number; trade?: ConceptId; town?: SettlementId; father?: Small }): Small {
    const { h, d } = this;
    const town = x.town ?? h.town;
    return d.folk.make({ id: `${h.key}/x-${id}`, town, comm: town === h.town ? h.comm : d.lore.ch.peopleOf(town, h.from), sex: x.sex, born: x.born, trade: x.trade ?? 'farmer', lives: reach(x.born, h.to, 50), ...(x.father ? { father: x.father } : {}) });
  }
}

/** A town with which people of this house have to do: where they come from, or trade with, or can walk to. */
export function abroad(d: { lore: Desk['lore'] }, h: House): SettlementId | undefined {
  if (h.home !== undefined) return h.home;
  const { lore } = d;
  const p = lore.ch.stateOf(h.town, h.from);
  const writes = (t: SettlementId): boolean => t !== h.town && lore.spans(t).some((x) => x.from <= h.from && h.from < x.to);
  const near = [...new Set([...lore.ch.partnersOf(h.town, h.from), ...(p >= 0 ? lore.ch.townsOf(p, h.from) : [])])].filter(writes);
  return near.length > 0 ? lore.rng.fork('abroad', h.key).pick(near) : undefined;
}

// -- Stories ----------------------------------------------------------------------------------------------------------

interface Story {
  w(x: Chest): number;
  tell(x: Chest, rng: Rng): void;
}

const trade = (...ts: string[]) => (x: Chest): boolean => ts.includes(x.h.trade);

const STORIES: Record<string, Story> = {
  marriage: {
    w: () => 2.2,
    tell: (x, rng) => {
      const { h } = x;
      const t = x.moment(rng, 3);
      const girl = [...h.daughters, h.sister].find((w) => alive(w, t.year, 14) && w.born + 26 > t.year);
      const boy = h.sons.find((w) => alive(w, t.year, 17) && w.born + 34 > t.year);
      const head = master(h, t.year);
      if (girl) {
        const far = x.abroad !== undefined && rng.chance(0.4) ? x.abroad : undefined;
        const groom = x.extra('groom', { sex: 'm', born: t.year - rng.between(19, 34), trade: rng.pick(['farmer', 'smith', 'merchant', 'potter', 'soldier']), ...(far === undefined ? {} : { town: far }), father: x.extra('groomfather', { sex: 'm', born: t.year - 58, ...(far === undefined ? {} : { town: far }) }) });
        const price = 5 + Math.round(h.wealth * 24);
        const dowry = things(x.d, t.year, rng, 3, h.wealth);
        x.deed(t, head, (p, s) => marriage(p, s, { groom, bride: girl, father: head, bridePrice: price, dowry: dowry(s) }, x.witnesses(rng.fork('w'), t.year, [head])));
        for (let k = 0; k < 2; k++) {
          const u = later(x.d, t, rng.fork('later', k).between(200, 900) * (k + 1));
          const child = x.extra('grandchild', { sex: rng.fork('sex').chance(0.5) ? 'm' : 'f', born: u.year });
          if (rng.fork('writes', k).chance(far === undefined ? 0.25 : 0.7))
            x.letter(u, girl, (pen) => fromDaughter(pen, { to: h.wife, as: 'mother', price, abroad: far !== undefined, ...(k > 0 ? { child } : {}) }), { to: h.wife, nth: k, ...(far === undefined ? {} : { from: far }) });
        }
      } else if (boy) x.deed(t, head, (p, s) => marriage(p, s, { groom: boy, bride: h.bride, father: h.bride.father!, bridePrice: 5 + Math.round(h.wealth * 24), dowry: things(x.d, t.year, rng, 3, h.wealth)(s) }, x.witnesses(rng.fork('w'), t.year, [head])));
    },
  },
  loan: {
    w: (x) => 2 + x.h.wealth,
    tell: (x, rng) => {
      const { h, d } = x;
      const t = x.moment(rng, 2);
      const head = master(h, t.year);
      const other = rng.pick(friends(h, t.year).concat(rivalOf(h, t.year)));
      const lends = rng.chance(0.35 + h.wealth * 0.6);
      const [lender, debtor] = lends ? [head, other] : [other, head];
      const sum = rng.between(2, 6 + Math.round(h.wealth * 25));
      const interest = Math.max(1, Math.round(sum * rng.pick([0.2, 0.25, 0.33])));
      const beast = d.eco.beasts(t.year);
      const pledge = rng.chance(0.5) ? of(rng.pick(['field', 'donkey', 'ox'].filter((y) => y === 'field' || beast.includes(y))), he(debtor)) : undefined;
      const terms: Loan = { lender, debtor, sum, interest: rng.chance(0.12) ? 0 : interest, grain: rng.chance(0.3), year: t.year, ...(pledge ? { pledge } : {}) };
      x.deed(t, debtor, (p, s) => loan(p, s, terms, x.witnesses(rng.fork('w'), t.year, [lender, debtor])));
      const due = later(d, t, rng.between(180, 380));
      const mine = terms.pledge && { ...terms.pledge, of: pro(2) };
      const all = terms.sum + terms.interest;
      if (rng.chance(0.5)) x.paper('receipt', due, lender, (p, s) => partPaid(p, s, terms, Math.max(1, Math.floor(all / 2))));
      if (!rng.chance(0.6)) return;
      const u = later(d, due, rng.between(20, 90));
      x.letter(u, lender, (pen) => demand(pen, { debtor, sum: owed(pen.s, terms, all), ...(mine ? { pledge: mine } : {}) }), { to: debtor });
      const v = later(d, u, rng.between(6, 30));
      const rich = rng.chance(0.4);
      const cow = rng.pick(beast);
      x.letter(v, debtor, (pen) => plea(pen, { lender, ...(terms.pledge ? { pledge: { ...terms.pledge, of: I } } : {}), ...(rich ? { rich: `He had bought ${pen.s.call(a(cow))} that very month.` } : {}) }), { to: lender });
      // The deed that gives him away, in the box of a man who had put his name to it.
      const seller = other === debtor ? (friends(h, t.year, [debtor])[0] ?? lender) : other;
      if (rich) x.deed(later(d, u, 3), debtor, (p, s) => sale(p, s, seller, debtor, { what: a(cow, { adj: [s.rng.pick(['young', 'strong', 'fattened', 'white'])] }), id: cow, worth: s.eco.worth(cow, s.year) }, [head, ...x.witnesses(rng.fork('w2'), t.year, [debtor, head, seller])]));
      if (rng.chance(0.45) && alive(debtor, v.year + 1)) {
        const guilty = rng.chance(0.7);
        x.deed(later(d, v, rng.between(20, 80)), lender, (p, s) => judgement(p, s, { plaintiff: lender, accused: debtor, charge: does('owe', named(debtor), owed(s, terms, all), r(named(lender))), guilty, fine: all * (guilty ? 1.5 : 0.5) }, x.witnesses(rng.fork('j'), t.year, [lender, debtor])));
      }
    },
  },
  sale: {
    w: (x) => 1.6 + x.h.wealth * 2,
    tell: (x, rng) => {
      const { h, d } = x;
      const t = x.moment(rng, 2);
      const head = master(h, t.year);
      const other = rng.pick(friends(h, t.year, [head]).concat(rivalOf(h, t.year)));
      const w = ware(x, t.year, rng);
      const buys = rng.chance(0.75);
      x.deed(t, head, (p, s) => sale(p, s, buys ? other : head, buys ? head : other, w(s), x.witnesses(rng.fork('w'), t.year, [head, other])), { events: [] });
      const kind = rng.fork('ware').float();
      if (kind < 0.62 && rng.chance(0.4)) {
        // The neighbour of the new field has always thought that it was larger.
        const u = later(d, t, rng.between(100, 700));
        const foe = rivalOf(h, u.year);
        const charge = rng.pick([did('move', named(foe), the('boundary-stone')), did('to-plough', named(foe), of('field', named(head))), did('take', named(foe), of('water', named(head)), from(the('canal'))), did('build', named(foe), of('wall', he(foe)), at(of('garden', named(head))))]);
        const guilty = rng.chance(0.65);
        x.deed(u, head, (p, s) => judgement(p, s, { plaintiff: head, accused: foe, charge, guilty, fine: rng.fork('fine').between(3, 12) }, x.witnesses(rng.fork('j'), u.year, [head, foe])));
      }
    },
  },
  inheritance: {
    w: (x) => (x.h.father.died >= x.h.from && x.h.father.died <= x.h.to ? 2.5 : x.h.head.died <= x.h.to ? 2.5 : 0),
    tell: (x, rng) => {
      const { h, d } = x;
      const first = h.father.died >= h.from && h.father.died <= h.to;
      const dead = first ? h.father : h.head;
      const heirs = (first ? [h.head, h.brother, h.sister] : [...h.sons, ...h.daughters]).filter((w) => alive(w, dead.died, 12)).slice(0, 4);
      if (heirs.length < 2) return;
      const t = { year: dead.died, day: rng.int(d.lore.yearDays) };
      const girls = d.lore.comm(h.comm).customs.descent !== 'patrilineal';
      x.deed(t, heirs[0]!, (p, s) => {
        const pool = s.rng.fork('lots').shuffle<NP>([c('field', { of: c('acre', { count: 4 }), def: false }), a('garden'), a('field', { rel: is(gap(), at(of('side', the('river')))) }), some(1, 'ox'), some(1, 'bed'), some(2, 'cauldron'), some(1, 'plough'), some(3, 'goat'), some(1, 'quern'), s.eco.pay(3 + 20 * h.wealth, s.year), some(4, 'jar')]);
        const lots = heirs.map((w, k) => (k === 0 ? [the('house', { of: undefined }), pool.pop()!, pool.pop()!] : w.sex === 'f' && !girls ? (s.rng.fork('girl', k).chance(0.5) ? [] : [some(1, 'garment')]) : [pool.pop()!, pool.pop()!]));
        division(p, s, dead, heirs, lots, x.witnesses(rng.fork('w'), t.year, [...heirs]));
      });
      const second = heirs[1]!;
      if (rng.chance(0.7)) x.letter(later(d, t, rng.between(60, 500)), second, (pen) => fromBrother(pen, { brother: heirs[0]!, rival: rivalOf(h, t.year) }), { to: heirs[0]! });
    },
  },
  adoption: {
    w: () => 0.5,
    tell: (x, rng) => {
      const t = x.moment(rng);
      const old = x.extra('oldman', { sex: 'm', born: t.year - 61, trade: rng.pick(['potter', 'priest', 'farmer', 'smith']) });
      const wife = x.extra('oldwife', { sex: 'f', born: t.year - 55 });
      const young = [...x.h.sons, x.h.brother].find((w) => alive(w, t.year, 12));
      if (!young) return;
      x.deed(t, old, (p, s) => adoption(p, s, [old, wife], young, x.witnesses(rng.fork('w'), t.year, [young])));
    },
  },
  soldier: {
    w: (x) => (warYears(x).length > 0 ? 2.5 : 0),
    tell: (x, rng) => {
      const { h, d } = x;
      const { ch } = d.lore;
      const war = rng.pick(warYears(x));
      const men = [...h.sons, h.brother, h.head].filter((w) => alive(w, war.year, 16) && w.born + 45 > war.year);
      const w = men[0];
      if (!w) return;
      const to = w === h.head ? h.wife : w === h.brother ? h.mother : h.wife;
      const as = w === h.head ? 'wife' : 'mother';
      const fights = ch.eventsOfWar(war.war);
      for (let k = 0; k < 3; k++) {
        const year = Math.min(war.endYear, war.year + rng.fork('y', k).int(war.endYear - war.year + 1));
        const day = rng.fork('d', k).between(Math.floor(d.lore.yearDays * 0.3), d.lore.yearDays - 1);
        const at_ = fights.filter((e) => e.year === year && d.lore.dayOf(e) <= day);
        const siege = at_.find((e): e is Extract<HEvent, { t: 'siege' }> => e.t === 'siege' && e.by === ch.stateOf(h.town, year));
        const battle = at_.filter((e): e is Extract<HEvent, { t: 'battle' }> => e.t === 'battle').pop();
        x.letter({ year, day }, w, (pen) => fromCamp(pen, { to, as, war, heir: [h.sister, ...h.daughters, ...h.sons, h.brother].find((q) => q !== w && alive(q, year)) ?? h.sister, brother: w === h.brother ? h.head : h.brother, ...(siege ? { siege } : {}), ...(battle ? { battle } : {}) }), { to, nth: k, events: [war.id, ...(battle ? [battle.id] : [])] });
        if (battle && rng.fork('fall', k).chance(battle.loser === ch.stateOf(h.town, year) ? 0.45 : 0.15)) {
          const friend = x.extra('comrade', { sex: 'm', born: war.year - 26, trade: 'soldier' });
          x.letter(later(d, { year, day }, 20), friend, (pen) => condolence(pen, { to, dead: w, as: as === 'wife' ? 'husband' : 'son' }), { to, events: [battle.id] });
          return;
        }
      }
    },
  },
  school: {
    w: (x) => (x.h.trade === 'scribe' ? 3 : 0.4 + x.h.wealth),
    tell: (x, rng) => {
      const { h, d } = x;
      const boy = h.sons.find((w) => w.born + 18 > h.from && w.born + 9 < h.to);
      if (!boy) return;
      const year = Math.min(h.to, Math.max(h.from, boy.born + rng.between(9, 15)));
      const pupil: Small = { ...boy, trade: 'pupil' };
      const far = x.abroad;
      const mate = x.extra('mate', { sex: 'm', born: boy.born, trade: 'pupil', father: x.extra('matefather', { sex: 'm', born: boy.born - 30, trade: 'potter' }) });
      const n = rng.between(1, 3);
      for (let k = 0; k < n; k++) {
        const t = { year: year + (k > 1 ? 1 : 0), day: rng.fork('d', k).int(d.lore.yearDays) };
        x.letter(t, pupil, (pen) => fromPupil(pen, { to: h.wife, as: k % 2 === 0 ? 'mother' : 'father', mate, trade: h.trade }), { to: h.wife, nth: k, ...(far === undefined ? {} : { from: far }) });
      }
      if (rng.chance(0.6)) x.letter({ year, day: rng.int(d.lore.yearDays) }, h.head, (pen) => fromFather(pen, { son: pupil }), { to: pupil });
    },
  },
  mother: {
    w: () => 1.2,
    tell: (x, rng) => {
      const { h } = x;
      const t = x.moment(rng, 1);
      const child = [...h.sons, ...h.daughters].find((w) => alive(w, t.year, 15));
      if (!child || !alive(h.wife, t.year)) return;
      const girl = x.extra('girl', { sex: 'f', born: child.born + 3 });
      const brother = h.sons.find((w) => w !== child) ?? h.brother;
      for (let k = 0; k < (rng.chance(0.4) ? 2 : 1); k++) x.letter(later(x.d, t, k * rng.between(40, 300)), h.wife, (pen) => fromMother(pen, { child, brother, girl }), { to: child, nth: k });
    },
  },
  travels: {
    w: (x) => (trade('merchant', 'sailor')(x) && x.abroad !== undefined ? 5 : trade('messenger', 'soldier')(x) ? 1 : 0.2),
    tell: (x, rng) => {
      const { h, d } = x;
      if (x.abroad === undefined) return;
      const t = x.moment(rng, 2);
      if (!alive(h.head, t.year) || !alive(h.wife, t.year)) return;
      const child = [...h.sons, ...h.daughters].find((w) => alive(w, t.year)) ?? x.extra('baby', { sex: 'f', born: t.year - 1 });
      const carrier = rng.pick(friends(h, t.year).filter((w) => w.sex === 'm').concat(rivalOf(h, t.year)));
      const n = rng.between(2, 5);
      for (let k = 0; k < n; k++) {
        const u = later(d, t, k * rng.fork('gap', k).between(50, 150));
        // The house whose chest this is stays at home: what she wrote is a draft, what he wrote has arrived.
        if (k % 2 === 0) x.letter(u, h.head, (pen) => fromHusband(pen, { wife: h.wife, carrier, rival: rivalOf(h, u.year), silver: rng.fork('sum', k).between(2, 10 + Math.round(h.wealth * 30)), gift: rng.fork('gift', k).pick(['mirror', 'comb', 'necklace', 'veil']) }), { to: h.wife, nth: k >> 1, from: x.abroad });
        else x.letter(u, h.wife, (pen) => fromWife(pen, { husband: h.head, wife: h.wife, child, rival: rivalOf(h, u.year), mother: h.mother }), { to: h.head, nth: k >> 1 });
      }
    },
  },
  petition: {
    w: () => 1.1,
    tell: (x, rng) => {
      const { h, d } = x;
      const t = x.moment(rng);
      const head = master(h, t.year);
      const office = rng.pick(['overseer', 'judge', 'governor']);
      const to = d.folk.officer(`${h.town}/palace`, office === 'overseer' ? 'overseer' : office, h.town, t.year);
      const ox = rng.pick(['ox', 'donkey', 'field', 'boat'].filter((y) => y !== 'boat' || trade('sailor', 'fisherman')(x)));
      x.letter(t, head, (pen) => petition(pen, { to, office, thief: rivalOf(h, t.year), ox, children: Math.max(1, h.sons.length + h.daughters.length) }), { to });
    },
  },
  steward: {
    w: (x) => (x.h.wealth > 0.55 ? 2 : 0.2),
    tell: (x, rng) => {
      const { h } = x;
      const t = x.moment(rng, 1);
      const steward = x.extra('steward', { sex: 'm', born: t.year - 40, trade: 'overseer' });
      for (let k = 0; k < rng.between(1, 3); k++) x.letter(later(x.d, t, k * 70), master(h, t.year), (pen) => toSteward(pen, { steward, rival: rivalOf(h, t.year) }), { to: steward, nth: k });
    },
  },
  physician: {
    w: (x) => (trade('physician')(x) ? 6 : 0.5),
    tell: (x, rng) => {
      const { h } = x;
      const t = x.moment(rng, 0, trade('physician')(x) ? h.head.died : h.to);
      const doc = trade('physician')(x) ? h.head : x.extra('physician', { sex: 'm', born: t.year - 45, trade: 'physician' });
      const [to, sick] = trade('physician')(x) ? [rng.pick(friends(h, t.year).concat(rivalOf(h, t.year))), x.extra(`sick${t.year}`, { sex: 'f', born: t.year - 8 })] : [master(h, t.year), [...h.sons, ...h.daughters, h.wife].find((w) => alive(w, t.year)) ?? h.wife];
      x.letter(t, doc, (pen) => fromPhysician(pen, { to, sick }), { to });
    },
  },
  dead: {
    w: (x) => (x.h.wife.died >= x.h.from && x.h.wife.died < x.h.to ? 1.6 : 0),
    tell: (x, rng) => {
      const { h, d } = x;
      if (h.head.died <= h.wife.died) return;
      const t = later(d, { year: h.wife.died, day: rng.int(d.lore.yearDays) }, rng.between(100, 900));
      if (h.head.died < t.year) return;
      const sick = [...h.daughters, ...h.sons].find((w) => alive(w, t.year)) ?? h.sister;
      if (!alive(sick, t.year)) return;
      x.letter(t, h.head, (pen) => toTheDead(pen, { dead: h.wife, as: h.wife.sex === 'f' ? 'wife' : 'husband', sick }), { to: h.wife, place: 'tomb', support: rng.chance(0.5) ? 'vessel' : 'potsherd' });
    },
  },
  invitation: {
    w: () => 0.8,
    tell: (x, rng) => {
      const { h, d } = x;
      const t = x.moment(rng);
      const from_ = rng.pick(friends(h, t.year).concat(rivalOf(h, t.year)));
      const when_ = later(d, t, rng.between(4, 20));
      const reason = rng.pick([does('marry', of('daughter', I), a('potter')), has('give-birth', my('wife'), a('son')), has('slaughter', we, the('pig')), has('finish', I, the('roof'))]);
      if (from_.sex === 'm') x.letter(t, from_, (pen) => invitation(pen, { to: master(h, t.year), reason, day: when_.day, brother: h.brother }), { to: master(h, t.year), care: 0.1 });
    },
  },
  notes: {
    w: () => 1.6,
    tell: (x, rng) => {
      const { h, d } = x;
      for (let k = rng.between(1, 3); k > 0; k--) {
        const t = x.moment(rng.fork('t', k));
        const other = rivalOf(h, t.year);
        const near = friends(h, t.year, [other]);
        if (near.length === 0) continue;
        const w = rng.fork('w', k).pick(near);
        x.letter(t, w, (pen) => note(pen, { to: master(h, t.year), other }), { to: master(h, t.year), care: 0.05, support: d.lore.sheet(Math.max(0, d.tradition(t.year)), t.year, rng.fork('s', k), true) });
      }
    },
  },
  recommendation: {
    w: () => 0.7,
    tell: (x, rng) => {
      const { h } = x;
      const t = x.moment(rng);
      const friend = x.extra('friend', { sex: 'm', born: t.year - 44, trade: h.trade, ...(x.abroad === undefined ? {} : { town: x.abroad }) });
      const nephew = x.extra('nephew', { sex: 'm', born: t.year - 19 });
      x.letter(t, friend, (pen) => recommendation(pen, { to: master(h, t.year), who: nephew, as: 'nephew' }), { to: master(h, t.year), ...(x.abroad === undefined ? {} : { from: x.abroad }) });
    },
  },
  love: {
    w: () => 0.45,
    tell: (x, rng) => {
      const { h, d } = x;
      const t = x.moment(rng);
      const girl = [...h.daughters, h.sister].find((w) => alive(w, t.year, 15) && w.born + 28 > t.year);
      if (!girl) return;
      const boy = x.extra('lover', { sex: 'm', born: girl.born - 2, trade: rng.pick(['shepherd', 'singer', 'soldier', 'fisherman']) });
      x.letter(t, boy, (pen) => love(pen, { to: girl }), { to: girl, care: 0.6, support: d.lore.sheet(Math.max(0, d.tradition(t.year)), t.year, rng, true) });
    },
  },
  slaves: {
    w: (x) => (x.h.wealth > 0.4 ? 1.3 : 0),
    tell: (x, rng) => {
      const { h, d } = x;
      const t = x.moment(rng, 1);
      const head = master(h, t.year);
      if (!alive(h.slave, t.year, 12)) return;
      const seller = x.extra('dealer', { sex: 'm', born: t.year - 40, trade: 'merchant' });
      const what: NP = c(h.slave.sex === 'f' ? 'slave-woman' : 'slave', { def: false, appos: [named(h.slave)] });
      x.deed(t, head, (p, s) => sale(p, s, seller, head, { what, id: 'slave', who: h.slave, worth: s.eco.worth(h.slave.sex === 'f' ? 'slave-woman' : 'slave', s.year) }, x.witnesses(rng.fork('w'), t.year, [head])), { goods: ['slave'] });
      const u = later(d, t, rng.between(200, 3000));
      if (rng.chance(0.4)) {
        const friend = x.extra('fellow', { sex: 'm', born: t.year - 36, trade: 'merchant', ...(x.abroad === undefined ? {} : { town: x.abroad }) });
        x.letter(u, head, (pen) => runaway(pen, { to: friend, slave: h.slave, reward: rng.fork('reward').between(1, 4), from: nm({ t: 'people', id: h.slave.comm }) }), { to: friend });
      } else if (alive(h.slave, u.year)) x.deed(u, head, (p, s) => release(p, s, head, h.slave, x.witnesses(rng.fork('w3'), u.year, [head])));
    },
  },
  partnership: {
    w: (x) => (trade('merchant', 'sailor')(x) && x.abroad !== undefined ? 2 : 0),
    tell: (x, rng) => {
      const { h, d } = x;
      const t = x.moment(rng, 0, h.head.died);
      const other = rng.pick(friends(h, t.year).filter((w) => w.sex === 'm').concat(rivalOf(h, t.year)));
      const { into } = d.eco.wares(t.year);
      const good = into.length > 0 ? rng.pick(into) : 'wool';
      x.deed(t, h.head, (p, s) => partnership(p, s, { a: h.head, b: other, each: rng.fork('each').between(8, 60), town: nm({ t: 'settlement', id: x.abroad! }), good }, x.witnesses(rng.fork('w'), t.year, [h.head, other])), { goods: [good as Good] });
    },
  },
  apprentice: {
    w: (x) => (trade('weaver', 'smith', 'potter', 'carpenter', 'baker', 'brewer', 'physician')(x) ? 1.6 : 0.2),
    tell: (x, rng) => {
      const { h } = x;
      const t = x.moment(rng, 0, h.head.died);
      const parent = rng.pick(friends(h, t.year).concat(rivalOf(h, t.year)));
      const child = x.extra('pupil', { sex: rng.chance(0.7) ? 'm' : 'f', born: t.year - 11 });
      x.deed(t, parent, (p, s) => apprentice(p, s, { parent, child, master: h.head, craft: 'craft', years: rng.fork('years').between(2, 6) }, x.witnesses(rng.fork('w'), t.year, [parent])));
    },
  },
  tavern: {
    w: (x) => (trade('brewer', 'baker')(x) ? 6 : 0),
    tell: (x, rng) => {
      const { h } = x;
      for (let k = rng.between(2, 4); k > 0; k--) {
        const t = x.moment(rng.fork('t', k), 0, h.head.died);
        x.paper('receipt', t, h.head, (p, s) => tab(p, s, h, rng.fork('tab', k)), { place: 'workshop' });
      }
    },
  },
  building: {
    w: () => 0.7,
    tell: (x, rng) => {
      const t = x.moment(rng);
      x.paper('receipt', t, master(x.h, t.year), (p, s) => expenses(p, s, x.h, rng.fork('e')));
    },
  },
};

/** Beer on credit. */
function tab(p: Page, s: Scene, h: House, rng: Rng): void {
  const drink = h.trade === 'baker' ? 'bread' : 'beer';
  const guests = h.circle.filter((w) => alive(w, s.year, 16)).slice(0, rng.between(3, 6));
  p.title = drink === 'beer' ? 'Who owes the brewer' : 'Who owes the baker';
  p.line(c(drink), rng.chance(0.5) ? on(the('feast')) : on(c('month', { of: s.f.monthNP(s.year, s.day) })));
  let all = 0;
  guests.forEach((w, k) => {
    const n = rng.fork('n', k).between(1, 9);
    all += n;
    p.line(s.eco.amount(drink, n), to(called(w, k % 2 === 0 ? 'trade' : 'bare')));
    if (n > 6 && drink === 'beer') p.say(rng.fork('x', k).pick([did('sing', he(w)), did('break', he(w), some(1, 'cup')), did('go', he(w), to(the('house')), without(of('sandal', he(w), { num: 'pl' }))), did('to-quarrel', he(w), along(the('wall')))]));
  });
  tally(p, s, (n) => s.eco.amount(drink, n), all);
  if (rng.chance(0.5)) p.say(rng.pick([has('pay', nobody), will('pay', they, on(the('harvest')))]));
}
const nobody = some('no', 'person');

/** What a roof costs. */
function expenses(p: Page, s: Scene, h: House, rng: Rng): void {
  p.title = 'What the house cost';
  p.line(the('price', { of: the('house') }));
  const parts: [NP, number][] = [[some(rng.between(4, 12), 'beam'), 8], [some(rng.between(6, 30) * 100, s.lore.knows(h.comm, 'brick', s.year) ? 'brick' : 'stone'), 4], [some(1, 'door'), 2], [s.eco.amount('reed', rng.between(10, 40)), 1], [c('wage', { of: thepl('worker'), def: true }), rng.between(3, 9)], [and(c('beer'), c('bread')), rng.between(2, 6)]];
  let all = 0;
  for (const [what, n] of parts) {
    all += n;
    p.line(what, price(s.eco.pay(n, s.year)));
  }
  if (s.eco.money(s.year) === 'silver') tally(p, s, (n) => s.eco.pay(n, s.year), all);
  p.say(rng.pick([is(the('roof'), 'crooked'), does('say', named(rivalOf(h, s.year)), that(is(it, 'small')))]));
}

/** Household things for a dowry or a chest. */
const things = (d: Desk, year: number, rng: Rng, n: number, wealth: number) => (s: Scene): NP[] => {
  const x = rng.fork('things');
  const pool: NP[] = [some(1, 'bed'), some(2, 'garment'), some(1, 'mirror'), some(x.between(2, 5), 'blanket'), some(1, 'quern'), some(1, 'comb'), some(1, 'cauldron'), some(x.between(1, 3), 'cup'), some(1, 'loom'), some(2, 'bracelet')];
  if (wealth > 0.5) pool.push(some(1, 'slave-woman'), s.eco.pay(8 + 20 * wealth, year), some(x.between(5, 20), 'sheep'), some(1, 'necklace', { of: c(d.eco.known('gold', year) ? 'gold' : 'silver') }));
  return x.sample(pool, n);
};

/** What changes hands: a house, a field, a beast, a boat. */
const ware = (x: Chest, year: number, rng: Rng) => (s: Scene): Ware => {
  const { h, d } = x;
  const roll = rng.fork('ware').float();
  const w = rng.fork('which');
  const beside = named(w.pick(friends(h, year).concat(rivalOf(h, year))));
  const make = (id: ConceptId, what: NP, k = 1): Ware => ({ id, what, worth: Math.max(1, s.eco.worth(id, year) * k * w.range(0.7, 1.4)) });
  if (roll < 0.3) return make('house', a('house', { rel: is(gap(), w.chance(0.5) ? at(of('side', of('house', beside))) : between(and(of('house', beside), the('street')))) }));
  if (roll < 0.62) {
    const acres = w.between(1, 12);
    return make('field', a('field', { of: some(acres, 'acre'), rel: is(gap(), w.pick([at(of('side', the('canal'))), between(and(of('field', beside), the('road'))), under(the('hill'))])) }), acres / 2);
  }
  if (roll < 0.8) {
    const beast = w.pick(d.eco.beasts(year));
    return make(beast, a(beast, { adj: [w.pick(['white', 'black', 'red', 'spotted', 'young'])] }));
  }
  if (roll < 0.88 && d.lore.planet.coastal[d.lore.cell(h.town)] === 1) return make('boat', a('boat'));
  return make('garden', a('garden', { rel: does('have', gap(), some(w.between(3, 14), 'tree')) }));
};

function warYears(x: Chest): Extract<HEvent, { t: 'war' }>[] {
  const { ch } = x.d.lore;
  const p = ch.stateOf(x.h.town, x.h.from);
  return p < 0 ? [] : ch.eventsOfState(p).filter((e): e is Extract<HEvent, { t: 'war' }> => e.t === 'war' && e.year >= x.h.from && e.year <= x.h.to);
}

/** What comes over a house from outside, whatever its own plans were. */
function fate(x: Chest): void {
  const { h, d } = x;
  const { ch } = d.lore;
  const relative = (id: string, year: number): Small => x.extra(id, { sex: 'm', born: year - 35, ...(x.abroad === undefined ? {} : { town: x.abroad }) });
  let hungry: EventId | undefined;
  for (let year = h.from; year <= h.to; year++) {
    const dearth = d.eco.dearth(year);
    if (dearth > 0.3 && hungry === undefined && x.rng.fork('hunger', year).chance(0.35)) {
      const cell = d.lore.cell(h.town);
      const famine = ch.eventsBetween(year - 1, year).find((e): e is Extract<HEvent, { t: 'famine' }> => e.t === 'famine' && (e.cells.includes(cell) || e.cells.some((q, i) => i % 7 === 0 && ch.km(q, cell) < 160)));
      hungry = famine?.id ?? -1;
      const day = x.rng.fork('hungerday', year).int(d.lore.yearDays);
      if (!famine || famine.year < year || d.lore.dayOf(famine) <= day)
        x.letter({ year, day }, master(h, year), (pen) => hunger(pen, { to: relative('uncle', year), price: prices(pen.s), ...(famine ? { famine } : {}) }), { events: famine ? [famine.id] : [] });
    }
  }
  for (const e of ch.eventsOfTown(h.town)) {
    if (e.year < h.from || e.year > h.to) continue;
    if (e.t === 'plague' && x.rng.fork('plague', e.id).chance(0.5)) {
      const to = x.abroad === undefined ? h.brother : relative('uncle', e.year);
      x.letter(later(d, { year: e.year, day: d.lore.dayOf(e) }, x.rng.fork('pd', e.id).between(10, 60)), master(h, e.year), (pen) => warning(pen, { to, as: 'brother', plague: e }), { to, events: [e.id] });
    }
  }
}

export function households(d: Desk): void {
  for (const h of d.folk.houses(d.town)) {
    const x = new Chest(d, h);
    const rng = x.rng.fork('stories');
    const n = Math.min(7, 1 + rng.poisson(0.9 + h.wealth * 1.4 + (h.to - h.from) / 45));
    let left = Object.keys(STORIES);
    for (let k = 0; k < n; k++) {
      const id = rng.fork('pick', k).pickWeighted(left, (q) => STORIES[q]!.w(x));
      if (id === undefined) break;
      left = left.filter((q) => q !== id);
      STORIES[id]!.tell(x, x.rng.fork(id));
    }
    fate(x);
  }
}
