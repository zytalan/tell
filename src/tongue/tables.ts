/**
 * The dictionary as arrays. The languages of a world are worked on hundreds of thousands of times, so inside the tongue
 * stage a concept is its position in `CONCEPTS`, and everything asked about it often is looked up by that number.
 */
import { dlog, dpow } from '../kernel/index.ts';
import type { ConceptId } from '../history/types.ts';
import { CONCEPTS, CORE, COUNTRIES, GRAM_PATHS, INSTITUTIONS, RELICS, conceptId, type DerivationId } from './concepts/index.ts';
import { TECHS } from '../history/types.ts';
import type { Pos, Typology } from './types.ts';

export const SIZE = CONCEPTS.length;

const BY_ID: ReadonlyMap<ConceptId, number> = new Map(CONCEPTS.map((c, i) => [c.id, i]));

/** Position of a concept, also under the names that other stages use for it; -1 if nobody has a word for it. */
export const indexOf = (id: ConceptId): number => BY_ID.get(id) ?? BY_ID.get(conceptId(id)) ?? -1;

/** Position of a concept that must be there. */
export function at(id: ConceptId): number {
  const i = indexOf(id);
  if (i < 0) throw new Error(`no such concept: ${id}`);
  return i;
}

export const idOf = (i: number): ConceptId => CONCEPTS[i]!.id;

// ---------------------------------------------------------------------------------------------------------------
// What a concept is
// ---------------------------------------------------------------------------------------------------------------

/** Classes of words, by number. */
export const POSES: readonly Pos[] = ['n', 'v', 'adj', 'num', 'pron', 'adv', 'func', 'name', 'affix'];
export const posIndex = (p: Pos): number => POSES.indexOf(p);

/** The class of the word that says this. Cries never change their shape and go with the adverbs. */
export const POS: Uint8Array = Uint8Array.from(CONCEPTS, (c) =>
  posIndex(c.pos === 'cry' ? 'adv' : c.pos === 'func' ? (c.id.startsWith('f:pro:') ? 'pron' : 'func') : c.pos),
);
export const N = posIndex('n');
export const V = posIndex('v');
export const ADJ = posIndex('adj');
export const NUM = posIndex('num');
export const PRON = posIndex('pron');
export const FUNC = posIndex('func');
export const AFFIX = posIndex('affix');

/** Pronouns and other function words: they come out of one another as well as out of ordinary words. */
export const isGrammar = (pos: number): boolean => pos === FUNC || pos === PRON;

export const FREQ: Float64Array = Float64Array.from(CONCEPTS, (c) => c.freq);
export const KEEP: Float64Array = Float64Array.from(CONCEPTS, (c) => c.keep);
export const FIELD: readonly string[] = CONCEPTS.map((c) => c.field);

export const CORE_INDEX: Int32Array = Int32Array.from(CORE, at);
export const IS_CORE: Uint8Array = new Uint8Array(SIZE);
for (const i of CORE_INDEX) IS_CORE[i] = 1;

/** Events per year in which the word for it is given up, if only the meaning counts. Feared words go sooner. */
export const HAZARD: Float64Array = Float64Array.from(CONCEPTS, (c) => (-dlog(c.keep) / 1000) * (1 + 1.5 * (c.taboo ?? 0)));
{
  // Among the basic words the differences are smaller than the dictionary has them: with some that last nearly for ever and
  // some that never last, sister languages would differ too much after a thousand years and too little after five.
  const mean = CORE_INDEX.reduce((s, i) => s + HAZARD[i]!, 0) / CORE_INDEX.length;
  for (const i of CORE_INDEX) HAZARD[i] = 1.2 * mean * dpow(HAZARD[i]! / mean, 0.25);
}

// ---------------------------------------------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------------------------------------------

/** Techniques, then institutions; the bit of each in a mask of what a people has. */
export const NEEDS: readonly string[] = [...TECHS, ...INSTITUTIONS];
export const NEED: Int8Array = Int8Array.from(CONCEPTS, (c) => (c.needs ? NEEDS.indexOf(c.needs) : -1));
/** Kinds of country in which it is known, as a mask; 0 for things known everywhere. */
export const WHERE: Int32Array = Int32Array.from(CONCEPTS, (c) => (c.where ?? []).reduce((m, w) => m | (1 << COUNTRIES.indexOf(w)), 0));
export const BY_NEED: readonly (readonly number[])[] = NEEDS.map((_, k) => CONCEPTS.flatMap((_c, i) => (NEED[i] === k ? [i] : [])));
export const LOCAL: readonly number[] = CONCEPTS.flatMap((_c, i) => (WHERE[i] !== 0 ? [i] : []));

