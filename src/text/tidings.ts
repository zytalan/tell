/**
 * Events in words: what somebody would say who took part, or heard of it. The first clause says the thing itself and can
 * stand by itself or after "the year in which"; those after it go on about it.
 */
import type { Rng } from '../kernel/index.ts';
import type { Good, HEvent, PersonId, PolityId, SettlementId, WarCause, Work } from '../history/types.ts';
import type { Landmark } from '../planet/types.ts';
import type { Lore } from './lore.ts';
import type { Clause, ConceptId, NP, Named } from './say.ts';
import { I, a, against, and, as, at, before, by, c, did, during, for_, from, got, he, it, my, named, nm, not, of, our, over, pl, r, rel, some, the, thepl, they, this1, to, was, we } from './say.ts';

/** From where something is seen. */
export interface Eye {
  /** The person who says "I". */
  me?: PersonId;
  /** The one the text is about: "he", without saying who. */
  him?: PersonId;
  /** The state whose doings are "ours". */
  ours?: PolityId;
  /** The town in which this is written: "this town". */
  here?: SettlementId;
  /** Number given for the dead or the captives, where it differs from what was the case. */
  count?: number;
  rng: Rng;
}

export const townName = (t: SettlementId, eye?: Eye): NP => (eye && eye.here === t && eye.rng.chance(0.35) ? this1('town') : nm({ t: 'settlement', id: t }));
export const stateName = (p: PolityId): NP => nm({ t: 'polity', id: p });
export const men = (p: PolityId): NP => pl('man', { of: stateName(p), def: true });

/** The ruler of a state in a year, or its people if it had none. */
export function chief(lore: Lore, p: PolityId, year: number, eye: Eye): NP {
  const x = lore.ch.reignAt(p, year);
  return x ? person(lore, x.person, eye) : men(p);
}
const person = (lore: Lore, id: PersonId, eye: Eye): NP => (id === eye.me ? I : id === eye.him ? he(lore.great(id)) : named(lore.great(id)));
/** Taken up again after `chief`. */
export function again(lore: Lore, p: PolityId, year: number, eye: Eye): NP {
  const x = lore.ch.reignAt(p, year);
  return !x ? they : x.person === eye.me ? I : he(lore.great(x.person));
}

/** The part of the sun or moon that was covered, as people estimate it. */
export function covered(magnitude: number, disc: NP): NP {
  if (magnitude > 0.97) return disc;
  if (magnitude > 0.7) return c('fourth-part', { count: 3, of: disc });
  if (magnitude > 0.58) return c('third-part', { count: 2, of: disc });
  if (magnitude > 0.42) return { ...disc, count: 'half' };
  return a(magnitude > 0.29 ? 'third-part' : 'fourth-part', { of: disc });
}

/** "Darkness covered the sun": what was seen, as exactly as eyes can. */
export function dark(kind: 'solar' | 'lunar', magnitude: number): Clause {
  return did('cover', magnitude > 0.97 ? c('darkness') : a('shadow'), covered(magnitude, the(kind === 'solar' ? 'sun' : 'moon')));
}

/** The reason an attacker gives. */
export function grievance(why: WarCause, enemy: NP, me: NP = I): Clause {
  switch (why) {
    case 'land':
      return did('take', enemy, our('field', { num: 'pl' }));
    case 'trade':
      return did('close', enemy, the('road'));
    case 'succession':
      return did('want', enemy, of('throne', me));
    case 'insult':
      return did('mock', enemy, of('messenger', me));
    case 'rebellion':
      return did('to-rebel', enemy);
    case 'tribute':
      return did('bring', enemy, some('no', 'tribute'));
    case 'faith':
      return did('mock', enemy, our('god', { num: 'pl' }));
    case 'hunger':
      return did('find', we, some('no', 'bread'));
    case 'glory':
      return did('forget', enemy, of('name', me));
  }
}

