/**
 * People with names. Only those who rule, fight over ruling, found, invent or preach get a record; the children of
 * rulers are planned as light notes (`Kid`) and become persons when something happens to them.
 */
import { clamp01, dexp, type Rng } from '../kernel/index.ts';
import { godsOf } from './faith.ts';
import { epithet, namePerson } from './naming.ts';
import type { CommId, ConceptId, Person, PersonId, PersonRole, PolityId, SettlementId, Traits } from './types.ts';
import type { Kid, Life, World } from './world.ts';

const OLDEST = 98;
/** Chance of dying at each age, for people who have survived childhood. */
const HAZARD = (() => {
  const h = new Float64Array(OLDEST + 1);
  for (let a = 0; a <= OLDEST; a++) h[a] = 0.0065 + 0.00042 * dexp(0.084 * a);
  return h;
})();

/** Age at death of somebody who is alive at `age`. */
export function lifespan(rng: Rng, age: number): number {
  let left = rng.exponential(1);
  for (let a = Math.max(0, age); a < OLDEST; a++) {
    left -= HAZARD[a]!;
    if (left <= 0) return a;
  }
  return OLDEST;
}

export interface Birth {
  sex: 'f' | 'm';
  born: number;
  comm: CommId;
  father?: PersonId;
  mother?: PersonId;
  /** Year of natural death, when it is already settled. */
  span?: number;
  realm?: PolityId;
  /** Leanings the circumstances demand: a usurper is martial, a prophet pious. */
  lean?: Partial<Traits>;
  forebears?: PersonId[];
  /** Brothers and sisters, whose names are taken. */
  siblings?: PersonId[];
}

export function bear(w: World, b: Birth): PersonId {
  const id = w.persons.length;
  const rng = w.rng.fork('person', id);
  const father = b.father ?? -1;
  const mother = b.mother ?? -1;
  const from = (k: keyof Traits): number => {
    const own = clamp01(rng.gauss(0.48, 0.24));
    const f = father >= 0 ? w.persons[father]!.traits[k] : own;
    const m = mother >= 0 ? w.persons[mother]!.traits[k] : own;
    const v = 0.6 * own + 0.25 * f + 0.15 * m;
    const lean = b.lean?.[k];
    return Math.round(100 * clamp01(lean === undefined ? v : 0.4 * v + 0.6 * lean)) / 100;
  };
  const traits: Traits = { martial: from('martial'), pious: from('pious'), builder: from('builder'), just: from('just'), vain: from('vain'), learned: from('learned') };
  const rec: Person = {
    id,
    sex: b.sex,
    born: b.born,
    died: -1,
    father,
    mother,
    spouses: [],
    comm: b.comm,
    name: namePerson(w, { comm: b.comm, sex: b.sex, born: b.born, father, ...(b.forebears ? { forebears: b.forebears } : {}), ...(b.siblings ? { siblings: b.siblings } : {}), gods: godsOf(w, b.comm) }, rng.fork('name')),
    roles: [],
    traits,
  };
  w.persons.push(rec);
  w.lives.push({
    rec,
    span: b.span ?? b.born + lifespan(rng.fork('span'), w.year - b.born),
    alive: true,
    realm: b.realm ?? -1,
    kids: [],
    throne: -1,
    settled: false,
    deeds: { won: 0, lost: 0, taken: 0, burned: 0, built: 0, laws: 0 },
  });
  return id;
}

