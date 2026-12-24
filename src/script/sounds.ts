/**
 * Sounds as a script sees them: without accent, tone, length or nasality, cut into the pieces that signs stand for. What a
 * language needs signs for is counted here, and how a foreign sound is heard.
 */
import type { ConceptId } from '../history/types.ts';
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import { distance, has, nearest, seg, segs } from '../tongue/phon/index.ts';
import type { Speech } from '../tongue/speech.ts';
import type { Form, LexemeId } from '../tongue/types.ts';

const SEG = 0xff;
const VOWEL = 0x80;

export const isVowel = (id: number): boolean => (id & VOWEL) !== 0;

/** The sound without what signs do not show: a vowel is only its quality. */
export const plainSeg = (code: number): number => ((code & VOWEL) !== 0 ? code & SEG & ~3 : code & SEG);

/** Length and nasality of a vowel are single bits; a form keeps its number of segments when it is laid bare. */
export const isLong = (code: number): boolean => (code & VOWEL) !== 0 && (code & 1) !== 0;

export function plainForm(form: Form): Form {
  let out = '';
  for (let i = 0; i < form.length; i++) out += String.fromCharCode(plainSeg(form.charCodeAt(i)));
  return out;
}

/** One vowel with the consonant before it and the consonants that nobody else claims. */
export interface Beat {
  /** 0 when the syllable begins with its vowel. */
  onset: number;
  vowel: number;
  /** The consonant that closes the syllable, or 0. */
  coda: number;
  /** Consonants crowded out at either end: the s of stra, the t of art. */
  stray: number[];
}

/** A bare form in beats. Between two vowels the last consonant goes with the second. */
export function beats(form: Form): Beat[] {
  const out: Beat[] = [];
  let open: number[] = [];
  for (let i = 0; i < form.length; i++) {
    const c = form.charCodeAt(i);
    if (!isVowel(c)) {
      open.push(c);
      continue;
    }
    const onset = open.pop() ?? 0;
    const last = out[out.length - 1];
    if (last && open.length > 0) last.coda = open.shift()!;
    if (last) last.stray.push(...open);
    out.push({ onset, vowel: c, coda: 0, stray: last ? [] : open });
    open = [];
  }
  const last = out[out.length - 1];
  if (last && open.length > 0) {
    last.coda = open.shift()!;
    last.stray.push(...open);
  }
  return out;
}

/** "cv", "vc", "c" ... */
export function shapeOf(form: Form): string {
  let s = '';
  for (let i = 0; i < form.length; i++) s += isVowel(form.charCodeAt(i)) ? 'v' : 'c';
  return s;
}

/** How ill one bare form does for another of the same shape. */
export function misfit(a: Form, b: Form): number {
  if (a.length !== b.length) return Infinity;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a.charCodeAt(i);
    const y = b.charCodeAt(i);
    if (isVowel(x) !== isVowel(y)) return Infinity;
    d += distance(x, y);
  }
  return d;
}

// ---------------------------------------------------------------------------------------------------------------
// What a language needs
// ---------------------------------------------------------------------------------------------------------------

/** The bare sounds of a language, commonest first. */
export interface Sounds {
  consonants: number[];
  vowels: number[];
  /** Share of all consonants, of all vowels. */
  share: Map<number, number>;
}

/** A word as a script meets it. */
export interface Said {
  lexeme: LexemeId;
  form: Form;
  /** How often it is said, 1 to 100. */
  freq: number;
}

/** The words of a language with how often they are said, endings among them: those turn up in every line. */
export function vocabulary(speech: Speech): Said[] {
  const out: Said[] = [];
  for (const pos of ['n', 'v', 'adj', 'num', 'pron', 'adv', 'func'] as const) for (const id of speech.living(pos)) out.push({ lexeme: id, form: speech.form(id), freq: speech.freq(id) });
  return out;
}

function endings(speech: Speech): Said[] {
  const out: Said[] = [];
  const seen = new Set<LexemeId>();
  for (const s of speech.grammar.slots)
    for (const e of s.exponents) {
      if (e.morph < 0 || seen.has(e.morph)) continue;
      seen.add(e.morph);
      out.push({ lexeme: e.morph, form: speech.form(e.morph), freq: 40 });
    }
  return out;
}

export interface Needs {
  sounds: Sounds;
  /** Consonant with vowel, or a vowel alone. */
  open: Map<Form, number>;
  /** Vowel with the consonant that closes the syllable. */
  closed: Map<Form, number>;
  /** Consonants that follow each other in a word, whatever vowels stand between them. */
  pairs: Map<Form, number>;
  /** Single sounds. */
  single: Map<Form, number>;
  /** Share of closed syllables. */
  shut: number;
  /** Beats to a word. */
  length: number;
}

const add = (m: Map<Form, number>, k: Form, w: number): void => void m.set(k, (m.get(k) ?? 0) + w);

