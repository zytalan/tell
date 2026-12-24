/**
 * How two pieces become one word. This is all that ever happens "by rule of grammar" to an ending: it is stuck on, once, in
 * the year it becomes bound. Everything that follows is done to the whole word by the sound laws.
 */
import type { Rng } from '../../kernel/index.ts';
import { SEG_MASK, STRESS_BIT, assignStress, seg, syllableCount } from '../phon/index.ts';
import type { Form, StressRule } from '../types.ts';

const J = String.fromCharCode(seg('j'));
const W = String.fromCharCode(seg('w'));
const HIGH_FRONT = new Set(['i', 'iː'].map(seg));
const HIGH_BACK = new Set(['u', 'uː'].map(seg));

export const isVowel = (code: number): boolean => (code & 0x80) !== 0;
const long = (code: number): boolean => (code & 1) !== 0;
const chr = (code: number): string => String.fromCharCode(code);

/** The form without its accent; tones stay. */
export function unstressed(form: Form): Form {
  let i = 0;
  while (i < form.length && (form.charCodeAt(i) & STRESS_BIT) === 0) i++;
  if (i === form.length) return form;
  let out = form.slice(0, i);
  for (; i < form.length; i++) out += chr(form.charCodeAt(i) & ~STRESS_BIT);
  return out;
}

/**
 * Two pieces side by side as they are said in one breath: equal sounds are said once, a high vowel before another vowel
 * becomes a glide, any other unstressed vowel gives way to the vowel that follows. A piece never loses its only vowel.
 */
export function meet(a: Form, b: Form): Form {
  if (a === '' || b === '') return a + b;
  const x = a.charCodeAt(a.length - 1);
  const y = b.charCodeAt(0);
  if (!isVowel(x) || !isVowel(y)) return x === y ? a + b.slice(1) : a + b;
  const head = a.slice(0, -1);
  if ((x & SEG_MASK & ~1) === (y & SEG_MASK & ~1)) return head + chr(x | (y & (STRESS_BIT | 1))) + b.slice(1);
  const stressed = (x & STRESS_BIT) !== 0;
  if (!stressed && head !== '') {
    if (HIGH_FRONT.has(x & SEG_MASK)) return head + J + b;
    if (HIGH_BACK.has(x & SEG_MASK)) return head + W + b;
    if (syllableCount(a) > 1) return head + b;
  }
  // "ˈta" and "in" make "ˈtan": the vowel of the lighter piece goes when a consonant remains of it.
  if (b.length > 1 && (y & STRESS_BIT) === 0 && syllableCount(b) === 1) return a + b.slice(1);
  return a + b;
}

/** Stem and affix as one word, with the accent where the language puts it in that year. */
export function join(stem: Form, affix: Form, side: 'prefix' | 'suffix', stress: StressRule): Form {
  return assignStress(side === 'suffix' ? meet(stem, affix) : meet(affix, stem), stress);
}

/**
 * A small word on the way to becoming an ending, as it sounds when nobody pays attention to it: without accent, without
 * length, and often without one of its ends.
 */
export function wornDown(rng: Rng, form: Form, side: 'prefix' | 'suffix'): Form {
  let f = '';
  for (let i = 0; i < form.length; i++) {
    const c = form.charCodeAt(i) & ~STRESS_BIT;
    f += chr(isVowel(c) && long(c) ? c & ~1 : c);
  }
  const vowels = (): number[] => [...f].flatMap((ch, i) => (isVowel(ch.charCodeAt(0)) ? [i] : []));
  // One syllable of three is always lost, one of two as often as not.
  for (let n = vowels().length; n > 1; n--) {
    if (n === 2 && f.length <= 4 && rng.chance(0.4)) break;
    const v = vowels();
    const first = v[0]!;
    const second = v[1]!;
    const last = v[v.length - 1]!;
    const before = v[v.length - 2]!;
    const cuts: [Form, number][] = [
      // kara > kar, ka, ra, ara
      [f.slice(0, last), before + 1 === last ? 0 : 3],
      [f.slice(0, before + 1), 3],
      [f.slice(first + 1), first + 1 === second ? 0 : 2],
    ];
    f = cuts[Math.max(0, rng.weighted(cuts.map((c) => c[1])))]![0];
    // A cluster that has come to stand at the edge keeps one consonant.
    f = trimEdges(f);
  }
  f = trimEdges(f);
  // -kar > -ka, -ar
  if (f.length === 3 && !isVowel(f.charCodeAt(0)) && !isVowel(f.charCodeAt(2)) && rng.chance(0.65)) f = rng.chance(0.4) ? f.slice(1) : f.slice(0, 2);
  // -ka > -a, now and then
  if (f.length === 2 && !isVowel(f.charCodeAt(0)) && rng.chance(0.12)) f = f.slice(1);
  return f;
}

function trimEdges(f: Form): Form {
  let out = f;
  while (out.length > 2 && !isVowel(out.charCodeAt(0)) && !isVowel(out.charCodeAt(1))) out = out.slice(1);
  while (out.length > 2 && !isVowel(out.charCodeAt(out.length - 1)) && !isVowel(out.charCodeAt(out.length - 2))) out = out.slice(0, -1);
  return out;
}
