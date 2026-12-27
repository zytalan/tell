/**
 * What the words of a language may look like, and making new ones that sound native.
 *
 * The habits of a language are kept as plain statistics: which consonants begin words, stand between vowels and end
 * words, which vowels follow which, how long words are, where the stress falls. For a founder language they are invented
 * (founders.ts); for every later stage they are learned from the words themselves, so that a language goes on sounding
 * like itself while it changes.
 */
import type { Rng } from '../../kernel/index.ts';
import type { Form, Inventory, Pos, StressRule } from '../types.ts';
import { distance, has, nearest, seg, segs } from './features.ts';
import { LONG_BIT, NASAL_BIT, SEGMENTS, SEG_MASK, STRESS_BIT, TONE_MASK, TONE_SHIFT } from './segments.ts';
import { assignStress, stressIndex, syllableCount } from './syllable.ts';

export type Weighted<T> = [item: T, weight: number][];

export interface Phonotactics {
  /** Consonants at the beginning of words, as whole sequences; '' when the word begins with a vowel. */
  starts: Weighted<Form>;
  /** What stands between two vowels; '' when they touch. */
  middles: Weighted<Form>;
  /** Consonants at the end of words; '' when the word ends in a vowel. */
  ends: Weighted<Form>;
  /** Vowels of the first, of inner and of last syllables. */
  vowels: [first: Weighted<number>, inner: Weighted<number>, last: Weighted<number>];
  /** How much likelier than chance a vowel is after another vowel (harmony) and after a consonant. 1 where not listed. */
  follow: Record<number, Record<number, number>>;
  after: Record<number, Record<number, number>>;
  /** Tones; empty in a language without them. */
  tones: Weighted<number>;
  /** Weights of words with 1, 2, 3 ... syllables. */
  lengths: number[];
  stress: StressRule;
  /** Under free stress: weights of the last, the second last, the third last ... syllable. */
  accent: number[];
  /** What is done to foreign words that do not fit: a vowel put in, or a consonant dropped. */
  mend: { how: 'insert' | 'drop'; vowel: number };
}

// ---------------------------------------------------------------------------------------------------------------
// Coining
// ---------------------------------------------------------------------------------------------------------------

export interface CoinOptions {
  syllables?: number;
  /** Function words and affixes are short, names tend to be long. */
  kind?: Pos;
  /** Words that exist already and must not be made again, for example the set of all forms. */
  taken?: { has(form: Form): boolean };
}

function draw<T>(rng: Rng, items: Weighted<T>, factor?: (item: T) => number): T | undefined {
  let total = 0;
  for (const [x, w] of items) total += factor ? w * factor(x) : w;
  if (!(total > 0)) return items.length > 0 ? items[rng.int(items.length)]![0] : undefined;
  let r = rng.float() * total;
  for (const [x, w] of items) {
    r -= factor ? w * factor(x) : w;
    if (r < 0) return x;
  }
  return items[items.length - 1]![0];
}

const lastCode = (f: Form): number => (f.length > 0 ? f.charCodeAt(f.length - 1) & SEG_MASK : 0);
const samePlace = (a: number, b: number): boolean => {
  const x = SEGMENTS[a & SEG_MASK];
  const y = SEGMENTS[b & SEG_MASK];
  return x?.kind === 'C' && y?.kind === 'C' && x.place === y.place;
};

/** A new word. */
export function coin(rng: Rng, t: Phonotactics, options: CoinOptions = {}): Form {
  for (let attempt = 0; ; attempt++) {
    const form = attemptWord(rng, t, options, attempt);
    if (attempt > 40 || !options.taken?.has(form)) return form;
  }
}

