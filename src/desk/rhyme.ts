/**
 * What the last speaker says by heart and does not understand. One of these rhymes may be the row of signs as children once
 * said it at school. Nobody says so. But a row can be told from a greeting and from a series of numbers: it is long, its beats
 * are single syllables or the names of letters, and hardly one of them comes again in the same line.
 */
import { clamp01, dexp } from '../kernel/index.ts';
import { syllableCount } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { Evidence } from './types.ts';

/** Chance that a rhyme is a row of signs, by the look of it. */
export function rowLike(lines: readonly (readonly Form[])[]): number {
  const beats = lines.flat();
  if (beats.length < 8 || lines.length < 2) return 0.02;
  // Numbers stop at ten or twenty, a greeting is over in one breath.
  const long = 1 / (1 + dexp(-(beats.length - 14) / 3));
  const short = beats.filter((b) => syllableCount(b) <= 1).length / beats.length;
  const again = lines.reduce((n, l) => n + l.length - new Set(l).size, 0) / beats.length;
  return clamp01(0.95 * Math.max(long, 0.9 * clamp01(2 * short - 0.6)) * (1 - 1.5 * again));
}

export interface Heard {
  lines: readonly (readonly Form[])[];
  /** In whose list of words its sounds are at home. */
  source: number;
  sure: number;
}

/** The rhyme that is likeliest to be a row of signs, if one of them can be. */
export function rowHeard(e: Evidence): Heard | undefined {
  const source = e.sources.find((s) => s.kind === 'speaker')?.id;
  if (source === undefined) return undefined;
  const all = (e.rhymes ?? []).map((r) => ({ lines: r.lines.filter((l) => l.length > 0), source, sure: rowLike(r.lines) })).sort((a, b) => b.sure - a.sure);
  return all[0] && all[0].sure > 0.2 ? all[0] : undefined;
}
