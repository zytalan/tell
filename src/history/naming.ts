/**
 * Why things are called what they are called. This file never invents a word; it only picks a motive that is true of the
 * thing at the moment it is named. The tongue stage makes the word.
 */
import type { Rng } from '../kernel/index.ts';
import { BIOMES, type Landmark, type LandmarkKind } from '../planet/types.ts';
import type { CommId, ConceptId, DeityId, Domain, Good, NameMotive, NameSeed, PersonId, PolityId, SettlementId } from './types.ts';
import type { Folk, World } from './world.ts';

/** Common noun for each kind of landmark. */
const HEAD: Record<LandmarkKind, ConceptId[]> = {
  river: ['river', 'water'],
  lake: ['lake', 'water'],
  range: ['mountain', 'hill'],
  peak: ['mountain', 'stone'],
  volcano: ['mountain'],
  desert: ['sand', 'desert'],
  plain: ['plain', 'field'],
  plateau: ['plain', 'mountain'],
  forest: ['forest', 'tree'],
  marsh: ['marsh', 'reed'],
  sea: ['sea', 'water'],
  gulf: ['sea', 'mouth'],
  strait: ['water', 'mouth'],
  island: ['island'],
  cape: ['head', 'stone'],
  valley: ['valley'],
};

const PEOPLE_PLAIN: ConceptId[][] = [['person'], ['speak', 'person'], ['true', 'person'], ['free', 'person'], ['person'], ['brother'], ['first', 'person'], ['speak', 'good']];
const PEOPLE_BEAST: ConceptId[] = ['wolf', 'bear', 'eagle', 'horse', 'deer', 'snake', 'bull', 'crow', 'dog', 'lion'];
const PEOPLE_BY_WAY: Record<Folk['way'], ConceptId[][]> = {
  forager: [['bow', 'person'], ['walk', 'person'], ['forest', 'person']],
  farmer: [['field', 'person'], ['earth', 'person'], ['grain', 'person'], ['house', 'person']],
  herder: [['horse', 'person'], ['cow', 'person'], ['tent', 'person'], ['spear', 'person']],
  fisher: [['boat', 'person'], ['sea', 'person'], ['fish', 'person'], ['salt', 'person']],
};

const MEN: ConceptId[][] = [
  ['wolf'], ['lion'], ['bear'], ['eagle'], ['bull'], ['horse'], ['crow'], ['spear'], ['sword'], ['shield'], ['bow'], ['stone'], ['iron'], ['bright'],
  ['strong'], ['swift'], ['red'], ['black'], ['white'], ['tall'], ['wise'], ['brave'], ['first'], ['third'], ['storm'], ['fire'], ['thunder'], ['tree'],
  ['bright', 'spear'], ['strong', 'hand'], ['long', 'life'], ['good', 'name'], ['horse', 'friend'], ['wolf', 'spear'], ['big', 'stone'], ['guard', 'house'],
  ['winter', 'child'], ['good', 'king'], ['true', 'word'], ['red', 'beard'], ['dawn', 'star'], ['land', 'lord'], ['strong', 'name'], ['night', 'child'],
];
const WOMEN: ConceptId[][] = [
  ['flower'], ['dawn'], ['star'], ['moon'], ['honey'], ['deer'], ['gold'], ['joy'], ['gift'], ['river'], ['rain'], ['song'], ['peace'], ['beloved'], ['sweet'],
  ['bright'], ['good'], ['beautiful'], ['white'], ['dove'], ['wise'], ['first'], ['second'], ['spring'], ['milk'], ['silver'], ['bright', 'eye'], ['white', 'hand'],
  ['good', 'gift'], ['morning', 'star'], ['house', 'joy'], ['sweet', 'water'], ['long', 'hair'], ['summer', 'child'], ['good', 'mother'], ['gold', 'flower'],
];
/** What a god does or is for the bearer of a name. */
const GOD_AND: ConceptId[] = ['give', 'protect', 'love', 'hear', 'servant', 'gift', 'strong', 'light', 'friend', 'know', 'king', 'live', 'great', 'father', 'shield', 'joy', 'hand', 'call'];
const THRONE: ConceptId[] = ['strong', 'love', 'choose', 'son', 'great', 'king', 'live', 'light', 'servant'];