function attemptWord(rng: Rng, t: Phonotactics, options: CoinOptions, attempt: number): Form {
  if (options.kind === 'affix') return coinAffix(rng, t);
  const short = options.kind === 'func' || options.kind === 'pron';
  let n = options.syllables ?? 0;
  if (n <= 0) {
    n = 1 + Math.max(0, rng.weighted(t.lengths));
    if (short && n > 1 && rng.chance(0.75)) n--;
    if (options.kind === 'name' && n < 3 && rng.chance(0.45)) n++;
    // When everything short is taken, words grow.
    if (attempt > 15) n++;
  }
  const start = draw(rng, t.starts, short ? (s) => (s.length > 1 ? 0.3 : 1) : undefined) ?? '';
  let out = start;
  let vowel = 0;
  let tone = 0;
  let onset = start;
  for (let k = 0; k < n; k++) {
    if (k > 0) {
      const long = (vowel & LONG_BIT) !== 0;
      onset =
        draw(rng, t.middles, (m) => {
          // Long vowels avoid closed syllables, and roots avoid two consonants of one place in a row.
          let w = long && m.length > 1 ? 0.35 : 1;
          const c = lastCode(onset);
          if (c && m && (c === lastCode(m) ? !has(c, 'sonorant') : samePlace(c, lastCode(m)))) w *= 0.35;
          return w;
        }) ?? '';
      out += onset;
    }
    const place = k === 0 ? 0 : k === n - 1 ? 2 : 1;
    const before = vowel;
    const c = lastCode(onset);
    vowel = draw(rng, t.vowels[place], (v) => (before ? (t.follow[before]?.[v] ?? 1) : 1) * (c ? (t.after[c]?.[v] ?? 1) : 1)) ?? seg('a');
    if (t.tones.length > 0) tone = k > 0 && rng.chance(0.5) ? tone : (draw(rng, t.tones) ?? 0);
    out += String.fromCharCode(vowel | (tone << TONE_SHIFT));
  }
  const long = (vowel & LONG_BIT) !== 0;
  out += draw(rng, t.ends, (e) => (long && e.length > 1 ? 0.2 : 1) * (e.length > 0 && samePlace(lastCode(onset), e.charCodeAt(0)) ? 0.4 : 1)) ?? '';
  return accented(rng, out, t);
}

/** A bound morpheme: a vowel with at most one of the commoner consonants. */
function coinAffix(rng: Rng, t: Phonotactics): Form {
  const vowel = draw(rng, t.vowels[2], (v) => ((v & LONG_BIT) !== 0 ? 0.2 : 1)) ?? seg('a');
  const common = (list: Weighted<Form>): Weighted<Form> => {
    const single = list.filter(([f]) => f.length === 1);
    const top = Math.max(...single.map(([, w]) => w), 0);
    return single.map(([f, w]) => [f, w > top * 0.25 ? w : 0]);
  };
  const v = String.fromCharCode(vowel);
  const ends = common(t.ends);
  if (ends.length > 0 && rng.chance(0.42)) return v + (draw(rng, ends) ?? '');
  if (rng.chance(0.15)) return v;
  return (draw(rng, common(t.middles)) ?? '') + v;
}

/** Put the stress where the language wants it in a new word. */
function accented(rng: Rng, form: Form, t: Phonotactics): Form {
  if (t.stress.t !== 'free') return assignStress(form, t.stress);
  const n = syllableCount(form);
  const fromEnd = Math.max(0, rng.weighted(t.accent.slice(0, n)));
  let k = 0;
  for (let i = form.length - 1; i >= 0; i--) {
    const c = form.charCodeAt(i);
    if ((c & 0x80) === 0) continue;
    if (k++ === fromEnd) return form.slice(0, i) + String.fromCharCode(c | STRESS_BIT) + form.slice(i + 1);
  }
  return form;
}

// ---------------------------------------------------------------------------------------------------------------
// Learning
// ---------------------------------------------------------------------------------------------------------------

const WEAKEST = segs('ə ɨ ɯ ɐ i e u a o');

const byText = (a: Form, b: Form): number => (a < b ? -1 : a > b ? 1 : 0);
const byNumber = (a: number, b: number): number => a - b;
/** The commonest first; of two that are equally common the one with the lower number. */
const byWeight = (a: readonly [id: number, w: number], b: readonly [id: number, w: number]): number => b[1] - a[1] || a[0] - b[0];
const table = (m: Map<Form, number>): Weighted<Form> => [...m].sort((a, b) => b[1] - a[1] || byText(a[0], b[0]));
const add = (m: Map<Form, number>, k: Form): void => void m.set(k, (m.get(k) ?? 0) + 1);