/**
 * Numbers that are single words in a language that counts by this base, first the roots, then those that may be words of
 * their own later on. How all others are put together is up to the grammar.
 */
const COUNTING: Record<Typology['base'], [roots: string, words: string]> = {
  '5': ['one two three four five', 'ten twenty hundred'],
  '10': ['one two three four five six seven eight nine ten', 'eleven twelve twenty hundred thousand ten-thousand'],
  '12': ['one two three four five six seven eight nine ten eleven twelve', 'sixty thousand'],
  '20': ['one two three four five six seven eight nine ten', 'twenty hundred thousand'],
  '60': ['one two three four five six seven eight nine ten', 'twenty sixty six-hundred thousand'],
};
export const NUMERAL_ROOTS: Record<string, readonly number[]> = {};
const NUMERALS: Record<string, Set<number>> = {};
for (const [base, [roots, words]] of Object.entries(COUNTING)) {
  NUMERAL_ROOTS[base] = roots.split(' ').map(at);
  NUMERALS[base] = new Set([...NUMERAL_ROOTS[base]!, ...words.split(' ').map(at)]);
}

/** Whether people who count by this base have a word for the number; true for everything that is not a number. */
export const counts = (i: number, base: string): boolean => POS[i] !== NUM || NUMERALS[base]!.has(i);

/** Whether a people with these techniques, institutions and this country has any use for a word. */
export const known = (i: number, needs: number, country: number): boolean =>
  (NEED[i]! < 0 || (needs & (1 << NEED[i]!)) !== 0) && (WHERE[i] === 0 || (WHERE[i]! & country) !== 0);

// ---------------------------------------------------------------------------------------------------------------
// Roads between meanings, and ways to make a word
// ---------------------------------------------------------------------------------------------------------------

/** `other` is the near meaning; the weight says how usual the road is. */
export interface Road {
  other: number;
  weight: number;
}

/** Meanings from which a word can come to mean this one. For function words: the roads of grammar. */
export const ROADS_IN: Road[][] = CONCEPTS.map(() => []);
/** Meanings to which the word for this one can drift. */
export const ROADS_OUT: Road[][] = CONCEPTS.map(() => []);

CONCEPTS.forEach((c, i) => {
  for (const [to, weight] of c.drift ?? []) {
    const j = at(to);
    ROADS_IN[j]!.push({ other: i, weight });
    ROADS_OUT[i]!.push({ other: j, weight });
  }
});
for (const p of GRAM_PATHS) if (p.to.t === 'word') ROADS_IN[at(`f:${p.to.func}`)]!.push({ other: at(p.from), weight: p.weight });

/** Meanings that the word for a thing of the towns finds among people who know it only from stories; see `RELICS`. */
export const RELIC_ROADS: ReadonlyMap<number, readonly Road[]> = new Map(
  Object.entries(RELICS).map(([from, list]) => [at(from), list.map(([to, weight]) => ({ other: at(to), weight: weight / 10 }))]),
);

/** A compound of the words for `parts` (modifier first), or a derivation from the word for `base`. */
export interface Make {
  parts: readonly number[];
  pattern: DerivationId | '';
  weight: number;
}

export const MAKES: readonly (readonly Make[])[] = CONCEPTS.map((c) => [
  ...(c.build ?? []).map(([parts, weight]): Make => ({ parts: parts.map(at), pattern: '', weight })),
  ...(c.derive ?? []).map(([pattern, base, weight]): Make => ({ parts: [at(base)], pattern, weight })),
]);

/** Whether two meanings are so near each other that people would mix up words of the same sound. */
export function near(a: number, b: number): boolean {
  if (POS[a] !== POS[b]) return false;
  return FIELD[a] === FIELD[b] || (FREQ[a]! >= 12 && FREQ[b]! >= 12);
}