const DIVINE: Record<Domain, ConceptId[][]> = {
  sky: [['sky', 'father'], ['sky'], ['high', 'lord'], ['bright', 'sky']],
  storm: [['thunder'], ['strike'], ['storm', 'bull'], ['loud']],
  sun: [['sun'], ['see', 'all'], ['light', 'lord'], ['burn']],
  moon: [['moon'], ['measure'], ['night', 'eye'], ['white', 'horn']],
  earth: [['earth', 'mother'], ['broad'], ['black', 'earth'], ['mother']],
  sea: [['salt', 'water'], ['deep'], ['sea', 'old'], ['shake', 'earth']],
  river: [['river', 'lord'], ['sweet', 'water'], ['flow'], ['reed', 'lady']],
  grain: [['grain', 'mother'], ['grow'], ['yellow'], ['seed']],
  herds: [['cow', 'lord'], ['shepherd'], ['horn'], ['guard', 'sheep']],
  love: [['evening', 'star'], ['love'], ['beautiful'], ['bride']],
  war: [['spear'], ['blood'], ['war', 'lady'], ['anger']],
  death: [['below', 'king'], ['dark'], ['door', 'guard'], ['take']],
  craft: [['make'], ['hammer'], ['wise', 'hand'], ['smith']],
  writing: [['scribe'], ['remember'], ['count'], ['true', 'word']],
  healing: [['heal'], ['good', 'hand'], ['life', 'lady'], ['snake']],
  fire: [['fire'], ['hearth'], ['burn'], ['red']],
  fate: [['spin'], ['share'], ['say'], ['three', 'sister']],
  hunt: [['bow'], ['wild', 'lady'], ['forest', 'lord'], ['deer']],
  trade: [['road', 'lord'], ['guide'], ['weigh'], ['walk']],
};
const SYMBOL: Record<Domain, ConceptId[]> = {
  sky: ['eagle', 'bull'],
  storm: ['bull', 'axe', 'goat'],
  sun: ['wheel', 'lion', 'eye'],
  moon: ['horn', 'boat', 'cow'],
  earth: ['snake', 'tree', 'mountain'],
  sea: ['fish', 'horse', 'shell'],
  river: ['reed', 'snake', 'jar'],
  grain: ['ear-of-grain', 'sickle', 'pig'],
  herds: ['ram', 'bull', 'staff'],
  love: ['dove', 'star', 'flower'],
  war: ['spear', 'lion', 'sword'],
  death: ['dog', 'owl', 'door'],
  craft: ['hammer', 'fire'],
  writing: ['reed', 'eye'],
  healing: ['dog', 'snake', 'staff'],
  fire: ['lamp', 'fire'],
  fate: ['thread', 'eye'],
  hunt: ['bow', 'deer'],
  trade: ['scales', 'boat', 'road'],
};

const MONTHS: ConceptId[][] = [
  ['sow'], ['plough'], ['rain'], ['flood'], ['lamb'], ['grass'], ['flower'], ['harvest'], ['thresh'], ['fruit'], ['wine'], ['leaf'], ['cold'], ['snow'], ['wolf'], ['storm'],
  ['fish'], ['dry'], ['heat'], ['wind'], ['hunger'], ['bird'], ['horse'], ['milk'], ['first'], ['dead'], ['fire'], ['wool'], ['ice'], ['seed'],
];

const NUMBERS: ConceptId[] = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Ores worth naming a place for. */
const METAL: Partial<Record<Good, ConceptId>> = { copper: 'copper', tin: 'tin', gold: 'gold', silver: 'silver', iron: 'iron', salt: 'salt', obsidian: 'black', marble: 'white' };

/** Every concept that a motive made here can contain, for the concept table to check itself against. */
export function namingConcepts(): ConceptId[] {
  const all = new Set<ConceptId>();
  const add = (xs: readonly (ConceptId | readonly ConceptId[])[]): void => {
    for (const x of xs) if (typeof x === 'string') all.add(x);
    else for (const y of x) all.add(y);
  };
  for (const v of Object.values(HEAD)) add(v);
  add(PEOPLE_PLAIN);
  add(PEOPLE_BEAST);
  for (const v of Object.values(PEOPLE_BY_WAY)) add(v);
  add(MEN);
  add(WOMEN);
  add(GOD_AND);
  add(THRONE);
  for (const v of Object.values(DIVINE)) add(v);
  for (const v of Object.values(SYMBOL)) add(v);
  add(MONTHS);
  add(NUMBERS);
  add(Object.values(METAL));
  add([...TOWN_HEADS, ...TOWN_MODS, ...EPITHETS.map((e) => e.name), ...REALM_HEADS, 'new', 'person', 'child', 'mouth', 'month']);
  return [...all].sort();
}

