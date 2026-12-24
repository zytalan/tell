/** Languages for commands, kept on disk like planet and history, and what the commands about them have in common. */
import { dehydrateTongues, hydrateTongues, makeTongues, type Babel } from '../src/tongue/index.ts';
import type { LectId } from '../src/tongue/index.ts';
import type { History } from '../src/history/index.ts';
import type { Planet } from '../src/planet/index.ts';
import { cached, loadHistory } from './world.ts';

export function loadTongues(seed: string): { planet: Planet; history: History; tongues: Babel } {
  const { planet, history } = loadHistory(seed);
  const dry = cached(`tongues-${seed}`, ['kernel', 'planet', 'history', 'tongue'], () => dehydrateTongues(makeTongues(planet, history)));
  return { planet, history, tongues: hydrateTongues(dry, planet, history) };
}

/** "Tarami 31": the people that speaks it and the number of the lect. */
export const lectName = (t: Babel, lect: LectId): string => `${t.peopleName(t.lects[lect]!.comm)} ${lect}`;

/** How the speech of a people came to its end. */
export function fate(t: Babel, lect: LectId): string {
  const { comm, died } = t.lects[lect]!;
  if (died < 0) return 'still spoken';
  const c = t.history.communities[comm]!;
  const next = t.archive.infos.find((i) => i.comm === comm && i.substrate?.lect === lect);
  if (next) return `given up in ${died} for that of the ${t.peopleName(t.lects[next.parent]!.comm)}`;
  if (c.died >= 0 && c.died - 1 <= died) return c.fate === 'absorbed' ? `gone in ${died}, its speakers now among the ${t.peopleName(c.absorbedBy ?? comm)}` : `gone with its people in ${died}`;
  return `last spoken in ${died}`;
}

/** Text in columns: the widest entry of each decides, combining marks do not count. */
export function columns(rows: readonly (readonly string[])[], gap = 2): string {
  const width = (s: string): number => [...s.normalize('NFD').replace(/[\u0300-\u036f\u1dc4-\u1dff\u0361]/g, '')].length;
  const widths: number[] = [];
  for (const r of rows) r.forEach((x, i) => (widths[i] = Math.max(widths[i] ?? 0, width(x))));
  return rows.map((r) => r.map((x, i) => (i === r.length - 1 ? x : x + ' '.repeat(widths[i]! - width(x) + gap))).join('')).join('\n');
}