/** What happened, from the point of view of `eye`; undefined for things nobody would write about. */
export function tale(lore: Lore, e: HEvent, eye: Eye): [Clause, ...Clause[]] | undefined {
  const { rng } = eye;
  const y = e.year;
  const town = (t: SettlementId): NP => townName(t, eye);
  switch (e.t) {
    case 'war':
      return [did('march', chief(lore, e.attacker, y, eye), against(eye.ours === e.defender ? we : stateName(e.defender)))];
    case 'battle': {
      const lost = eye.ours === e.loser;
      const where = before(town(e.near));
      const dead = eye.count ?? e.dead;
      const first = lost ? did('defeat', men(e.winner), we, where) : did('defeat', chief(lore, e.winner, y, eye), the('army', { of: stateName(e.loser) }), where);
      if (dead < 20) return [first];
      return [first, lost ? did('fall', some(dead, 'man', { of: we })) : did('kill', again(lore, e.winner, y, eye), some(dead, 'man'))];
    }
    case 'siege':
      return [did('besiege', chief(lore, e.by, y, eye), town(e.settlement), during(some(Math.max(1, e.months), 'month'))), e.taken ? did('take', again(lore, e.by, y, eye), the('town')) : did('open', it, not, the('gate'))];
    case 'sack': {
      const w = e.by >= 0 ? chief(lore, e.by, y, eye) : pl('stranger');
      if (e.burned) return [did('burn-down', w, town(e.settlement))];
      const who = e.by >= 0 ? again(lore, e.by, y, eye) : they;
      return [did('plunder', w, town(e.settlement)), did('carry', who, of('silver', it), to(of('house', who)))];
    }
    case 'raid':
      return [did('attack', nm({ t: 'people', id: e.by }), town(e.settlement)), did('take', they, thepl(rng.pick(['sheep', 'woman', 'ox'])))];
    case 'conquest':
      return [did('take', chief(lore, e.by, y, eye), town(e.settlement))];
    case 'treaty': {
      const p = chief(lore, e.a, y, eye);
      const q = chief(lore, e.b, y, eye);
      return [did('make', q === I ? and(I, p) : and(p, q), c('peace'))];
    }
    case 'tribute': {
      const g = e.goods[0]!;
      return [did('bring', men(e.from), giftSize(g.good, g.amount), r(chief(lore, e.to, y, eye)), as(c('tribute')))];
    }
    case 'rebellion':
      return [did('to-rebel', e.leader >= 0 ? and(town(e.settlement), named(lore.great(e.leader))) : town(e.settlement), against(chief(lore, e.polity, y, eye)))];
    case 'deportation':
      return [did('to-lead', chief(lore, e.by, y, eye), some(eye.count ?? e.people, 'person', { num: 'pl' }), from(town(e.from)), to(town(e.to)))];
    case 'building': {
      const w = lore.ch.town(e.settlement).works.find((x) => x.id === e.work);
      const what = work(lore, e.what, w?.deity, town(e.settlement));
      return [e.by >= 0 ? did(e.again ? 'repair' : 'build', person(lore, e.by, eye), what) : got(e.again ? 'repair' : 'build', what)];
    }
    case 'founding':
      return [e.person >= 0 ? did('build', person(lore, e.person, eye), town(e.settlement)) : got('build', town(e.settlement), by(nm({ t: 'people', id: e.by })))];
    case 'abandonment':
      return [did('leave', the('people'), town(e.settlement))];
    case 'state':
      return [e.person >= 0 ? did('become', person(lore, e.person, eye), as(c('king')), at(town(e.settlement))) : did('choose', town(e.settlement), a('king'))];
    case 'state-end':
      return [did('fall', of('throne', stateName(e.polity)))];
    case 'accession':
      return [e.how === 'usurped' ? did('seize', person(lore, e.person, eye), the('throne', { of: stateName(e.polity) })) : did('become', person(lore, e.person, eye), as(crown(lore, e.person, { of: stateName(e.polity) })))];
    case 'death': {
      const x = person(lore, e.person, eye);
      return [e.how === 'killed' || e.how === 'assassinated' ? got('kill', x) : did(e.how === 'battle' ? 'fall' : 'die', x)];
    }
    case 'marriage': {
      // Whose daughter goes to whom is the whole point: "I gave my daughter Tamar to Orun, king of Nemet".
      const [his, hers] = e.between;
      const abroad = (id: PersonId, polity: PolityId): NP => named(lore.great(id), lore.ch.reignAt(polity, y)?.person === id ? { appos: [crown(lore, id, { of: stateName(polity) })] } : {});
      if (eye.ours === hers && his !== hers && eye.me !== e.b) {
        const parent = lore.h.persons[e.b]!.father;
        const girl = parent >= 0 && parent === eye.me ? my('daughter', { appos: [named(lore.great(e.b))] }) : named(lore.great(e.b));
        return [did('give', chief(lore, hers, y, eye), girl, r(abroad(e.a, his)))];
      }
      return [did('marry', person(lore, e.a, eye), named(lore.great(e.b), his === hers ? {} : { appos: [c('daughter', { of: c('king', { of: stateName(hers), def: true }) })] }))];
    }
    case 'cult':
      return [did('come', named(lore.god(e.deity)), to(town(e.settlement)))];
    case 'erasure':
      return [did('erase', person(lore, e.by, eye), of('name', person(lore, e.of, eye)))];
    case 'reform': {
      const x = person(lore, e.person, eye);
      const land = e.polity === eye.ours ? the('land') : stateName(e.polity);
      const deed = {
        law: did('give', x, pl('law'), r(land)),
        weights: did('make', x, pl('weight', { adj: ['new'] }), for_(land)),
        calendar: did('give', x, pl('name', { adj: ['new'] }), r(thepl('month'))),
        writing: did('teach', x, pl('sign', { adj: ['new'] }), r(thepl('scribe'))),
        cult: did('give', x, pl('offering', { adj: ['new'] }), r(thepl('god'))),
      };
      return [deed[e.what]];
    }
    case 'famine': {
      const why = { drought: did('fall', some('no', 'rain')), flood: did('take', the('water'), the('harvest')), locusts: did('eat', pl('locust'), the('harvest')), eruption: did('cover', c('ash'), thepl('field')), war: did('burn', thepl('field')) };
      return [why[e.because], was(c('famine'), at(the('land')))];
    }
    case 'plague':
      return [did('come', c('plague'), to(town(eye.here !== undefined && e.settlements.includes(eye.here) ? eye.here : e.origin))), did('die', some(e.severity > 0.12 ? 'many' : 'few', 'person', { num: 'pl' }))];
    case 'flood':
      return [did('rise', the('river'), over(of('bank', it, { num: 'pl', def: true }))), did('take', it, pl('house', { count: 'many' }))];
    case 'quake':
      return [did('shake', the('earth')), did('fall', e.settlements.length > 0 ? thepl('wall', { of: town(e.settlements[0]!) }) : pl('stone'))];
    case 'eruption':
      return [did('burn', the('mountain')), did('fall', c('ash'), during(some(3, 'day')))];
    case 'eclipse':
      return [dark(e.kind, e.magnitude)];
    case 'comet':
      return [did('appear', a('comet'), at(the('sky')))];
    case 'newstar':
      return [did('appear', a('star', { adj: ['new'] }), at(the('sky')))];
    case 'migration':
      return [did('leave', nm({ t: 'people', id: e.comm }), of('land', they))];
    default:
      return undefined;
  }
}