const TOWN_HEADS: ConceptId[] = ['town', 'fort', 'house', 'ford', 'hill', 'harbour', 'well', 'spring', 'mouth', 'market', 'gate', 'field', 'camp', 'mine', 'bridge'];
const TOWN_MODS: ConceptId[] = ['new', 'high', 'low', 'big', 'old', 'white', 'red', 'black', 'green', 'two', 'three', 'good', 'holy', 'broad', 'long'];
const REALM_HEADS: ConceptId[] = ['land', 'house', 'people'];

const seed = (by: CommId, year: number, motive: NameMotive): NameSeed => ({ by, year, motive });

/** The most telling landmark at a place, or undefined in featureless country. */
export function landmarkAt(w: World, li: number, kinds?: readonly LandmarkKind[]): Landmark | undefined {
  let best: Landmark | undefined;
  let score = 0;
  for (const id of w.geo.marks.get(li) ?? []) {
    const m = w.planet.landmarks[id]!;
    if (kinds && !kinds.includes(m.kind)) continue;
    const s = 0.2 + m.prominence + (m.kind === 'river' ? 0.4 : m.kind === 'peak' || m.kind === 'volcano' ? 0.3 : 0);
    if (s > score) {
      score = s;
      best = m;
    }
  }
  return best;
}

/** A name for a landmark given by people who see it for the first time. */
export function describeLandmark(m: Landmark, rng: Rng, by: CommId, year: number): NameSeed {
  // Rivers and mountains have been there longer than words; many of their names mean nothing to anybody.
  if (rng.chance(m.kind === 'river' || m.kind === 'range' ? 0.22 : 0.1)) return seed(by, year, { t: 'opaque' });
  const head = rng.pick(HEAD[m.kind]);
  if (m.traits.length === 0) return seed(by, year, { t: 'describe', concepts: [m.prominence > 0.5 ? 'big' : 'small', head] });
  const trait = rng.pick(m.traits);
  if (trait === head || rng.chance(0.2)) return seed(by, year, { t: 'describe', concepts: [trait] });
  return seed(by, year, { t: 'describe', concepts: [trait, head] });
}

export function namePeople(w: World, f: { id: CommId; way: Folk['way']; parent: CommId }, li: number, rng: Rng): NameSeed {
  const roll = rng.float();
  const m = landmarkAt(w, li);
  if (roll < 0.34 && m) return seed(f.id, w.year, { t: 'after', name: { t: 'landmark', id: m.id }, generic: 'person' });
  if (roll < 0.46 && f.parent >= 0) return seed(f.id, w.year, { t: 'transfer', of: { t: 'people', id: f.parent }, mod: rng.pick(['new', 'free', 'far', 'high', 'low']) });
  if (roll < 0.62) return seed(f.id, w.year, { t: 'describe', concepts: rng.pick(PEOPLE_BY_WAY[f.way]) });
  if (roll < 0.74) return seed(f.id, w.year, { t: 'describe', concepts: [rng.pick(PEOPLE_BEAST), 'person'] });
  if (roll < 0.8) return seed(f.id, w.year, { t: 'opaque' });
  return seed(f.id, w.year, { t: 'describe', concepts: rng.pick(PEOPLE_PLAIN) });
}

export interface TownNaming {
  by: CommId;
  li: number;
  mother?: SettlementId;
  founder?: PersonId;
  patron?: DeityId;
  /** Founded as a garrison, a mine, a port of call. */
  as?: 'fort' | 'mine' | 'harbour' | 'camp' | 'capital';
}

