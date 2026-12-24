/**
 * Forms as text and text as forms.
 *
 * Three ways of writing a word: `ipa` for phonetic notation, `scholar` for the transliteration a handbook would use, and
 * `plain` for names inside English sentences. `parse` reads phonetic notation from tests, tools and players.
 */
import type { Form } from '../types.ts';
import { ALL_CONSONANTS, SEGMENTS, SEG_MASK, STRESS_BIT, TONE_MASK, TONE_SHIFT, segByIpa, type Consonant } from './segments.ts';
import { has, seg } from './features.ts';
import { breakBefore } from './syllable.ts';

/** Something in phonetic notation or in a sound law that cannot be read. `at` and `length` point into the source text. */
export class NotationError extends Error {
  readonly source: string;
  readonly at: number;
  readonly length: number;

  constructor(message: string, source: string, at: number, length = 1) {
    super(message);
    this.name = 'NotationError';
    this.source = source;
    this.at = at;
    this.length = Math.max(1, length);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------------------------

const TILDE = '\u0303';
const TONE_MARKS: Record<string, number> = { '\u0301': 1, '\u0300': 2, '\u0304': 3, '\u030c': 4, '\u0302': 5 };
const TONE_MARK = ['', '\u0301', '\u0300', '\u0304', '\u030c', '\u0302'];
const TIE = '\u0361';

/** Other ways of typing the same sounds. */
const VARIANTS: Record<string, string> = {
  g: 'ɡ', ʦ: 'ts', ʣ: 'dz', ʧ: 'tʃ', ʤ: 'dʒ', ʨ: 'tɕ', ʥ: 'dʑ', γ: 'ɣ', ε: 'ɛ', ǝ: 'ə', '\u035c': TIE, ':': 'ː', ˁ: 'ˤ', '’': "'", '‘': "'", '`': "'",
};

/** Text in the spelling of the segment table, with the place in the original of every character. */
export interface Spelled {
  text: string;
  at: number[];
}

/** Bring letters into the one spelling that the segment table uses and remember where they came from. */
export function spell(source: string): Spelled {
  let text = '';
  const at: number[] = [];
  const put = (s: string, i: number): void => {
    for (const ch of s) {
      text += ch;
      at.push(i);
    }
  };
  for (let i = 0; i < source.length; i++) {
    const raw = source[i]!;
    for (const ch of raw === 'ç' ? raw : raw.normalize('NFD')) {
      if (ch === '\u0327' && text.endsWith('c')) text = text.slice(0, -1) + 'ç';
      else put(VARIANTS[ch] ?? ch, i);
    }
  }
  // A tie bar says what the table knows already, except for kp and gb, where it is part of the symbol.
  let clean = '';
  const from: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === TIE && !(text[i - 1] === 'k' && text[i + 1] === 'p') && !(text[i - 1] === 'ɡ' && text[i + 1] === 'b')) continue;
    clean += text[i];
    from.push(at[i]!);
  }
  from.push(source.length);
  return { text: clean, at: from };
}

const LONGEST_CONSONANT = Math.max(...ALL_CONSONANTS.map((c) => c.ipa.length));

/** One sound at position `i` of spelled text: its code (with tone, without stress) and where it ends. A long consonant is `twice`. */
export interface ReadSound {
  code: number;
  end: number;
  twice: boolean;
}

export function readSound(text: string, i: number): ReadSound | undefined {
  for (let len = Math.min(LONGEST_CONSONANT, text.length - i); len > 0; len--) {
    const id = segByIpa(text.slice(i, i + len));
    if (id === undefined || id > 127) continue;
    let end = i + len;
    // An apostrophe after a consonant is an ejective when a vowel or another ejective letter follows, else a stress mark.
    if (text[end] === "'") {
      const ejective = segByIpa(text.slice(i, end) + 'ʼ');
      const after = readSound(text, end + 1);
      if (ejective !== undefined && (!after || after.code > 127)) return { code: ejective, end: end + 1, twice: false };
    }
    const twice = text[end] === 'ː';
    if (twice) end++;
    return { code: id, end, twice };
  }
  const base = segByIpa(text[i] ?? '');
  if (base === undefined) return undefined;
  let code = base;
  let end = i + 1;
  for (; end < text.length; end++) {
    const ch = text[end]!;
    if (ch === TILDE) code |= 2;
    else if (ch === 'ː') code |= 1;
    else if (ch in TONE_MARKS) code = (code & ~TONE_MASK) | (TONE_MARKS[ch]! << TONE_SHIFT);
    else break;
  }
  return { code, end, twice: false };
}

