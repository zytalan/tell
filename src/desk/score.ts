/** How much of what was believed is so. For experiments, tests and the end of the game; this file may open the truth. */
import { distance, has, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { Truth } from './truth.ts';
import { lexis } from './lexis.ts';
import type { Evidence, SignList, Text } from './types.ts';
import type { Reading } from './reader.ts';

/** Main consonant and vowel of what a sign says; 0 where there is none. */
function core(f: Form): [consonant: number, vowel: number] {
  let c = 0, v = 0;
  for (let i = 0; i < f.length; i++) {
    const id = f.charCodeAt(i) & SEG_MASK;
    if (has(id, 'syllabic')) v ||= id & ~3;
    else c ||= id;
  }
  return [c, v];
}

/** Alike enough that somebody who says it so would be understood: the same place and nearly the same manner, the next vowel at most. */
export const near = (a: number, b: number, limit: number): boolean => (a === 0 || b === 0 ? a === b : distance(a, b) <= limit);

export interface SortScore {
  /** Share of specimens that are the main sign of their type; share that stand in the main type of their sign; types and signs. */
  pure: number;
  whole: number;
  types: number;
  signs: number;
}

export function scoreSorting(truth: Truth, list: SignList): SortScore {
  const { sign } = truth.open();
  const a = new Map<number, Map<number, number>>(), b = new Map<number, Map<number, number>>();
  let n = 0;
  const add = (m: Map<number, Map<number, number>>, x: number, y: number): void => {
    const row = m.get(x) ?? m.set(x, new Map()).get(x)!;
    row.set(y, (row.get(y) ?? 0) + 1);
  };
  list.typeOf.forEach((t, i) => {
    if (t < 0) return;
    n++;
    add(a, t, sign[i]!);
    add(b, sign[i]!, t);
  });
  const main = (m: Map<number, Map<number, number>>): number => [...m.values()].reduce((x, r) => x + Math.max(...r.values()), 0) / Math.max(1, n);
  return { pure: main(a), whole: main(b), types: a.size, signs: b.size };
}

/** For each type the sound it has most often in these texts, and how often, as the scribes meant it. */
export function soundsOfTypes(truth: Truth, list: SignList): Map<number, { form: Form; uses: number; word: boolean }> {
  const { reading } = truth.open();
  const by = new Map<number, Map<string, number>>();
  list.typeOf.forEach((t, i) => {
    if (t < 0) return;
    const r = reading[i]!;
    const key = r.t === 'sound' ? r.form : r.t === 'word' ? `\u0000${r.concept}` : `\u0001${r.t}`;
    const m = by.get(t) ?? by.set(t, new Map()).get(t)!;
    m.set(key, (m.get(key) ?? 0) + 1);
  });
  return new Map([...by].map(([t, m]) => {
    const [key, uses] = [...m].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0]!;
    const word = key.startsWith('\u0000') || key.startsWith('\u0001');
    return [t, { form: word ? '' : key, uses, word }];
  }));
}

export interface ReadingScore {
  /** Of the signs for sounds: share whose consonant, vowel, both are right, and both weighted by use. */
  consonants: number;
  vowels: number;
  signs: number;
  bySigns: number;
  /** Words the student says it knows, how many of them are so, and how many could be. */
  claimed: number;
  right: number;
  could: number;
  /** The same by use in the texts. */
  claimedUse: number;
  rightUse: number;
  couldUse: number;
  allUse: number;
}

export function scoreReading(e: Evidence, truth: Truth, list: SignList, texts: readonly Text[], a: Pick<Reading, 'values' | 'equations'>): ReadingScore {
  const s = truth.open();
  const sounds = soundsOfTypes(truth, list);
  let n = 0, c = 0, v = 0, both = 0, use = 0, used = 0;
  for (const [t, said] of a.values) {
    const x = sounds.get(t);
    if (!x || x.word) continue;
    const [c1, v1] = core(x.form), [c2, v2] = core(said.form);
    const okC = near(c1, c2, 0.25), okV = near(v1, v2, 0.2);
    n++;
    if (okC) c++;
    if (okV) v++;
    if (okC && okV) [both, used] = [both + 1, used + x.uses];
    use += x.uses;
  }
  // A word of the texts is known by the first place where it stands.
  const first = new Map<string, number>();
  for (const t of texts) for (const w of t.words) if (!w.types.includes(-1) && !first.has(w.types.join('-'))) first.set(w.types.join('-'), w.signs[0]!);
  const wordAt = (key: string) => {
    const sp = first.get(key);
    if (sp === undefined) return undefined;
    const { piece, block } = e.specimens[sp]!;
    return s.blocks[piece]![block]!.words[s.word[sp]!];
  };
  const known = new Set(s.known);
  const places = new Set(s.mounds);
  let claimed = 0, right = 0, could = 0, claimedUse = 0, rightUse = 0, couldUse = 0, allUse = 0;
  const said = new Map(a.equations.map((q) => [q.word, q]));
  for (const x of lexis(texts)) {
    const w = wordAt(x.key);
    allUse += x.count;
    if (w && ((w.lexeme >= 0 && known.has(w.lexeme)) || (w.name?.t === 'settlement' && places.has(w.name.id)))) [could, couldUse] = [could + 1, couldUse + x.count];
    const q = said.get(x.key);
    if (!q) continue;
    [claimed, claimedUse] = [claimed + 1, claimedUse + x.count];
    const ok = w && (q.known !== undefined ? s.known[q.known] === w.lexeme : w.name?.t === 'settlement' && w.name.id === s.mounds[q.mound!]);
    if (ok) [right, rightUse] = [right + 1, rightUse + x.count];
  }
  const share = (x: number, y: number): number => (y > 0 ? x / y : 0);
  return { consonants: share(c, n), vowels: share(v, n), signs: share(both, n), bySigns: share(used, use), claimed, right, could, claimedUse, rightUse, couldUse, allUse };
}
