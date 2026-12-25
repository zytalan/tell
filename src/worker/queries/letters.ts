/** A word sound by sound, so that a drawing can follow each of them through a change. */
import { align, ipa, ipaOf, SEG_MASK, STRESS_BIT, TONE_MASK } from '../../tongue/phon/index.ts';
import type { Form } from '../../tongue/types.ts';
import type { Step } from './rich.ts';

/** The letters each sound has in phonetic notation. The mark of stress is left out: it belongs to a syllable, not a sound. */
export function lettersOf(form: Form): { ipa: string; stress: boolean; loud: boolean }[] {
  const full = ipa(form);
  const out: { ipa: string; stress: boolean; loud: boolean }[] = [];
  let at = 0;
  for (let i = 0; i < form.length; i++) {
    const stress = full[at] === 'ˈ';
    if (stress || full[at] === '.') at++;
    const from = at;
    const code = form.charCodeAt(i);
    const sign = ipaOf(code);
    // The second half of a long consonant is written as length.
    at += full.startsWith(sign, at) ? sign.length : 1;
    out.push({ ipa: full.slice(from, at), stress, loud: (code & STRESS_BIT) !== 0 });
  }
  return out;
}

/** What a sound is, without the stress of its syllable. */
const plain = (code: number): number => code & (SEG_MASK | TONE_MASK);

/** The sounds of a word on one side of a change. `other` says which of the other side each answers, -1 for none. */
function side(form: Form, there: Form, other: readonly number[]): Step[] {
  // The accent has moved if the vowel that bears it did not bear it on the other side; the mark itself wanders with every
  // consonant that comes or goes.
  const bears = [...form].findIndex((c) => (c.charCodeAt(0) & STRESS_BIT) !== 0);
  const moved = bears >= 0 && other[bears]! >= 0 && (there.charCodeAt(other[bears]!) & STRESS_BIT) === 0;
  return lettersOf(form).map((l, i) => ({
    ipa: l.ipa, from: other[i]!, fresh: other[i]! < 0 || plain(form.charCodeAt(i)) !== plain(there.charCodeAt(other[i]!)),
    ...(l.stress ? { stress: moved ? 'moved' as const : 'kept' as const } : {}), ...(l.loud ? { loud: true as const } : {}),
  }));
}

/** A word before and after a change, with the sounds that answer each other. */
export function change(before: Form, after: Form): { before: Step[]; after: Step[] } {
  const [there, back]: [number[], number[]] = [[], []];
  for (const [a, b] of align(before, after)) {
    const [i, j] = [there.length, back.length];
    if (a !== null) there.push(b === null ? -1 : j);
    if (b !== null) back.push(a === null ? -1 : i);
  }
  return { before: side(before, after, there), after: side(after, before, back) };
}

/** A word as it stands at the beginning of its way. */
export const still = (form: Form): Step[] => lettersOf(form).map((l, i) => ({ ipa: l.ipa, from: i, fresh: false, ...(l.stress ? { stress: 'kept' as const } : {}), ...(l.loud ? { loud: true as const } : {}) }));