export function nameTown(w: World, t: TownNaming, rng: Rng): NameSeed {
  const { geo, planet } = w;
  const make = (motive: NameMotive): NameSeed => seed(t.by, w.year, motive);
  if (t.founder !== undefined && t.founder >= 0 && rng.chance(t.as === 'capital' ? 0.7 : 0.4))
    return make({ t: 'after', name: { t: 'person', id: t.founder }, generic: rng.pick(['town', 'fort', 'house']) });
  if (t.mother !== undefined && t.mother >= 0 && rng.chance(0.4)) return make({ t: 'transfer', of: { t: 'settlement', id: t.mother }, mod: rng.pick(['new', 'new', 'small', 'far']) });
  const ore = (geo.ore.get(t.li) ?? []).map((d) => METAL[d.mineral]).filter((x): x is ConceptId => x !== undefined);
  if (t.as === 'mine' || (ore.length > 0 && rng.chance(0.25))) return make({ t: 'describe', concepts: [ore.length > 0 ? rng.pick(ore) : 'stone', rng.pick(['hill', 'mine', 'town'])] });
  if (t.patron !== undefined && rng.chance(0.2)) return make({ t: 'after', name: { t: 'deity', id: t.patron }, generic: rng.pick(['house', 'town', 'gate']) });
  const c = geo.cell[t.li]!;
  const m = landmarkAt(w, t.li);
  const onRiver = geo.river[t.li]! > 0.05;
  const atSea = planet.coastal[c] === 1;
  if (m && rng.chance(0.3)) {
    if (m.kind === 'river' && atSea) return make({ t: 'after', name: { t: 'landmark', id: m.id }, generic: 'mouth' });
    return make({ t: 'after', name: { t: 'landmark', id: m.id }, generic: rng.pick(['town', 'ford', 'gate', 'market']) });
  }
  const traits = (m?.traits ?? []).filter((x) => x !== 'river');
  const mod = traits.length > 0 && rng.chance(0.6) ? rng.pick(traits) : rng.pick(TOWN_MODS);
  const heads: ConceptId[] = t.as === 'fort' ? ['fort', 'gate', 'hill'] : t.as === 'harbour' ? ['harbour', 'gate'] : ['town', 'house', 'hill', 'field', 'well'];
  if (onRiver) heads.push('ford', 'ford', 'bridge');
  if (atSea) heads.push('harbour', 'harbour');
  if (geo.rough[t.li]! > 2.2) heads.push('hill', 'fort', 'spring');
  if (geo.dry[t.li]! > 0.6) heads.push('well', 'spring');
  return make({ t: 'describe', concepts: [mod, rng.pick(heads)] });
}

export function nameRealm(w: World, by: CommId, capital: SettlementId, founder: PersonId, rng: Rng, wide: boolean, heirOf: PolityId, restored = false): NameSeed {
  const roll = rng.float();
  if (restored && heirOf >= 0 && roll < 0.6) return seed(by, w.year, { t: 'transfer', of: { t: 'polity', id: heirOf }, mod: 'new' });
  if (wide) {
    // The name of the people serves once; whoever comes later is told apart by a river, a hill, or by being the new one.
    const taken = w.polities.some((p) => p.name.motive.t === 'after' && p.name.motive.name.t === 'people' && p.name.motive.name.id === by);
    if (!taken && roll < 0.55) return seed(by, w.year, { t: 'after', name: { t: 'people', id: by }, generic: 'land' });
    if (heirOf >= 0 && roll < 0.15) return seed(by, w.year, { t: 'transfer', of: { t: 'polity', id: heirOf }, mod: 'new' });
    const m = landmarkAt(w, w.town(capital).li, ['river', 'range', 'plain', 'plateau', 'lake', 'forest', 'sea', 'gulf', 'island', 'valley', 'marsh', 'desert']);
    if (m && roll < 0.5) return seed(by, w.year, { t: 'after', name: { t: 'landmark', id: m.id }, generic: 'land' });
  }
  if (founder >= 0 && roll > 0.88) return seed(by, w.year, { t: 'after', name: { t: 'person', id: founder }, generic: 'house' });
  return seed(by, w.year, { t: 'after', name: { t: 'settlement', id: capital } });
}

export interface PersonNaming {
  comm: CommId;
  sex: 'f' | 'm';
  born: number;
  father?: PersonId;
  /** Ancestors whose names may be given again, best first. */
  forebears?: PersonId[];
  /** Brothers and sisters, whose names are taken. */
  siblings?: PersonId[];
  /** Usual gods of the household, best first. */
  gods?: readonly DeityId[];
}

/** Habits of a people when naming children, fixed by its line so that sister peoples resemble each other. */
function habits(w: World, comm: CommId): { theophoric: number; namesake: number } {
  const r = w.rng.fork('name-habits', w.root(comm));
  const theophoric = r.range(0.08, 0.6);
  const namesake = r.range(0.05, 0.4);
  const own = w.rng.fork('name-habits', 'own', comm);
  return { theophoric: theophoric + own.range(-0.08, 0.08), namesake: namesake + own.range(-0.04, 0.04) };
}

export function namePerson(w: World, p: PersonNaming, rng: Rng): NameSeed {
  const taken = (p.siblings ?? []).map((id) => bearer(w, id));
  let name = proposeName(w, p, rng);
  for (let k = 0; k < 5 && taken.includes(JSON.stringify(plain(w, name.motive))); k++) name = proposeName(w, p, rng.fork('again', k));
  return name;
}

