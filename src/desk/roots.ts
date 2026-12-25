/**
 * The lists laid side by side: one word of the past that lives on in several languages is one witness with several voices.
 *
 * Languages that come from one tongue answer each other sound for sound. Before anybody looks at the writing, the lists are
 * compared with each other: which words of the same meaning are the same old word, and which sound stands against which. What
 * comes out are roots, sequences of places, each with what every list has there. A sign that is to say `ge` must then agree
 * with all lists at once, which is worth as much as all of them together.
 */
import { dexp, dlog } from '../kernel/index.ts';
import { distance, has, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';

/** A list does not have the word; it has it, but nothing at this place. */
export const ABSENT = -1;
export const GAP = -2;

export interface Told {
  source: number;
  form: Form;
  share: number;
  mound?: number;
  /** Words of the same meaning have the same number; names have none. */
  means?: number;
}

export interface Root {
  /** Numbers of the words in the lists that it lives on in. */
  known: number[];
  share: number;
  mound?: number;
  /** Per place: whether it is a vowel, and the sound (vowels by quality) in each list, `ABSENT` or `GAP`. */
  vowel: boolean[];
  seg: number[][];
}

/** A vowel by quality alone: length and tone come and go. */
export const plainSound = (code: number): number => {
  const id = code & SEG_MASK;
  return has(id, 'syllabic') ? id & ~3 : id;
};
const isVowel = (id: number): boolean => has(id, 'syllabic');

/** Odds that two sounds of related languages answer each other, against their standing side by side by chance, before anything is known. */
const likely = (a: number, b: number): number => {
  if (isVowel(a) !== isVowel(b)) return 0;
  return 5 * dexp(-distance(a, b) / (isVowel(a) ? 0.16 : 0.12)) + 0.12;
};
/** A sound that has nothing against it. */
const LOST = 0.16;

interface Pairing {
  odds: number;
  /** Places of the first (or -1) with places of the second (or -1). */
  on: [number, number][];
}

/** The best way to lay two words on each other, and its odds against chance. */
function pairUp(a: readonly number[], b: readonly number[], odds: (x: number, y: number) => number): Pairing {
  const n = a.length, m = b.length, w = m + 1;
  const best = new Float64Array((n + 1) * w).fill(-Infinity);
  const from = new Uint8Array((n + 1) * w);
  const gap = dlog(LOST);
  best[0] = 0;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      const at = i * w + j;
      const put = (x: number, way: number): void => {
        if (x > best[at]!) [best[at], from[at]] = [x, way];
      };
      if (i > 0 && j > 0) {
        const o = odds(a[i - 1]!, b[j - 1]!);
        if (o > 0) put(best[at - w - 1]! + dlog(o), 1);
      }
      if (i > 0) put(best[at - w]! + gap, 2);
      if (j > 0) put(best[at - 1]! + gap, 3);
    }
  const on: [number, number][] = [];
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const way = from[i * w + j]!;
    if (way === 1) on.push([--i, --j]);
    else if (way === 2) on.push([--i, -1]);
    else on.push([-1, --j]);
  }
  return { odds: best[n * w + m]!, on: on.reverse() };
}

/** Which sounds answer which between two lists, learnt from words of the same meaning that seem to be the same word. */
function correspondence(pairs: readonly (readonly [number[], number[]])[]): { odds: (x: number, y: number) => number; same: number } {
  let odds = likely;
  let same = 0.3;
  for (let round = 0; round < 4; round++) {
    const n = new Map<number, number>(), left = new Map<number, number>(), right = new Map<number, number>();
    const add = (m: Map<number, number>, k: number, w: number): void => void m.set(k, (m.get(k) ?? 0) + w);
    let sum = 0, kin = 0;
    for (const [a, b] of pairs) {
      const { odds: o, on } = pairUp(a, b, odds);
      const p = same / (same + (1 - same) * dexp(-o));
      kin += p;
      if (p < 0.2) continue;
      for (const [i, j] of on) if (i >= 0 && j >= 0) {
        add(n, a[i]! * 65536 + b[j]!, p);
        add(left, a[i]!, p);
        add(right, b[j]!, p);
        sum += p;
      }
    }
    same = Math.min(0.9, Math.max(0.03, (kin + 1) / (pairs.length + 4)));
    const was = likely;
    odds = (x, y) => {
      const prior = was(x, y);
      if (prior === 0) return 0;
      const l = left.get(x) ?? 0, r = right.get(y) ?? 0;
      // Seen as often as expected, or more; held to what is likely until there are a few cases.
      const free = Math.max(0.02, (r + 0.5) / (sum + 10));
      return ((n.get(x * 65536 + y) ?? 0) + 3 * Math.min(0.6, prior * free)) / ((l + 3) * free);
    };
  }
  return { odds, same };
}

