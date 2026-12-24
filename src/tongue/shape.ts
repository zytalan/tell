/**
 * What happens to the shape of a word when people make it, as opposed to what sound laws do to it later: two words grow
 * together, a monster is cut down, a word that has become a tool of grammar loses its weight.
 */
import type { Form, StressRule } from './types.ts';
import { STRESS_BIT, assignStress, stressIndex, syllableCount, syllables, SEG_MASK } from './phon/index.ts';

const isVowel = (code: number): boolean => (code & 0x80) !== 0;

const unstressed = (form: Form): Form => {
  if (stressIndex(form) < 0) return form;
  let out = '';
  for (let i = 0; i < form.length; i++) out += String.fromCharCode(form.charCodeAt(i) & ~STRESS_BIT);
  return out;
};

/** One accent where the language wants it. Under free stress the first accent of the word stays. */
export function settle(form: Form, rule: StressRule): Form {
  if (rule.t === 'none') return unstressed(form);
  if (rule.t !== 'free') return assignStress(unstressed(form), rule);
  const i = stressIndex(form);
  if (i < 0) return assignStress(form, rule);
  return form.slice(0, i + 1) + unstressed(form.slice(i + 1));
}

/** Whether a form has exactly the one accent a word needs, or none in a language without. */
export function accentsOk(form: Form, rule: StressRule): boolean {
  let n = 0;
  for (let i = 0; i < form.length; i++) if ((form.charCodeAt(i) & STRESS_BIT) !== 0) n++;
  return rule.t === 'none' ? n === 0 : n === 1;
}

function tail(form: Form): number {
  let n = 0;
  while (n < form.length && !isVowel(form.charCodeAt(form.length - 1 - n))) n++;
  return n;
}

function head(form: Form): number {
  let n = 0;
  while (n < form.length && !isVowel(form.charCodeAt(n))) n++;
  return n;
}

/**
 * Two words side by side, as they sound when they are said as one: a consonant that ends the one and begins the other is
 * said once, of two vowels that meet the first gives way unless its word would vanish, and heaps of consonants thin out.
 * The accent of the first is dropped if both have one.
 */
export function join(a: Form, b: Form): Form {
  if (a === '' || b === '') return a + b;
  let left = a;
  const x = left.charCodeAt(left.length - 1);
  const y = b.charCodeAt(0);
  if ((x & SEG_MASK) === (y & SEG_MASK)) {
    // The louder one of two equal vowels stays.
    if (isVowel(x) && (x & STRESS_BIT) !== 0) return left + b.slice(1);
    return left.slice(0, -1) + b;
  }
  if (isVowel(x) && isVowel(y) && syllableCount(left) > 1 && (x & STRESS_BIT) === 0) left = left.slice(0, -1);
  while (tail(left) > 1 && tail(left) + head(b) > 3) left = left.slice(0, -1);
  if (tail(left) === 1 && head(b) >= 3) left = left.slice(0, -1);
  return left + b;
}

/**
 * A long word as busy people say it: inner syllables without the accent drop out, those next to the last first, until
 * `most` are left.
 */
export function clip(form: Form, most: number): Form {
  let f = form;
  while (syllableCount(f) > most) {
    const s = syllables(f);
    let k = -1;
    for (let i = s.length - 2; i > 0; i--)
      if (!s[i]!.stressed) {
        k = i;
        break;
      }
    if (k < 0) k = s[s.length - 1]!.stressed ? 0 : s.length - 1;
    const cut = s[k]!;
    f = f.slice(0, cut.from) + f.slice(cut.to);
  }
  return f;
}

/** An ordinary word on its way to a tool of grammar: at most two syllables, and few sounds in them. */
export function worn(form: Form): Form {
  let f = clip(form, 2);
  while (f.length > 5 && tail(f) > 0) f = f.slice(0, -1);
  if (tail(f) > 1) f = f.slice(0, -1);
  return f;
}
