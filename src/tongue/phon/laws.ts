/**
 * The catalogue: every kind of sound change that languages undergo in this world, all of them attested on Earth.
 *
 * It is spread over four files, by what the changes work on. schema.ts explains how an entry is made, choose.ts how a
 * language comes to undergo one of them.
 */
import { ACCENT_LAWS } from './laws-accent.ts';
import { CONSONANT_LAWS } from './laws-consonants.ts';
import { SYLLABLE_LAWS } from './laws-syllables.ts';
import { VOWEL_LAWS } from './laws-vowels.ts';
import type { Schema } from './schema.ts';

export const LAWS: readonly Schema[] = [...CONSONANT_LAWS, ...VOWEL_LAWS, ...SYLLABLE_LAWS, ...ACCENT_LAWS];

const BY_ID = new Map(LAWS.map((s) => [s.id, s]));

export function schemaOf(id: string): Schema | undefined {
  return BY_ID.get(id);
}
