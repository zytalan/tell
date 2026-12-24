/**
 * The bent of a language.
 *
 * Families differ for thousands of years: some pile up endings, others let them go, some like prefixes, some have a word for
 * everything. Such a bent has to come from somewhere, has to be handed down to daughters and to drift slowly apart in
 * them. It is read off the oldest and most durable words: each of them pulls a little in some direction (by a hash of the
 * form with which it entered the language), and when one of them is replaced, the bent shifts a little.
 */
import { clamp } from '../../kernel/index.ts';
import type { ConceptId } from '../../history/types.ts';
import type { Speech } from '../speech.ts';
import type { LexemeId } from '../types.ts';

const LASTING: readonly ConceptId[] = ['f:pro:1sg', 'f:pro:2sg', 'two', 'three', 'name', 'water', 'eye', 'f:ask:what', 'five', 'tongue'];

export type Bent =
  | 'endings'
  | 'cases'
  | 'plural'
  | 'persons'
  | 'object'
  | 'owner'
  | 'tense'
  | 'past'
  | 'fut'
  | 'done'
  | 'ongoing'
  | 'habitual'
  | 'imp'
  | 'opt'
  | 'evidence'
  | 'pass'
  | 'caus'
  | 'neg'
  | 'inf'
  | 'ptcp'
  | 'conv'
  | 'articles'
  | 'classes'
  | 'agree'
  | 'overt'
  | 'owned'
  | 'measures'
  | 'concord'
  | 'reported'
  | 'joined';

function scramble(x: number): number {
  let h = x | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return scramble(h);
}

/** How strongly a language leans in some direction: around 0, beyond 1 in one case of six on either side. */
export function bent(speech: Speech, what: Bent): number {
  let known = speech.memo.get('bent') as Map<LexemeId, number> | undefined;
  if (!known) speech.memo.set('bent', (known = new Map()));
  const salt = hash(what);
  let sum = 0;
  let n = 0;
  for (const c of LASTING) {
    const id = speech.word(c);
    if (id < 0) continue;
    let h = known.get(id);
    if (h === undefined) known.set(id, (h = hash(speech.lexeme(id).form)));
    sum += scramble(h ^ salt) / 4294967296 - 0.5;
    n++;
  }
  // The sum of n uniform numbers has the variance n / 12.
  return n === 0 ? 0 : clamp(sum / Math.sqrt(n / 12), -2.6, 2.6);
}
