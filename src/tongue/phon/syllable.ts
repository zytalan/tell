/**
 * Syllables, weight and stress.
 *
 * Every vowel is the centre of one syllable; a diphthong is a vowel with a glide (aj, we), so counting vowels counts
 * syllables. Of the consonants between two vowels the second syllable takes as many as can begin one, the rest close the
 * first: pa.tra, par.ta, as.tra. Without knowledge of the language that is decided by sonority; with it, by how the
 * words of the language begin.
 */
import type { Form, StressRule } from '../types.ts';
import { SEGMENTS, SEG_MASK, STRESS_BIT } from './segments.ts';
import { has, seg } from './features.ts';

export interface Syllable {
  /** Segments [from, to) of the form. */
  from: number;
  to: number;
  /** Index of the vowel. */
  nucleus: number;
  /** Long vowel, or closed by a consonant. */
  heavy: boolean;
  stressed: boolean;
}

/** 1 for consonants that can stand before a liquid or a glide in one onset, 2 for those that only take a glide. */
const HEAD = new Uint8Array(256);
/** 1 for liquids, 2 for glides. */
const TAIL = new Uint8Array(256);
const CORONAL_STOP = new Uint8Array(256);
for (const s of SEGMENTS) {
  if (!s || s.kind === 'V') continue;
  if (has(s.id, 'glide')) TAIL[s.id] = 2;
  else if (has(s.id, 'liquid')) TAIL[s.id] = 1;
  else if (has(s.id, 'nasal')) HEAD[s.id] = 2;
  else if (!has(s.id, 'guttural')) HEAD[s.id] = 1;
  if (has(s.id, 'coronal') && !has(s.id, 'continuant') && !has(s.id, 'nasal')) CORONAL_STOP[s.id] = 1;
}

/** Whether two consonants can begin a syllable together by general rules: obstruent + liquid or glide, but not tl. */
export function onsetPair(a: number, b: number): boolean {
  const h = HEAD[a & SEG_MASK]!;
  const t = TAIL[b & SEG_MASK]!;
  if (h === 0 || t === 0) return false;
  if (t === 1) return h === 1 && !(CORONAL_STOP[a & SEG_MASK] === 1 && has(b, 'lateral'));
  return true;
}

/**
 * Whether a syllable begins between b[i - 1] and b[i]. Works on segment codes with 0 at both ends of a word, so that the
 * rule engine can ask about any place without cutting the word up first.
 */
export function breakBefore(b: ArrayLike<number>, i: number): boolean {
  const before = b[i - 1]!;
  const c = b[i]!;
  if (before === 0 || c === 0) return true;
  if ((c & 0x80) !== 0) return (before & 0x80) !== 0;
  const after = b[i + 1]!;
  if (after === 0) return false;
  let last: boolean;
  if ((after & 0x80) !== 0) last = (before & 0x80) !== 0 || !onsetPair(before, c);
  else last = (b[i + 2]! & 0x80) !== 0 && onsetPair(c, after);
  if (!last) return false;
  // Consonants at the beginning of a word all belong to the first syllable.
  for (let k = i - 1; b[k] !== 0; k--) if ((b[k]! & 0x80) !== 0) return true;
  return false;
}

/** Whether the vowel at b[i] is long or its syllable is closed. */
export function heavyAt(b: ArrayLike<number>, i: number): boolean {
  const c = b[i]!;
  if ((c & 0x80) === 0) return false;
  if ((c & 1) !== 0) return true;
  const next = b[i + 1]!;
  return next !== 0 && (next & 0x80) === 0 && !breakBefore(b, i + 1);
}

function codes(form: Form): number[] {
  const b = [0];
  for (let i = 0; i < form.length; i++) b.push(form.charCodeAt(i));
  b.push(0, 0);
  return b;
}

/**
 * The syllables of a form. `starts` holds the consonant sequences with which words of the language begin; when it is
 * given, it decides what may open a syllable.
 */
export function syllables(form: Form, starts?: ReadonlySet<Form>): Syllable[] {
  const b = codes(form);
  const nuclei: number[] = [];
  for (let i = 1; i <= form.length; i++) if ((b[i]! & 0x80) !== 0) nuclei.push(i);
  const out: Syllable[] = [];
  let from = 1;
  nuclei.forEach((n, k) => {
    const next = nuclei[k + 1];
    let to = form.length + 1;
    if (next !== undefined) {
      to = next;
      if (starts) {
        // The longest stretch before the next vowel that begins some word; one consonant always goes over.
        if (next - n > 1) to = next - 1;
        for (let j = n + 1; j < to; j++) if (starts.has(form.slice(j - 1, next - 1))) to = j;
      } else {
        for (let j = n + 1; j < next; j++)
          if (breakBefore(b, j)) {
            to = j;
            break;
          }
      }
    }
    out.push({
      from: from - 1,
      to: to - 1,
      nucleus: n - 1,
      heavy: (b[n]! & 1) !== 0 || to > n + 1,
      stressed: (b[n]! & STRESS_BIT) !== 0,
    });
    from = to;
  });
  return out;
}

/** Number of vowels. */
export function syllableCount(form: Form): number {
  let n = 0;
  for (let i = 0; i < form.length; i++) if ((form.charCodeAt(i) & 0x80) !== 0) n++;
  return n;
}