/**
 * Read a word in phonetic notation. Accepts g for ɡ, ligatures and tie bars, : for ː, ' for the stress mark or (after a
 * consonant and before a vowel) for an ejective; dots, hyphens and secondary stress marks are ignored.
 */
export function parse(source: string): Form {
  const { text, at } = spell(source.trim());
  let out = '';
  let stressNext = false;
  for (let i = 0; i < text.length; ) {
    const ch = text[i]!;
    if (ch === 'ˈ' || ch === "'") {
      stressNext = true;
      i++;
      continue;
    }
    if (ch === '.' || ch === 'ˌ' || ch === '-' || ch === '‿' || ch === '/' || ch === '[' || ch === ']') {
      i++;
      continue;
    }
    const s = readSound(text, i);
    if (!s) {
      const end = i + 1;
      throw new NotationError(`Unknown sound "${source.trim().slice(at[i]!, at[end])}"`, source, at[i]!, at[end]! - at[i]!);
    }
    let code = s.code;
    if (stressNext && code > 127) {
      code |= STRESS_BIT;
      stressNext = false;
    }
    out += String.fromCharCode(code);
    if (s.twice) out += String.fromCharCode(code);
    i = s.end;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------------------------

/** For each consonant, what would turn its symbol into another one if it were written right after it (t + s, k + x). */
const EXTENSIONS: (string[] | undefined)[] = [];
for (const a of ALL_CONSONANTS)
  EXTENSIONS[a.id] = ALL_CONSONANTS.filter((b) => b.ipa.length > a.ipa.length && b.ipa.startsWith(a.ipa)).map((b) => b.ipa.slice(a.ipa.length));

/** One sound in IPA, with its tone and, for a vowel under stress, nothing else: the stress mark belongs to the syllable. */
export function ipaOf(code: number): string {
  const s = SEGMENTS[code & SEG_MASK];
  if (!s) return '';
  const tone = (code & TONE_MASK) >> TONE_SHIFT;
  if (tone === 0) return s.ipa;
  return s.ipa.endsWith('ː') ? s.ipa.slice(0, -1) + TONE_MARK[tone]! + 'ː' : s.ipa + TONE_MARK[tone]!;
}

/** Phonetic notation, with ˈ before the stressed syllable: ˈpa.tra is written ˈpatra, tone as á à ā ǎ â, long consonants as tː. */
export function ipa(form: Form): string {
  const n = form.length;
  const b = new Array<number>(n + 3).fill(0);
  let mark = -1;
  for (let i = 0; i < n; i++) b[i + 1] = form.charCodeAt(i);
  for (let i = 1; i <= n; i++) {
    if ((b[i]! & STRESS_BIT) === 0) continue;
    mark = i;
    while (!breakBefore(b, mark)) mark--;
    // A long consonant is not split by the mark.
    if (b[mark] === b[mark - 1]) mark--;
    break;
  }
  let out = '';
  for (let i = 1; i <= n; i++) {
    const c = b[i]!;
    if (i === mark) out += 'ˈ';
    else if (c < 0x80 && b[i - 1] === c && b[i - 2] !== c) {
      out += 'ː';
      continue;
    } else if (c < 0x80 && b[i - 1]! > 0 && EXTENSIONS[b[i - 1]!]?.some((e) => SEGMENTS[c]!.ipa.startsWith(e))) out += '.';
    out += ipaOf(c);
  }
  return out;
}

/** The form without tone and stress. */
export function bare(form: Form): Form {
  let i = 0;
  while (i < form.length && form.charCodeAt(i) <= SEG_MASK) i++;
  if (i === form.length) return form;
  let out = form.slice(0, i);
  for (; i < form.length; i++) out += String.fromCharCode(form.charCodeAt(i) & SEG_MASK);
  return out;
}

/** Transliteration as in a handbook: š, ḫ, ā; tone as accents over the vowel; stress is left out unless asked for. */
export function scholar(form: Form, options: { stress?: boolean } = {}): string {
  let out = '';
  for (let i = 0; i < form.length; i++) {
    const c = form.charCodeAt(i);
    const s = SEGMENTS[c & SEG_MASK];
    if (!s) continue;
    const next = SEGMENTS[form.charCodeAt(i + 1) & SEG_MASK];
    // The first half of a long consonant is written without its superscript: kkʷ, ttʰ, ddz.
    out += next === s && s.kind === 'C' && s.scholar.length > 1 ? firstLetter(s.scholar) : s.scholar;
    if (s.kind === 'V') {
      const tone = (c & TONE_MASK) >> TONE_SHIFT;
      if (tone > 0 && tone !== 3) out += TONE_MARK[tone];
      else if (options.stress && (c & STRESS_BIT) !== 0) out += TONE_MARK[1];
    }
  }
  return out.normalize('NFC');
}

/** The first letter with the diacritics that sit on it. */
function firstLetter(s: string): string {
  let i = 1;
  while (i < s.length && /[\u0300-\u036f]/.test(s[i]!)) i++;
  return s.slice(0, i);
}

const J = seg('j');
const W = seg('w');
const ENG = seg('ŋ');
const isVowelId = (id: number): boolean => (id & 0x80) !== 0;

/**
 * Letters for a name in an English sentence. Meant to be easy on the eye rather than exact: no doubled digraphs, glottal
 * sounds only where they part two vowels, ai and au for falling diphthongs, long vowels like short ones.
 */
export function plain(form: Form): string {
  let out = '';
  for (let i = 0; i < form.length; i++) {
    const id = form.charCodeAt(i) & SEG_MASK;
    const s = SEGMENTS[id];
    if (!s) continue;
    const before = i > 0 ? form.charCodeAt(i - 1) & SEG_MASK : 0;
    const after = i + 1 < form.length ? form.charCodeAt(i + 1) & SEG_MASK : 0;
    if (s.kind === 'V') {
      out += out.endsWith(s.plain) && out.length > 1 && out[out.length - 2] === s.plain ? '' : s.plain;
      if (s.nasal && !(after && has(after, 'nasal'))) out += after && has(after, 'labial') ? 'm' : 'n';
      continue;
    }
    if (before === id && (s.plain.length > 1 || s.plain === "'")) continue;
    if (id === J || id === W) {
      const like = id === J ? 'i' : 'u';
      if (isVowelId(after)) {
        // ny + y, i + y before a vowel: one y is enough.
        if (!(id === J && /[yi]$/.test(out)) && !(id === W && /[wu]$/.test(out))) out += s.plain;
      } else if (isVowelId(before)) out += out.endsWith(like) || (id === J && out.endsWith('y')) ? '' : like;
      else out += like;
      continue;
    }
    if (s.plain === "'") {
      if (isVowelId(before) && isVowelId(after)) out += "'";
      continue;
    }
    if (id === ENG) {
      out += after && after !== ENG && (has(after, 'velar') || has(after, 'uvular')) ? 'n' : 'ng';
      continue;
    }
    let letters = s.plain;
    // ky and ny before i, before consonants and at the end, and kw before u and there too, lose the helping letter.
    if (letters.length > 1 && letters.endsWith('y') && (!isVowelId(after) || (has(after, 'high') && has(after, 'front')))) letters = letters.slice(0, -1);
    if (letters.length > 1 && letters.endsWith('w') && (!isVowelId(after) || (has(after, 'high') && has(after, 'back')))) letters = letters.slice(0, -1);
    if (letters.length > 1 && out.endsWith(letters)) continue;
    if (letters === 'h' && /[hg]$/.test(out)) continue;
    out += letters;
  }
  return out.replace(/(.)\1\1+/g, '$1$1').replace(/^'+|'+$/g, '');
}

/** The plain form as a proper name. */
export function nameCase(form: Form): string {
  const s = plain(form);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Things side by side in a sentence: "p, t and k". */
export function enumerate(names: readonly string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function listSounds(ids: readonly number[]): string {
  return enumerate(ids.map(ipaOf));
}

/** Consonants whose symbol is made of several letters; exported for tools that lay out tables. */
export function symbolWidth(c: Consonant): number {
  return [...c.ipa].filter((ch) => !/[\u0300-\u036f]/.test(ch)).length;
}