/** Make a person of a ruler's child. */
export function raise(w: World, parent: PersonId, kid: Kid): PersonId {
  if (kid.id >= 0) return kid.id;
  const p = w.life(parent);
  const father = p.rec.sex === 'm' ? parent : kid.other;
  const mother = p.rec.sex === 'm' ? kid.other : parent;
  const forebears: PersonId[] = [];
  if (kid.sex === 'm') {
    const grandfather = father >= 0 ? w.persons[father]!.father : -1;
    if (grandfather >= 0) {
      forebears.push(grandfather);
      const great = w.persons[grandfather]!.father;
      if (great >= 0) forebears.push(great);
    }
  } else if (mother >= 0 && w.persons[mother]!.mother >= 0) forebears.push(w.persons[mother]!.mother);
  kid.id = bear(w, { sex: kid.sex, born: kid.born, comm: p.rec.comm, father, mother, span: kid.dies, realm: p.realm, forebears, siblings: p.kids.filter((k) => k.id >= 0).map((k) => k.id) });
  return kid.id;
}

export function hold(w: World, id: PersonId, role: PersonRole, at: SettlementId | -1, polity: PolityId | -1, from = w.year): void {
  w.persons[id]!.roles.push({ from, to: -1, role, at, polity });
}

/** End a role (or, without `role`, every role) this year. */
export function lay(w: World, id: PersonId, role?: PersonRole, year = w.year): void {
  for (const r of w.persons[id]!.roles) if (r.to < 0 && (!role || r.role === role)) r.to = Math.max(r.from, year);
}

/** Year of death as far as it is settled: the real one, or the one that nature has in mind. */
export const deathOf = (w: World, id: PersonId): number => (w.life(id).alive ? w.life(id).span : w.persons[id]!.died);

export function die(w: World, id: PersonId): void {
  const l = w.life(id);
  if (!l.alive) return;
  l.alive = false;
  l.rec.died = w.year;
  lay(w, id);
  // Children who would have been born later never are.
  l.kids = l.kids.filter((k) => k.born <= w.year);
  for (const s of l.rec.spouses) w.life(s).kids = w.life(s).kids.filter((k) => k.other !== id || k.born <= w.year);
}

/** A stranger of the right age, without recorded parents. */
export function newcomer(w: World, comm: CommId, sex: 'f' | 'm', age: number, realm: PolityId, lean?: Partial<Traits>): PersonId {
  return bear(w, { sex, born: w.year - age, comm, realm, ...(lean ? { lean } : {}) });
}

/** Marry two living people. */
export function wed(w: World, a: PersonId, b: PersonId): void {
  if (!w.persons[a]!.spouses.includes(b)) w.persons[a]!.spouses.push(b);
  if (!w.persons[b]!.spouses.includes(a)) w.persons[b]!.spouses.push(a);
}

/**
 * Work out the household of somebody who has come to rule: which children live past infancy, and, with probability
 * `named`, a consort who is known by name. Years may lie in the past or the future; nothing about it is known to others
 * until it happens.
 */
export function settleHousehold(w: World, id: PersonId, named: number): void {
  const l = w.life(id);
  if (l.settled) return;
  l.settled = true;
  const p = l.rec;
  const rng = w.rng.fork('household', id);
  if (rng.chance(0.05)) return;
  const married = p.born + (p.sex === 'm' ? rng.between(17, 27) : rng.between(15, 21));
  let spouse: PersonId = p.spouses[0] ?? -1;
  if (spouse < 0 && married <= w.year && rng.chance(named)) {
    const age = p.sex === 'm' ? rng.between(15, 20) : rng.between(18, 30);
    const born = married - age;
    // Somebody must be alive now to be presented as consort; earlier wives are forgotten.
    spouse = bear(w, { sex: p.sex === 'm' ? 'f' : 'm', born, comm: p.comm, realm: l.realm });
    wed(w, id, spouse);
  }
  bringUp(w, id, spouse, Math.max(married, spouse >= 0 ? w.persons[spouse]!.born + 15 : married), rng);
}