/** The sounds of a tally by id, in ascending order, with their numbers. */
function counted(tally: Uint32Array): [id: number, n: number][] {
  const out: [number, number][] = [];
  for (let id = 0; id < tally.length; id++) if (tally[id]! > 0) out.push([id, tally[id]!]);
  return out;
}

/** How often a pair is seen compared with chance, pulled towards 1 where there is little to go by. */
function ratios(pairs: Uint32Array, left: Uint32Array, right: Uint32Array, total: number): Record<number, Record<number, number>> {
  const out: Record<number, Record<number, number>> = {};
  const seconds = counted(right);
  for (const [a, na] of counted(left)) {
    let row: Record<number, number> | undefined;
    for (const [b, nb] of seconds) {
      const chance = (na * nb) / total;
      const f = (pairs[a * 256 + b]! + 0.7) / (chance + 0.7);
      if (f < 0.75 || f > 1.35) (row ??= out[a] = {})[b] = f > 4 ? 4 : f;
    }
  }
  return out;
}

// Tallies of `learn`, by sound and by pair of sounds; cleared at the beginning of each lesson.
const FIRST = new Uint32Array(256);
const INNER = new Uint32Array(256);
const LAST = new Uint32Array(256);
const ANYWHERE = new Uint32Array(256);
const ONSET = new Uint32Array(256);
const VOWEL_VOWEL = new Uint32Array(256 * 256);
const ONSET_VOWEL = new Uint32Array(256 * 256);
const TONE = new Uint32Array((TONE_MASK >> TONE_SHIFT) + 1);

/** The habits of a language as they show in its words. */
export function learn(forms: readonly Form[], stress: StressRule): Phonotactics {
  const starts = new Map<Form, number>();
  const middles = new Map<Form, number>();
  const ends = new Map<Form, number>();
  for (const t of [FIRST, INNER, LAST, ANYWHERE, ONSET, VOWEL_VOWEL, ONSET_VOWEL, TONE]) t.fill(0);
  const lengths: number[] = [];
  const accent: number[] = [];
  let toned = 0;
  let nVowels = 0;
  let nPairs = 0;
  for (const f of forms) {
    const n = syllableCount(f);
    if (n === 0) continue;
    while (lengths.length < n) lengths.push(0);
    lengths[n - 1]!++;
    let from = 0;
    let k = 0;
    let before = 0;
    for (let i = 0; i < f.length; i++) {
      const c = f.charCodeAt(i);
      if ((c & 0x80) === 0) continue;
      const v = c & SEG_MASK;
      add(k === 0 ? starts : middles, f.slice(from, i));
      (k === 0 ? FIRST : k === n - 1 ? LAST : INNER)[v]!++;
      ANYWHERE[v]!++;
      nVowels++;
      if (before) {
        VOWEL_VOWEL[before * 256 + v]!++;
        nPairs++;
      }
      if (i > from) {
        const onset = f.charCodeAt(i - 1) & SEG_MASK;
        ONSET[onset]!++;
        ONSET_VOWEL[onset * 256 + v]!++;
      }
      const tone = (c & TONE_MASK) >> TONE_SHIFT;
      TONE[tone]!++;
      if (tone > 0) toned++;
      if ((c & STRESS_BIT) !== 0) {
        while (accent.length < n - k) accent.push(0);
        accent[n - 1 - k]!++;
      }
      before = v;
      from = i + 1;
      k++;
    }
    add(ends, f.slice(from));
  }
  const all = counted(ANYWHERE);
  const vowelTable = (tally: Uint32Array): Weighted<number> => {
    // Every vowel of the language may turn up anywhere, if rarely, unless this place has vowels enough to show that it may not.
    let seen = 0;
    for (const n of tally) seen += n;
    if (seen >= 60) return counted(tally).sort(byWeight);
    return all.map(([v, w]): [number, number] => [v, tally[v]! + (w / Math.max(1, nVowels)) * 8]).sort(byWeight);
  };
  const endTable = table(ends);
  const open = endTable.find(([f]) => f === '')?.[1] ?? 0;
  const fill = WEAKEST.find((v) => ANYWHERE[v]! > 0.04 * nVowels) ?? all.slice().sort(byWeight)[0]?.[0] ?? seg('a');
  return {
    starts: table(starts),
    middles: table(middles),
    ends: endTable,
    vowels: [vowelTable(FIRST), vowelTable(INNER), vowelTable(LAST)],
    follow: ratios(VOWEL_VOWEL, ANYWHERE, ANYWHERE, Math.max(1, (nVowels * nVowels) / Math.max(1, nPairs))),
    after: ratios(ONSET_VOWEL, ONSET, ANYWHERE, Math.max(1, nVowels)),
    tones: toned > 0.3 * nVowels ? counted(TONE).sort(byWeight).filter(([t]) => t > 0) : [],
    lengths,
    stress,
    accent: accent.length > 0 ? accent : [0, 1],
    mend: { how: open > 0.35 * forms.length ? 'insert' : 'drop', vowel: fill },
  };
}