/** Roots from lists. Lists must be given in the order of their numbers; the first is the backbone of the roots. */
export function rootsOf(told: readonly Told[], sources: number): Root[] {
  const sounds = told.map((t) => Array.from(t.form, (_, i) => plainSound(t.form.charCodeAt(i))));
  const roots: Root[] = [];
  const byMeaning = new Map<number, number[]>();
  const place = (k: number): void => {
    const { source, share, mound, means } = told[k]!;
    const seg = sounds[k]!.map((x) => Array.from({ length: sources }, (_, l) => (l === source ? x : ABSENT)));
    if (means !== undefined) (byMeaning.get(means) ?? byMeaning.set(means, []).get(means)!).push(roots.length);
    roots.push({ known: [k], share, ...(mound === undefined ? {} : { mound }), vowel: sounds[k]!.map(isVowel), seg });
  };
  for (let l = 0; l < sources; l++) {
    const mine = told.flatMap((t, k) => (t.source === l && t.form.length > 0 ? [k] : []));
    // Against each list that is there already.
    const tables = Array.from({ length: l }, (_, o) => {
      const pairs: [number[], number[]][] = [];
      for (const k of mine) for (const r of byMeaning.get(told[k]!.means ?? -1) ?? []) {
        const theirs = roots[r]!.known.find((x) => told[x]!.source === o);
        if (theirs !== undefined) pairs.push([sounds[theirs]!, sounds[k]!]);
      }
      return pairs.length >= 12 ? correspondence(pairs) : undefined;
    });
    for (const k of mine) {
      let best = -1, most = 0;
      let on: Pairing['on'] = [];
      for (const r of byMeaning.get(told[k]!.means ?? -1) ?? []) {
        const root = roots[r]!;
        for (const x of root.known) {
          const table = tables[told[x]!.source];
          if (!table || told[x]!.source === l) continue;
          const p = pairUp(sounds[x]!, sounds[k]!, table.odds);
          const sure = p.odds + dlog(table.same / (1 - table.same));
          if (sure > most) {
            [best, most] = [r, sure];
            // Places of that list to places of the root.
            const at = root.seg.flatMap((s, q) => (s[told[x]!.source]! >= 0 ? [q] : []));
            on = p.on.map(([i, j]) => [i < 0 ? -1 : at[i]!, j]);
          }
        }
      }
      if (best < 0) {
        place(k);
        continue;
      }
      // Laid on the root; what the root does not have yet becomes a new place.
      const root = roots[best]!;
      const seg: number[][] = [], vowel: boolean[] = [];
      let q = 0;
      const pass = (until: number): void => {
        for (; q < until; q++) {
          const s = root.seg[q]!.slice();
          if (s[l] === ABSENT) s[l] = GAP;
          seg.push(s);
          vowel.push(root.vowel[q]!);
        }
      };
      for (const [i, j] of on) {
        if (i >= 0) {
          pass(i);
          const s = root.seg[q]!.slice();
          s[l] = j >= 0 ? sounds[k]![j]! : GAP;
          seg.push(s);
          vowel.push(root.vowel[q]!);
          q++;
        } else {
          seg.push(Array.from({ length: sources }, (_, o) => (o === l ? sounds[k]![j]! : root.known.some((x) => told[x]!.source === o) ? GAP : ABSENT)));
          vowel.push(isVowel(sounds[k]![j]!));
        }
      }
      pass(root.seg.length);
      root.seg = seg;
      root.vowel = vowel;
      root.known.push(k);
      root.share = Math.max(root.share, told[k]!.share);
    }
  }
  return roots;
}
