/**
 * What becomes of sounds in two to three thousand years, in any language: the general knowledge of a historical linguist,
 * counted over languages of other worlds than the one that is played (`drift-table.ts`, made by `npm run cli -- drift`).
 * `consonants` and `vowels` give the chance that an old sound has become a new one, or nothing.
 */
import { dexp } from '../kernel/index.ts';
import { distance, segs } from '../tongue/phon/index.ts';
import { FIRST, LATER, VOWELS, type DriftRow } from './drift-table.ts';

const WEAK = new Set(segs('h ɦ ʔ j w ɣ ʕ ħ'));
/** So many lines of descent the shape of the sounds is worth beside what was counted. */
const SHAPE = 4;

/** Rows: old sounds, from 1; columns: new ones, 0 for nothing. Row 0 is not used. `share` is how common each new sound is in its language. */
export function consonants(ids: readonly number[], share: Float64Array, first: boolean): Float64Array {
  return table(ids, share, first ? FIRST : LATER, (id) => (WEAK.has(id) ? (first ? 0.15 : 0.3) : first ? 0.04 : 0.12), first ? 0.74 : 0.64);
}

export function vowels(ids: readonly number[], share: Float64Array): Float64Array {
  return table(ids, share, VOWELS, () => 0.1, 0.65);
}

function table(ids: readonly number[], share: Float64Array, counted: readonly DriftRow[], lost: (id: number) => number, same: number): Float64Array {
  const n = ids.length;
  const out = new Float64Array((n + 1) * (n + 1));
  const rows = new Map(counted.map((r) => [r[0], r]));
  const at = new Map(ids.map((id, i) => [id, i + 1]));
  for (let a = 0; a < n; a++) {
    const row = (a + 1) * (n + 1);
    const seen = rows.get(ids[a]!);
    const lines = seen?.[1] ?? 0;
    let sum = 0;
    for (let b = 0; b < n; b++) if (b !== a) sum += out[row + b + 1] = dexp(-distance(ids[a]!, ids[b]!) / 0.08) + 0.003;
    const gone = lost(ids[a]!);
    for (let b = 0; b < n; b++) if (b !== a) out[row + b + 1]! *= ((1 - gone) * (1 - same)) / sum;
    out[row + a + 1] = (1 - gone) * same;
    out[row] = gone;
    for (let b = 0; b <= n; b++) out[row + b]! *= SHAPE / (SHAPE + lines);
    for (let k = 0; seen && k < seen[2].length; k += 2) {
      const b = seen[2][k] === 0 ? 0 : at.get(seen[2][k]!);
      if (b !== undefined) out[row + b]! += ((seen[2][k + 1]! / 1000) * lines) / (SHAPE + lines);
    }
    // What the language of today does not have must have become something else, and what it is full of came from many sides.
    let all = out[row]!;
    for (let b = 1; b <= n; b++) all += out[row + b]! *= share[b]! > 0 ? 0.4 + Math.sqrt(share[b]! * n) : 0.02;
    for (let b = 0; b <= n; b++) out[row + b]! /= all;
  }
  return out;
}