/** What stands in the words of a language, weighted by how often they are said. All weights are shares of their kind. */
export function needsOf(speech: Speech): Needs {
  // A daughter lect starts with its mother's notes: they are good only for the lect and year they were made for.
  const known = speech.memo.get('script needs') as { lect: number; year: number; needs: Needs } | undefined;
  if (known && known.lect === speech.lect && known.year === speech.year) return known.needs;
  const open = new Map<Form, number>();
  const closed = new Map<Form, number>();
  const pairs = new Map<Form, number>();
  const single = new Map<Form, number>();
  let n = 0;
  let shut = 0;
  let words = 0;
  for (const w of [...vocabulary(speech), ...endings(speech)]) {
    const f = plainForm(w.form);
    const weight = 3 + w.freq;
    words += weight;
    for (const b of beats(f)) {
      n += weight;
      add(open, b.onset > 0 ? String.fromCharCode(b.onset, b.vowel) : String.fromCharCode(b.vowel), weight);
      if (b.coda > 0) {
        shut += weight;
        add(closed, String.fromCharCode(b.vowel, b.coda), weight);
      }
    }
    let last = 0;
    for (let i = 0; i < f.length; i++) {
      const c = f.charCodeAt(i);
      add(single, f[i]!, weight);
      if (isVowel(c)) continue;
      if (last > 0 && last !== c) add(pairs, String.fromCharCode(last, c), weight);
      last = c;
    }
  }
  for (const m of [open, closed, pairs, single]) {
    let sum = 0;
    for (const w of m.values()) sum += w;
    for (const [k, w] of m) m.set(k, w / sum);
  }
  const ordered = sorted(single);
  const all = { c: 0, v: 0 };
  for (const [f, w] of ordered) all[isVowel(f.charCodeAt(0)) ? 'v' : 'c'] += w;
  const share = new Map<number, number>();
  for (const [f, w] of ordered) {
    const id = f.charCodeAt(0);
    share.set(id, w / (isVowel(id) ? all.v : all.c));
  }
  // A sound that turns up in one word in a thousand is nobody's idea of a sound of the language.
  const ids = [...share].filter(([, w]) => w > 0.0015).map(([id]) => id);
  const needs: Needs = {
    sounds: { consonants: ids.filter((id) => !isVowel(id)), vowels: ids.filter(isVowel), share },
    open, closed, pairs, single,
    shut: shut / Math.max(1, n),
    length: n / Math.max(1, words),
  };
  speech.memo.set('script needs', { lect: speech.lect, year: speech.year, needs });
  return needs;
}

/** Entries of a table by weight, the text deciding between equals. */
export const sorted = (m: ReadonlyMap<Form, number>): [Form, number][] => [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

// ---------------------------------------------------------------------------------------------------------------
// Foreign sounds
// ---------------------------------------------------------------------------------------------------------------

/** The native sound a foreign one is taken for, or 0 for a throat sound that people who have none do not notice. */
export function hearSeg(id: number, s: Sounds): number {
  const x = plainSeg(id);
  if (isVowel(x)) return nearest(x, s.vowels);
  const n = nearest(x, s.consonants);
  return n < 0 || (has(x, 'guttural') && distance(x, n) > 0.25) ? 0 : n;
}

export function hear(form: Form, s: Sounds): Form {
  let out = '';
  for (let i = 0; i < form.length; i++) {
    const n = hearSeg(form.charCodeAt(i), s);
    if (n > 0) out += String.fromCharCode(n);
  }
  return out;
}

const J = seg('j');
const W = seg('w');

/**
 * The first sound of a foreign name in native mouths. A glide that the language does not have is no consonant to its
 * speakers but the vowel it is made with: that is how yod became i.
 */
export function firstSound(name: Form, s: Sounds): number {
  for (let i = 0; i < name.length; i++) {
    const x = plainSeg(name.charCodeAt(i));
    if ((x === J || x === W) && !s.consonants.includes(x) && s.vowels.length > 0) {
      const n = nearest(x, s.consonants);
      if (n < 0 || distance(x, n) > 0.18) return nearest(seg(x === J ? 'i' : 'u'), s.vowels);
    }
    const n = hearSeg(x, s);
    if (n > 0) return n;
  }
  return 0;
}

// ---------------------------------------------------------------------------------------------------------------
// Two letters for one sound
// ---------------------------------------------------------------------------------------------------------------

const PLAIN_OF: Record<string, string> = {
  tʃ: 't ʃ', dʒ: 'd ʒ', ts: 't s', dz: 'd z', tɕ: 't ɕ', dʑ: 'd ʑ', ʈʂ: 'ʈ ʂ', ɖʐ: 'ɖ ʐ', tɬ: 't ɬ', pf: 'p f', kx: 'k x', tʃʰ: 't ʃ', tsʰ: 't s', kʷ: 'k w', ɡʷ: 'ɡ w', xʷ: 'x w', qʷ: 'q w', kʷʰ: 'k w', k͡p: 'k p', ɡ͡b: 'ɡ b',
  pʰ: 'p h', tʰ: 't h', kʰ: 'k h', ʈʰ: 'ʈ h', bʱ: 'b h', dʱ: 'd h', ɡʱ: 'ɡ h', pʲ: 'p j', bʲ: 'b j', tʲ: 't j', dʲ: 'd j', kʲ: 'k j', ɡʲ: 'ɡ j', mʲ: 'm j', nʲ: 'n j', lʲ: 'l j', rʲ: 'r j', ɲ: 'n j', ŋ: 'n ɡ', ʎ: 'l j', θ: 't h', x: 'k h', ʃ: 's h',
};
const SPLIT = new Map<number, [number, number]>();
for (const [k, v] of Object.entries(PLAIN_OF)) SPLIT.set(seg(k), segs(v) as [number, number]);

/** The two sounds that people hear in a sound for which they have no letter: t and ʃ in tʃ. */
export const splitSound = (id: number): [number, number] | undefined => SPLIT.get(id);

// ---------------------------------------------------------------------------------------------------------------
// Words for things
// ---------------------------------------------------------------------------------------------------------------

/** The word for a concept, bare, or '' where the language has none. */
export function wordFor(speech: Speech, id: ConceptId): Form {
  const w = speech.word(id);
  return w < 0 ? '' : speech.form(w);
}

export const frequency = (id: ConceptId): number => (hasConcept(id) ? concept(id).freq : 1);
