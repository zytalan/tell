/**
 * One life. Everything in it is drawn from the seed of the person within what the history allows: how many spoke the
 * language in which year, how the people live, whom they pray to. Those who still spoke it when this person was born all
 * have a life and a death here, one for each step by which the number falls.
 */
import { Rng } from '../kernel/index.ts';
import type { ConceptId, DeityId, NameRef, NameSeed } from '../history/types.ts';
import { nameFolk } from '../text/names.ts';
import { nameCase } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { Land } from './land.ts';
import type { Numbers } from './numbers.ts';
import type { Own } from './own.ts';

export type Sex = 'f' | 'm';
export type Temper = 'dry' | 'gentle' | 'sly' | 'brusque' | 'cheerful' | 'formal';
export const TEMPERS: readonly Temper[] = ['dry', 'gentle', 'sly', 'brusque', 'cheerful', 'formal'];

export type Role =
  | 'mother' | 'father' | 'grandmother' | 'grandfather' | 'brother' | 'sister' | 'uncle' | 'aunt' | 'cousin' | 'husband' | 'wife'
  | 'friend' | 'rival' | 'elder' | 'midwife' | 'singer' | 'neighbour' | 'son' | 'daughter' | 'grandchild' | 'niece' | 'nephew';

export type Death = 'age' | 'fever' | 'water' | 'fall' | 'cough' | 'cold' | 'birth' | 'snake' | 'heart' | 'fire';

export interface Soul {
  /** Unique within this life. */
  key: string;
  role: Role;
  sex: Sex;
  born: number;
  /** Year of death, or -1. */
  died: number;
  how: Death;
  /** The name as the language has it, wherever it stands in a sentence. */
  ref: NameRef;
  seed: NameSeed;
  name: Form;
  called: string;
  /** Spoke the language. */
  spoke: boolean;
  trade?: ConceptId;
  /** Went away, in which year, and does not live here any more. */
  left?: number;
  /** Older than the one who tells of them. */
  older: boolean;
}

export interface Life {
  key: string;
  sex: Sex;
  born: number;
  age: number;
  ref: NameRef;
  name: Form;
  called: string;
  trade: ConceptId;
  temper: Temper;
  under: Temper;
  souls: Soul[];
  /** The one with whom they spoke it last. */
  lastTalk: Soul;
  /** Year in which the visitor with the pencil came, and whether that visitor's book has come down to us. */
  visit: { year: number; kept: boolean };
  /**
   * Last winter and last evening of it, and the winter with the cough. How it was, and in which part of the year if the
   * last evening was also the last of its winter; otherwise it was within a few days.
   */
  end: { year: number; evening: number; how: Death; season: 'winter' | 'spring' | 'summer' | 'autumn' };
  cough: number;
}

const TRADES: readonly [ConceptId, (l: Land, sex: Sex) => number][] = [
  ['farmer', (l) => (l.crops.length > 0 ? 2 : 0)],
  ['shepherd', (l) => (l.herd.some((x) => x === 'goat' || x === 'sheep') ? 1.6 : 0)],
  ['fisherman', (l) => (l.sea ? 2.4 : l.river || l.marsh ? 0.9 : 0)],
  ['weaver', (_, s) => (s === 'f' ? 1.6 : 0.3)],
  ['potter', () => 0.8],
  ['smith', (_, s) => (s === 'm' ? 0.8 : 0.1)],
  ['carpenter', (l, s) => (l.fuel === 'dung' ? 0.1 : s === 'm' ? 1 : 0.2)],
  ['midwife', (_, s) => (s === 'f' ? 1.2 : 0)],
  ['hunter', (l, s) => (l.forest && s === 'm' ? 0.7 : 0)],
  ['sailor', (l, s) => (l.sea && s === 'm' ? 0.8 : 0)],
];