/** Index of the stressed vowel, or -1. */
export function stressIndex(form: Form): number {
  for (let i = 0; i < form.length; i++) if ((form.charCodeAt(i) & STRESS_BIT) !== 0) return i;
  return -1;
}

/** The word last read by `read`: its codes with 0 at both ends, their number, and where its vowels are. */
const scratch = new Uint16Array(256);
let size = 0;
const vowelAt = new Uint8Array(256);

/** Lay a form out for the questions below. Returns the number of its vowels. */
function read(form: Form): number {
  size = Math.min(form.length, 250);
  let n = 0;
  scratch[0] = 0;
  for (let i = 0; i < size; i++) {
    const c = form.charCodeAt(i);
    scratch[i + 1] = c;
    if ((c & 0x80) !== 0) vowelAt[n++] = i;
  }
  scratch[size + 1] = 0;
  scratch[size + 2] = 0;
  return n;
}

/** Of the word last read, with `n` vowels: the vowel number `k` from the end, or the first one when there are fewer. */
const fromEnd = (n: number, k: number): number => vowelAt[Math.max(0, n - 1 - k)]!;

/** Of the word last read, with `n` vowels: the last heavy one among the last three, or -1. */
function heavyOne(n: number): number {
  for (let k = 0; k < Math.min(3, n); k++) {
    const i = vowelAt[n - 1 - k]!;
    const long = (scratch[i + 1]! & 1) !== 0;
    // A single consonant at the end of the word does not make its syllable heavy, as in Arabic or Latin.
    if (k === 0 ? long || size - i > 2 : heavyAt(scratch, i + 1)) return i;
  }
  return -1;
}

const fallback = (n: number, f: StressRule['fallback']): number => (f === 'initial' ? vowelAt[0]! : fromEnd(n, f === 'antepenult' ? 2 : 1));

/** Index of the vowel that a rule stresses in a form, or -1 for a form without vowels or a language without stress. */
export function stressTarget(form: Form, rule: StressRule): number {
  if (rule.t === 'none') return -1;
  const n = read(form);
  return n === 0 ? -1 : wanted(n, rule);
}

/** The vowel that a rule stresses in the word last read, which has `n` vowels. */
function wanted(n: number, rule: StressRule): number {
  switch (rule.t) {
    case 'initial':
      return vowelAt[0]!;
    case 'final':
      return fromEnd(n, 0);
    case 'penult':
      return fromEnd(n, 1);
    case 'antepenult':
      return fromEnd(n, 2);
    case 'weight': {
      const heavy = heavyOne(n);
      return heavy >= 0 ? heavy : fallback(n, rule.fallback);
    }
    case 'free':
      return fallback(n, rule.fallback);
    case 'none':
      return -1;
  }
}

/** Move the stress to where the rule wants it. Under free stress a word keeps the accent it has. */
export function assignStress(form: Form, rule: StressRule): Form {
  const now = stressIndex(form);
  if (rule.t === 'free' && now >= 0) return form;
  const want = stressTarget(form, rule);
  if (want === now) return form;
  let out = '';
  for (let i = 0; i < form.length; i++) {
    const c = form.charCodeAt(i) & ~STRESS_BIT;
    out += String.fromCharCode(i === want ? c | STRESS_BIT : c);
  }
  return out;
}

const RULES: readonly StressRule[] = [
  { t: 'initial' },
  { t: 'final' },
  { t: 'penult' },
  { t: 'antepenult' },
  { t: 'weight', fallback: 'penult' },
  { t: 'weight', fallback: 'antepenult' },
  { t: 'weight', fallback: 'initial' },
];

/** Share of words of two and more syllables that each of some rules stresses correctly; 1 when there are none. */
function stressFits(forms: readonly Form[], rules: readonly StressRule[]): number[] {
  const ok = rules.map(() => 0);
  let n = 0;
  for (const f of forms) {
    const vowels = read(f);
    if (vowels < 2) continue;
    n++;
    const is = stressIndex(f);
    for (let k = 0; k < rules.length; k++) if (wanted(vowels, rules[k]!) === is) ok[k]!++;
  }
  return ok.map((x) => (n === 0 ? 1 : x / n));
}

/**
 * The rule that describes where the words of a language are stressed now. Sound laws leave the accent on its vowel, so a
 * rule can stop being true: once final vowels are lost, penultimate stress has become final, or unpredictable. The old
 * rule is kept as long as it accounts for most words.
 */
export function describeStress(forms: readonly Form[], old: StressRule): StressRule {
  if (old.t === 'none' || forms.length === 0) return old;
  if (old.t !== 'free' && stressFits(forms, [old])[0]! >= 0.85) return old;
  let best = old;
  let fit = 0.9;
  stressFits(forms, RULES).forEach((f, k) => {
    if (f <= fit) return;
    fit = f;
    best = RULES[k]!;
  });
  return best.t === 'free' || best === old ? { t: 'free', fallback: commonStress(forms) } : best;
}

/** What new words are stressed like in a language with free stress. */
function commonStress(forms: readonly Form[]): 'penult' | 'antepenult' | 'initial' {
  const options = ['penult', 'antepenult', 'initial'] as const;
  const fits = stressFits(forms, options.map((t) => ({ t })));
  return options[fits.indexOf(Math.max(...fits))]!;
}

/** The glottal stop, which many functions treat as less than a consonant. */
export const GLOTTAL_STOP = seg('ʔ');