const FEATURE: Partial<Record<Landmark['kind'], ConceptId>> = { range: 'mountain', peak: 'mountain' };
/** "the river Tamur" */
export const feature = (l: Landmark): NP => the(FEATURE[l.kind] ?? l.kind, { appos: [nm({ t: 'landmark', id: l.id })] });

/** The number under which history knows one of the great. */
export const idOf = (w: Named): PersonId => (w.ref as { id: PersonId }).id;

/** King or queen. */
export const crown = (lore: Lore, id: PersonId, x: Partial<NP> = {}): NP => c(lore.h.persons[id]!.sex === 'f' ? 'queen' : 'king', x);

const GIFT_UNIT: Partial<Record<Good, ConceptId>> = {
  gold: 'pound', silver: 'pound', copper: 'ingot', tin: 'ingot', bronze: 'ingot', iron: 'ingot', lead: 'ingot', ivory: 'pound', timber: 'load', cloth: 'piece', wool: 'bundle', grain: 'sack', fish: 'basket', salt: 'sack', honey: 'jar', spice: 'pound', wine: 'jar', oil: 'jar',
  incense: 'pound', dye: 'pound', glass: 'pound', papyrus: 'bundle', lapis: 'pound', turquoise: 'pound', carnelian: 'pound', jade: 'pound', amber: 'pound', obsidian: 'basket', flint: 'basket', bitumen: 'jar', cinnabar: 'pound', ochre: 'sack', malachite: 'pound', orpiment: 'pound', sulphur: 'pound', marble: 'load', alabaster: 'load',
};
/** So much of a good, in the measures of courts: "70 pounds of ivory". */
export function giftSize(good: Good, amount: number): NP {
  const unit = GIFT_UNIT[good];
  const n = Math.max(1, Math.round(amount));
  return unit ? c(good, { count: n, unit }) : some(n, good);
}

/** A good as such: "gold", "horses". */
export const stuff = (good: Good): NP => (GIFT_UNIT[good] ? c(good) : pl(good));
/** "many pounds of gold", "few horses" */
export const lots = (good: Good, count: 'many' | 'few' = 'many'): NP => (GIFT_UNIT[good] ? c(good, { count, unit: GIFT_UNIT[good]! }) : pl(good, { count }));

/** "the temple of Hadad" */
export function work(lore: Lore, what: Work['kind'], deity: number | undefined, town: NP): NP {
  if (what === 'temple' && deity !== undefined) return the('temple', { of: named(lore.god(deity)) });
  if (what === 'tomb' || what === 'stela') return a(what);
  return the(what, { of: town });
}

/** "the year in which Orun took Nemet" */
export const yearWhen = (x: Clause): NP => the('year', rel({ ...x, obl: [...(x.obl ?? []), { role: 'in-time', np: { t: 'np', head: { t: 'gap' } } }] }));
