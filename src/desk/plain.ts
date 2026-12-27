/** Meanings in plain English. A meaning is a key of the dictionary of meanings ("sheep", "f:neg"), or it says no more than what kind of word it is ("name:person", "number"). */
import { concept, hasConcept } from '../tongue/concepts/index.ts';

const KINDS: Readonly<Record<string, readonly [between: string, full: string]>> = {
  'name:person': ['somebody', 'the name of a person'],
  number: ['a number', 'a number'],
  'name:settlement': ['a town', 'the name of a town'],
  'name:polity': ['a country', 'the name of a country'],
  'name:deity': ['a god', 'the name of a god'],
  'name:month': ['a month', 'the name of a month'],
  'name:people': ['a people', 'the name of a people'],
  'name:landmark': ['a place', 'the name of a place'],
};

/** All that a word can be known to be without anybody knowing which one it is, the commonest first. */
export const KINDS_OF_WORDS: readonly string[] = Object.keys(KINDS);

/** It only says what kind of word it is. */
export const isKind = (means: string): boolean => means in KINDS;

/** As it is written between the lines of a text. */
export function english(means: string): string {
  const kind = KINDS[means];
  if (kind) return kind[0];
  return hasConcept(means) ? concept(means).en.s : means.replace(/^[f#]:?/, '').replace(/[-:]/g, ' ');
}

/** As one says it in a sentence. */
export const called = (means: string): string => KINDS[means]?.[1] ?? `\u2018${english(means)}\u2019`;