/** Which sounds a set of words uses, the commonest first. `freq` weighs the words by how often they are said. */
export function inventoryOf(forms: readonly Form[], freq?: ArrayLike<number>): Inventory {
  const n = new Float64Array(256);
  const tones = new Set<number>();
  let total = 0;
  forms.forEach((f, k) => {
    const w = freq?.[k] ?? 1;
    for (let i = 0; i < f.length; i++) {
      const c = f.charCodeAt(i);
      n[c & SEG_MASK] = n[c & SEG_MASK]! + w;
      total += w;
      if ((c & TONE_MASK) !== 0) tones.add((c & TONE_MASK) >> TONE_SHIFT);
    }
  });
  const segments: Inventory['segments'] = [];
  for (let id = 1; id < 256; id++) if (n[id]! > 0) segments.push({ seg: id, share: n[id]! / total });
  segments.sort((a, b) => b.share - a.share || a.seg - b.seg);
  const ids = segments.map((s) => s.seg);
  return {
    segments,
    consonants: ids.filter((s) => s < 0x80),
    vowels: ids.filter((s) => s >= 0x80),
    tones: [...tones].sort(byNumber),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Borrowing
// ---------------------------------------------------------------------------------------------------------------

const S = segs('s ʃ ʂ ɕ z');

/** The native sound a foreign one is heard as. A vowel that is long or nasal keeps that only if the borrowers know it. */
function hear(id: number, consonants: readonly number[], vowels: readonly number[]): number {
  return id < 0x80 ? nearest(id, consonants) : nearest(id, vowels);
}

/** The sequences and sounds of a language, against which every foreign word is held. */
interface Native {
  starts: ReadonlySet<Form>;
  middles: ReadonlySet<Form>;
  ends: ReadonlySet<Form>;
  consonants: readonly number[];
  vowels: readonly number[];
}

const natives = new WeakMap<Phonotactics, Native>();

function nativeTo(t: Phonotactics): Native {
  let n = natives.get(t);
  if (!n) {
    const forms = (list: Weighted<Form>): Set<Form> => new Set(list.map(([f]) => f));
    n = {
      starts: forms(t.starts),
      middles: forms(t.middles),
      ends: forms(t.ends),
      consonants: [...new Set([...t.starts, ...t.middles, ...t.ends].flatMap(([f]) => [...f].map((c) => c.charCodeAt(0) & SEG_MASK)))].sort(byNumber),
      vowels: [...new Set(t.vowels.flatMap((l) => l.map(([v]) => v)))].sort(byNumber),
    };
    natives.set(t, n);
  }
  return n;
}

/**
 * A foreign word in native mouths: every sound becomes the nearest one the language has, sequences it does not have are
 * broken up or cut, and the word gets a native accent.
 */
export function adapt(form: Form, t: Phonotactics): Form {
  const { starts: startSet, middles: middleSet, ends: endSet, consonants, vowels } = nativeTo(t);
  if (vowels.length === 0) return form;

  // Sounds.
  const heard: number[] = [];
  for (let i = 0; i < form.length; i++) {
    const c = form.charCodeAt(i);
    const id = c & SEG_MASK;
    if (id >= 0x80) {
      const v = hear(id, consonants, vowels);
      heard.push(v | (c & STRESS_BIT));
      // A nasal vowel is heard as vowel and nasal where there are no nasal vowels.
      if ((id & NASAL_BIT) !== 0 && (v & NASAL_BIT) === 0) {
        const n = nearest(seg('n'), consonants);
        if (n > 0 && has(n, 'nasal')) heard.push(n);
      }
      continue;
    }
    const n = consonants.length > 0 ? hear(id, consonants, vowels) : -1;
    // Throat sounds that have no counterpart are not heard at all, nor is one half of a long consonant.
    if (n < 0 || (has(id, 'guttural') && distance(id, n) > 0.25)) continue;
    if (heard[heard.length - 1] === n && !middleSet.has(String.fromCharCode(n, n))) continue;
    heard.push(n);
  }

  // Sequences.
  const fill = t.mend.vowel;
  const mend = (cluster: number[], place: 'start' | 'middle' | 'end'): number[] => {
    const text = String.fromCharCode(...cluster);
    if (cluster.length === 0) return cluster;
    if (place === 'start' ? startSet.has(text) : place === 'end' ? endSet.has(text) : middleSet.has(text)) return cluster;
    if (cluster.length === 1) {
      if (place === 'middle') return cluster;
      // A single consonant that cannot stand here is propped up with a vowel or, at the end, given up.
      if (place === 'start') return startSet.has('') ? [fill, ...cluster] : cluster;
      return t.mend.how === 'insert' ? [...cluster, fill] : [];
    }
    if (place === 'start' && S.includes(cluster[0]!) && has(cluster[1]!, 'stop') && middleSet.has(String.fromCharCode(...cluster.slice(0, 2))))
      return [fill, ...cluster.slice(0, 2), ...(cluster.length > 2 ? mend(cluster.slice(2), 'middle') : [])];
    if (t.mend.how === 'drop' && place !== 'start') {
      // The consonant that says least goes first.
      const weak = cluster.map((c): number => (has(c, 'guttural') ? 0 : has(c, 'glide') ? 1 : has(c, 'stop') ? 2 : has(c, 'liquid') ? 3 : 4));
      const drop = weak.indexOf(Math.min(...weak));
      return mend(cluster.filter((_, k) => k !== drop), place);
    }
    if (place === 'end') {
      const rest = cluster.slice(1);
      return [cluster[0]!, ...(middleSet.has(String.fromCharCode(...cluster.slice(0, 2))) ? [cluster[1]!, fill, ...mend(rest.slice(1), 'end')] : [fill, ...mend(rest, 'end')])];
    }
    const head = cluster[0]!;
    const rest = mend(cluster.slice(1), 'middle');
    return [head, fill, ...rest];
  };
  const out: number[] = [];
  let cluster: number[] = [];
  let first = true;
  for (const c of heard) {
    if ((c & 0x80) === 0) {
      cluster.push(c);
      continue;
    }
    out.push(...mend(cluster, first ? 'start' : 'middle'), c);
    cluster = [];
    first = false;
  }
  if (!first) out.push(...mend(cluster, 'end'));
  else out.push(...cluster.flatMap((c) => [c, fill]));

  // Accent and tone.
  let s = String.fromCharCode(...out);
  if (t.stress.t === 'none') s = assignStress(s, t.stress);
  else if (t.stress.t !== 'free' || stressIndex(s) < 0) s = assignStress(s, t.stress);
  if (t.tones.length === 0) return s;
  // Speakers of tone languages hear a foreign accent as a high tone and the rest as low.
  const level = (want: number): number => t.tones.find(([x]) => x === want)?.[0] ?? t.tones[0]![0];
  const loud = stressIndex(form) < 0 ? -1 : [...form].filter((c, i) => (c.charCodeAt(0) & 0x80) !== 0 && i < stressIndex(form)).length;
  let k = 0;
  return [...s]
    .map((ch) => {
      const c = ch.charCodeAt(0);
      if ((c & 0x80) === 0) return ch;
      return String.fromCharCode((c & ~TONE_MASK) | (level(k++ === loud ? 1 : 2) << TONE_SHIFT));
    })
    .join('');
}