/** Children of a couple from `start` on, as long as both live and nature allows. */
export function bringUp(w: World, id: PersonId, spouse: PersonId, start: number, rng: Rng): void {
  const l = w.life(id);
  const p = l.rec;
  const wife = p.sex === 'f' ? p : spouse >= 0 ? w.persons[spouse]! : undefined;
  // A man whose wives nobody named had more than one, together or one after the other.
  const end = Math.min(l.span, spouse >= 0 ? deathOf(w, spouse) : 9999, wife ? wife.born + rng.between(34, 42) : 9999, p.sex === 'm' ? p.born + 60 : 9999);
  for (let year = start + rng.between(1, 3); year < end; year += rng.between(2, 5)) {
    if (!rng.chance(0.62)) continue;
    const span = year + lifespan(rng.fork('kid', year), rng.chance(0.85) ? 14 : 4);
    l.kids.push({ sex: rng.chance(0.5) ? 'm' : 'f', born: year, dies: span, other: spouse, id: -1 });
  }
  l.kids.sort((a, b) => a.born - b.born);
}

/** The mother of a ruler's child. If nobody ever wrote her name down, this is the moment she steps out of the crowd. */
export function motherOf(w: World, child: PersonId): PersonId {
  const c = w.persons[child]!;
  if (c.mother >= 0 || c.father < 0) return c.mother;
  const rng = w.rng.fork('mother', child);
  const l = w.life(c.father);
  const born = c.born - rng.between(17, 30);
  const id = bear(w, { sex: 'f', born, comm: l.rec.comm, realm: l.realm });
  wed(w, c.father, id);
  for (const k of l.kids) {
    if (k.other >= 0 || k.born - born < 16 || k.born - born > 42) continue;
    k.other = id;
    if (k.id >= 0) w.persons[k.id]!.mother = id;
  }
  c.mother = id;
  return id;
}

/** Whether a child of a ruler is free to take what is offered: not on another throne already. */
export const unthroned = (w: World, k: Kid): boolean => k.id < 0 || w.life(k.id).throne < 0;

/** Children alive now, eldest first. */
export function childrenOf(w: World, id: PersonId): Kid[] {
  return w.life(id).kids.filter((k) => k.born <= w.year && (k.id >= 0 ? w.living(k.id) : k.dies > w.year));
}

/** Living brothers and sisters by the recorded father (or mother), eldest first. */
export function siblingsOf(w: World, id: PersonId): { kid: Kid; parent: PersonId }[] {
  const p = w.persons[id]!;
  const parent = p.father >= 0 && w.life(p.father).settled ? p.father : p.mother >= 0 && w.life(p.mother).settled ? p.mother : -1;
  if (parent < 0) return [];
  return w
    .life(parent)
    .kids.filter((k) => k.id !== id && k.born <= w.year && (k.id >= 0 ? w.living(k.id) : k.dies > w.year))
    .map((kid) => ({ kid, parent }));
}

/** What people call a ruler once the reign can be judged. */
export function earnName(w: World, id: PersonId, years: number, came: number): void {
  const l = w.life(id);
  const { deeds, rec } = l;
  if (rec.epithet) return;
  const t = rec.traits;
  let e: ConceptId[] | undefined;
  if (deeds.taken >= 6 && years > 12) e = epithet('great');
  else if (deeds.burned >= 3) e = epithet('burner');
  else if (deeds.taken >= 3) e = epithet('conqueror');
  else if (deeds.laws > 0) e = epithet('lawgiver');
  else if (deeds.lost >= 3) e = epithet('unlucky');
  else if (deeds.built >= 4) e = epithet('builder');
  else if (years >= 42) e = epithet('old');
  else if (came < 13 && years > 8) e = epithet('child');
  else if (years > 14 && t.learned > 0.78) e = epithet('learned');
  else if (years > 14 && t.just > 0.78) e = epithet('just');
  else if (years > 10 && t.just < 0.18 && t.martial > 0.55) e = epithet('cruel');
  else if (years > 14 && t.pious > 0.8) e = epithet('pious');
  if (e) rec.epithet = e;
}

export const isAdult = (w: World, k: Kid): boolean => w.year - k.born >= 16;
export type { Life };
