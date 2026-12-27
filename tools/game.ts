/** A table for commands, with what takes long to choose kept on disk, and how things of a game look in a terminal. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeTable, type Chosen, type Said, type Table } from '../src/game/index.ts';
import { scholar } from '../src/tongue/phon/index.ts';
import { World } from '../src/world.ts';
import { loadScripts } from './scripts.ts';
import { cached } from './world.ts';

/** Of the last speaker the choice of a country knows only what is said by heart: a new line in an evening makes no other country. */
const byHeart = (): string => createHash('sha1').update(readFileSync(join(import.meta.dirname, '..', 'src', 'speaker', 'rhymes.ts'))).digest('hex').slice(0, 6);

export function loadTable(seed: string): Table {
  const world = World.of(loadScripts(seed));
  const chosen = cached<Chosen>(`table-${seed}-${byHeart()}`, ['kernel', 'planet', 'history', 'tongue', 'script', 'text', 'ruin'], () => makeTable(world).chosen);
  return makeTable(world, { chosen });
}

/** A sentence with its foreign words put in. */
export const plain = (s: Said): string => s.text.replace(/\{(\d+)\}/g, (_, i: string) => scholar(s.said?.[Number(i)] ?? ''));

/** A scene with its foreign words put in. */
export const line = (l: { who: string; text: string; said?: string[][] }): string =>
  `${l.who === 'room' ? '    ' : `${l.who}: `}${l.text.replace(/\{(\d+)\}/g, (_, i: string) => (l.said?.[Number(i)] ?? []).map((f) => scholar(f)).join(' '))}`;