/** The motive behind a name that was given again after an ancestor. */
function plain(w: World, m: NameMotive): NameMotive {
  return m.t === 'namesake' && m.of.t === 'person' ? plain(w, w.persons[m.of.id]!.name.motive) : m;
}
const bearer = (w: World, id: PersonId): string => JSON.stringify(plain(w, w.persons[id]!.name.motive));

function proposeName(w: World, p: PersonNaming, rng: Rng): NameSeed {
  const h = habits(w, p.comm);
  const make = (motive: NameMotive): NameSeed => seed(p.comm, p.born, motive);
  const forebears = p.forebears ?? [];
  if (forebears.length > 0 && rng.chance(h.namesake)) {
    // Straight to the first bearer, so that a line of namesakes is one name and not a chain.
    let of = forebears[Math.min(forebears.length - 1, rng.chance(0.75) ? 0 : 1)]!;
    let m = w.persons[of]!.name.motive;
    while (m.t === 'namesake' && m.of.t === 'person') {
      of = m.of.id;
      m = w.persons[of]!.name.motive;
    }
    return make({ t: 'namesake', of: { t: 'person', id: of } });
  }
  const gods = p.gods ?? [];
  if (gods.length > 0 && rng.chance(h.theophoric)) return make({ t: 'theophoric', deity: gods[rng.weighted(gods.map((_, i) => 1 / (1 + i)))]!, concept: rng.pick(GOD_AND) });
  return make({ t: 'epithet', concepts: rng.pick(p.sex === 'm' ? MEN : WOMEN) });
}

export function throneName(w: World, comm: CommId, god: DeityId, rng: Rng): NameSeed {
  return seed(comm, w.year, { t: 'theophoric', deity: god, concept: rng.pick(THRONE) });
}

export function nameDeity(w: World, by: CommId, domain: Domain, old: boolean, rng: Rng): NameSeed {
  if (rng.chance(old ? 0.45 : 0.12)) return seed(by, w.year, { t: 'opaque' });
  return seed(by, w.year, { t: 'epithet', concepts: rng.pick(DIVINE[domain]) });
}

export const symbolFor = (domain: Domain, rng: Rng): ConceptId => rng.pick(SYMBOL[domain]);

/** Names of the months, in the order of the year; peoples with numbered months simply count them. */
export function nameMonths(w: World, by: CommId, count: number, gods: readonly DeityId[], rng: Rng): NameSeed[] {
  if (rng.chance(0.15)) {
    const out: NameSeed[] = [];
    for (let k = 0; k < count; k++) out.push(seed(by, w.year, { t: 'describe', concepts: [...(k < 12 ? [NUMBERS[k]!] : ['ten', NUMBERS[k - 10]!]), 'month'] }));
    return out;
  }
  const words = rng.sample(MONTHS, count);
  return words.map((concepts, k) =>
    gods.length > 0 && rng.chance(0.2)
      ? seed(by, w.year, { t: 'after', name: { t: 'deity', id: gods[k % gods.length]! }, generic: 'month' })
      : seed(by, w.year, { t: 'describe', concepts: concepts.concat('month') }),
  );
}

/** By-names earned in life. `when` reads the deeds; the first that applies in order of rarity is given. */
export const EPITHETS: { id: string; name: ConceptId[] }[] = [
  { id: 'conqueror', name: ['take', 'land'] },
  { id: 'burner', name: ['burn', 'town'] },
  { id: 'builder', name: ['build', 'wall'] },
  { id: 'lawgiver', name: ['give', 'law'] },
  { id: 'old', name: ['old'] },
  { id: 'child', name: ['child', 'king'] },
  { id: 'learned', name: ['wise'] },
  { id: 'pious', name: ['love', 'god'] },
  { id: 'just', name: ['good', 'judge'] },
  { id: 'unlucky', name: ['lose', 'land'] },
  { id: 'cruel', name: ['cruel'] },
  { id: 'great', name: ['great'] },
];

export const epithet = (id: string): ConceptId[] => EPITHETS.find((e) => e.id === id)!.name.slice();

/** Vocabulary of the country around a cell, for names of regions and for the tool that prints them. */
export function countryside(w: World, li: number): ConceptId {
  const b = BIOMES[w.planet.biome[w.geo.cell[li]!]!]!;
  if (w.geo.rough[li]! > 3) return 'mountain';
  if (b === 'steppe' || b === 'savanna') return 'plain';
  if (b === 'desert' || b === 'cold-desert') return 'desert';
  if (b === 'wetland') return 'marsh';
  if (b === 'mediterranean') return 'hill';
  if (w.geo.river[li]! > 0.2) return 'river';
  return 'forest';
}