export function makeLife(key: string, own: Own, land: Land, numbers: Numbers, gods: readonly DeityId[], visits: readonly number[]): Life {
  const rng = Rng.of('speaker', own.tongues.planet.seed, key);
  const now = own.year;
  const sex: Sex = rng.fork('sex').chance(0.5) ? 'f' : 'm';
  const age = rng.fork('age').between(68, 84);
  const born = now - age;
  const taken: NameSeed[] = [];
  const names = new Set<string>();
  const forebears: NameSeed[] = [];

  const naming = (k: string, s: Sex, year: number, family: boolean): Pick<Soul, 'ref' | 'seed' | 'name' | 'called'> => {
    const r = rng.fork('name', k);
    for (let i = 0; ; i++) {
      const seed = nameFolk({ comm: own.comm, sex: s, born: Math.min(now, year), pious: 0.22, gods, forebears: family ? forebears : [], taken }, r.fork(i));
      const ref: NameRef = { t: 'small', id: `speaker/${key}/${k}/${i}`, seed };
      const name = own.name(ref);
      const called = nameCase(name);
      // Two people of one name in one story are one too many, and nobody can say a name of five syllables all evening.
      if ((names.has(called) || called.length > 9 || called.length < 3) && i < 14) continue;
      names.add(called);
      if (family) taken.push(seed);
      return { ref, seed, name, called };
    }
  };

  // -- Those who spoke it when this person was born ---------------------------------------------------------------------
  const ends = numbers.ends(born);
  const free = ends.map(() => true);
  /** The year nearest to the one wanted in which somebody of these died. */
  const slot = (want: number, lo = -Infinity, hi = Infinity): number | undefined => {
    let best = -1;
    for (let i = 0; i < ends.length - 1; i++) if (free[i] && ends[i]! >= lo && ends[i]! <= hi && (best < 0 || Math.abs(ends[i]! - want) < Math.abs(ends[best]! - want))) best = i;
    if (best < 0) return undefined;
    free[best] = false;
    return ends[best]!;
  };
  const souls: Soul[] = [];
  const cause = (r: Rng, at: number, s: Sex, trade?: ConceptId): Death => {
    if (at < 14) return r.pick(land.river || land.sea ? (['fever', 'fever', 'water'] as const) : (['fever', 'fever', 'fall'] as const));
    if (at < 45) return r.pick([...(s === 'f' ? (['birth', 'fever'] as const) : (['fall', 'fever'] as const)), ...(land.sea || land.river ? (['water', 'water'] as const) : []), ...(land.wild.includes('snake') ? (['snake'] as const) : []), ...(trade === 'fisherman' ? (['water'] as const) : [])]);
    if (at < 72) return r.pick(['heart', 'cough', 'fever', 'fall', ...(land.snow ? (['cold'] as const) : []), ...(land.sea ? (['water'] as const) : [])] as Death[]);
    return r.pick(['age', 'age', 'age', 'cough', 'heart', ...(land.snow ? (['cold'] as const) : [])] as Death[]);
  };
  const add = (k: string, role: Role, s: Sex, b: number, d: number, spoke: boolean, more: Partial<Soul> = {}): Soul => {
    const family = !['friend', 'rival', 'elder', 'midwife', 'singer', 'neighbour', 'husband', 'wife'].includes(role);
    const x: Soul = { key: k, role, sex: s, born: b, died: d, how: d < 0 ? 'age' : cause(rng.fork('death', k), d - b, s, more.trade), ...naming(k, s, b, family), spoke, older: b < born, ...more };
    souls.push(x);
    return x;
  };
  const r = rng.fork('family');
  const lastYear = ends.at(-1) ?? now - 1;

  const motherAt = r.between(18, 39);
  const mother = slot(born + r.between(20, 56), born + 9, born - motherAt + 94) ?? now - 30;
  const fatherAt = motherAt + r.between(-1, 11);
  const father = slot(born + r.between(10, 50), born + 5, born - fatherAt + 92) ?? now - 36;
  const pick = (list: readonly [ConceptId, (l: Land, sex: Sex) => number][], s: Sex, k: string): ConceptId => {
    const open = list.filter(([c]) => own.has(c));
    const i = rng.fork('trade', k).weighted(open.map(([, w]) => w(land, s)));
    return open[Math.max(0, i)]?.[0] ?? 'farmer';
  };
  const elders = slot(born + r.between(9, 20), born + 8);
  if (elders !== undefined) forebears.push(add('grandfather', 'grandfather', 'm', born - r.between(52, 66), elders, true, { trade: pick(TRADES, 'm', 'grandfather') }).seed);
  const nana = slot(born + r.between(4, 26), born + 2);
  if (nana !== undefined) forebears.push(add('grandmother', 'grandmother', 'f', born - r.between(48, 64), nana, true).seed);
  add('mother', 'mother', 'f', born - motherAt, mother, true);
  const fathers = pick(TRADES, 'm', 'father');
  add('father', 'father', 'm', born - fatherAt, father, true, { trade: fathers });

  // Whoever learned it later than this person did not learn it: brothers and sisters who came after understand, and answer
  // in the other language.
  const elder = Math.min(r.between(1, 4), Math.max(1, Math.floor((motherAt - 16) / 2.5)));
  let years = born;
  const siblings: Soul[] = [];
  for (let i = 0; i < elder; i++) {
    years -= r.between(1, 4);
    if (years < born - motherAt + 16) break;
    const s: Sex = r.chance(0.5) ? 'f' : 'm';
    const young = i === elder - 1 && elder > 1 && r.chance(0.55);
    const d = young ? slot(born + r.between(2, 11), born + 1, years + 17) : slot(born + r.between(30, 74), born + 15);
    if (d === undefined) continue;
    siblings.push(add(`sibling${i}`, s === 'f' ? 'sister' : 'brother', s, years, d, true, d - years > 25 ? { trade: pick(TRADES, s, `sibling${i}`) } : {}));
  }
  const younger = motherAt < 36 ? r.weighted([0.35, 0.4, 0.25]) : 0;
  for (let i = 0; i < younger; i++) {
    const b = born + r.between(2, 5) * (i + 1);
    const s: Sex = r.chance(0.5) ? 'f' : 'm';
    const d = r.chance(0.4) ? -1 : Math.min(now - 1, b + r.between(50, 74));
    siblings.push(add(`younger${i}`, s === 'f' ? 'sister' : 'brother', s, b, d, false));
  }
  const gone = siblings.find((x) => x.older && x.died - x.born > 30);
  if (gone && r.chance(0.6)) gone.left = Math.max(born + 6, gone.born + r.between(17, 25));

  for (const [k, role, p] of [['uncle', 'uncle', 0.7], ['aunt', 'aunt', 0.6]] as const) {
    if (!r.chance(p)) continue;
    const d = slot(born + r.between(18, 52), born + 8);
    if (d !== undefined) add(k, role, role === 'uncle' ? 'm' : 'f', born - r.between(12, 40), d, true, role === 'uncle' ? { trade: pick(TRADES, 'm', 'uncle') } : {});
  }

  // -- Their own house ---------------------------------------------------------------------------------------------------
  const other: Sex = sex === 'f' ? 'm' : 'f';
  const married = r.chance(0.86);
  if (married) {
    const spoke = r.chance(0.45);
    const b = spoke ? born - r.between(1, 8) : born + r.between(-7, 6);
    const d = spoke ? slot(born + r.between(42, 72), born + 30) : r.chance(0.86) ? Math.max(born + 40, Math.min(now - 2, born + r.between(46, 78))) : -1;
    add('spouse', sex === 'f' ? 'husband' : 'wife', other, b, d ?? Math.min(now - 3, born + 58), spoke && d !== undefined, { trade: pick(TRADES, other, 'spouse') });
  }
  const spouse = souls.find((x) => x.key === 'spouse');
  const children = spouse ? r.weighted([0.1, 0.18, 0.3, 0.24, 0.12, 0.06]) : 0;
  let b = born + r.between(20, 27);
  for (let i = 0; i < children; i++) {
    const s: Sex = r.chance(0.5) ? 'f' : 'm';
    if (b > born + 43 || (spouse && spouse.died > 0 && b > spouse.died)) break;
    const away = i > 0 ? r.chance(0.65) : r.chance(0.25);
    add(`child${i}`, s === 'f' ? 'daughter' : 'son', s, b, r.chance(0.1) ? Math.min(now - 4, b + r.between(3, 40)) : -1, false, away ? { left: b + r.between(17, 27) } : {});
    b += r.between(2, 6);
  }
  // Somebody looks in every day: a grandchild where there are children, else a child of a brother or sister.
  const s: Sex = r.chance(0.6) ? 'f' : 'm';
  const parent = souls.find((x) => (x.role === 'daughter' || x.role === 'son') && x.died < 0);
  add('young', parent ? 'grandchild' : s === 'f' ? 'niece' : 'nephew', s, now - r.between(14, 24), -1, false);

  // -- The village ---------------------------------------------------------------------------------------------------------
  const folk: [string, Role, Sex, number, number, number][] = [
    ['friend', 'friend', r.chance(0.75) ? sex : other, -r.between(0, 6), r.between(44, 72), 0.85],
    ['rival', 'rival', r.chance(0.7) ? sex : other, -r.between(0, 14), r.between(46, 74), 0.8],
    ['elder', 'elder', 'm', -r.between(38, 60), r.between(10, 30), 0.9],
    ['midwife', 'midwife', 'f', -r.between(30, 55), r.between(12, 38), 0.7],
    ['singer', 'singer', r.chance(0.5) ? 'f' : 'm', -r.between(20, 50), r.between(12, 44), 0.7],
    ['cousin', 'cousin', r.chance(0.5) ? 'f' : 'm', -r.between(0, 9), r.between(24, 72), 0.7],
  ];
  for (const [k, role, sx, from, to, p] of folk) {
    if (!r.chance(p)) continue;
    const d = slot(born + to, born + (to > 40 ? 32 : 8), born + from + 95);
    if (d !== undefined) add(k, role, sx, born + from, d, true, ['friend', 'rival', 'cousin'].includes(role) ? { trade: pick(TRADES, sx, k) } : {});
  }
  // The last of the others: with whom it was spoken for the last time.
  const role = r.pick(['sister', 'brother', 'rival', 'friend', 'cousin'] as const);
  const k = role === 'sister' || role === 'brother' ? 'sibling' : role;
  let lastTalk = souls.find((x) => x.spoke && x.key.startsWith(k) && !x.left && x.died - x.born > 30);
  if (lastTalk) {
    // They have the last place, and whatever they had before goes back to the others.
    const was = ends.findIndex((y, i) => !free[i] && y === lastTalk!.died);
    if (was >= 0) free[was] = true;
    lastTalk.died = lastYear;
    if (lastYear - lastTalk.born > 97) lastTalk.born = lastYear - r.between(80, 95);
    lastTalk.how = lastYear - lastTalk.born > 72 ? 'age' : 'heart';
  } else {
    const sx: Sex = role === 'sister' ? 'f' : role === 'brother' ? 'm' : r.chance(0.5) ? 'f' : 'm';
    const r2: Role = role === 'sister' || role === 'brother' ? 'cousin' : role;
    lastTalk = add('last', r2, sx, Math.max(born - r.between(0, 9), lastYear - 96), lastYear, true, { trade: pick(TRADES, sx, 'last') });
  }
  ends.forEach((d, i) => {
    if (!free[i] || i === ends.length - 1) return;
    const sx: Sex = r.chance(0.5) ? 'f' : 'm';
    const old = Math.max(born - 75, d - 96);
    add(`other${i}`, 'neighbour', sx, r.between(Math.min(old, born - 1), born - 1), d, true);
  });

  const kept = visits.filter((y) => y >= born + 5 && y <= born + 14).at(-1);
  const main = rng.fork('temper').pick(TEMPERS);
  const under = rng.fork('under').pick(TEMPERS.filter((t) => t !== main));
  // The older, the sooner.
  const e = rng.fork('end');
  const last = Math.max(3, Math.min(7, 3 + e.weighted(age > 78 ? [0.3, 0.28, 0.2, 0.14, 0.08] : [0.1, 0.2, 0.27, 0.24, 0.19])));
  const evening = e.weighted([0.1, 0.2, 0.22, 0.2, 0.14, 0.14]);
  const cough = e.between(2, last - 1);
  const ways: readonly (readonly [Death, number])[] = [['age', 3], ['heart', 2], ['fever', 1.6], ['fall', 1], ['cold', land.snow ? 1 : 0]];
  const how = ways[Math.max(0, e.fork('how').weighted(ways.map((w) => w[1])))]![0];
  const seasons = ['winter', 'spring', 'summer', 'autumn'] as const;
  // Nobody goes out to the shed in the snow in June.
  const season = evening < 5 || how === 'cold' ? 'winter' : seasons[e.fork('season').weighted([0.2, 0.25, 0.3, 0.25])]!;
  return {
    key: `${own.tongues.planet.seed}/${key}`,
    sex,
    born,
    age,
    ...naming('self', sex, born, true),
    trade: pick(TRADES, sex, 'self'),
    temper: main,
    under,
    souls,
    lastTalk,
    visit: { year: kept ?? born + rng.fork('visit').between(6, 12), kept: kept !== undefined },
    end: { year: last, evening, how, season },
    cough,
  };
}
