/**
 * A language seen from the point of view of a sound law: which sounds stand where, and how often.
 *
 * One pass over the vocabulary counts sounds by position and by neighbour. The schemata of the catalogue ask these
 * counts whether they have anything to act on, so the pass replaces some hundred searches through the words.
 */
import { has, segs } from './features.ts';
import type { Packed } from './sca.ts';
import { LONG_BIT, NASAL_BIT, SEGMENTS, SEG_MASK, STRESS_BIT, TONE_MASK, TONE_SHIFT } from './segments.ts';
import type { StressRule } from '../types.ts';

/** Counts by segment id. */
export type Tally = Uint32Array;

const tally = (): Tally => new Uint32Array(256);
const QUALITY = ~(LONG_BIT | NASAL_BIT) & 0xff;

export class Profile {
  words = 0;
  /** Sounds in all words together. */
  sounds = 0;
  stress: StressRule = { t: 'none' };
  /** Share of words that have an accent. */
  accented = 0;
  toned = 0;
  tones: Tally = new Uint32Array(8);

  /** All tokens, and those at the beginning and at the end of words. */
  readonly count = tally();
  readonly first = tally();
  readonly last = tally();
  /** Consonants between vowels, before another consonant, after another consonant, and closing a syllable. */
  readonly between = tally();
  readonly beforeC = tally();
  readonly afterC = tally();
  readonly closing = tally();
  /** Vowels with the accent; and short of it: in the last open syllable, between single consonants, before the accent, anywhere. */
  readonly stressed = tally();
  readonly weakLast = tally();
  readonly weakInner = tally();
  readonly weakFirst = tally();
  readonly weak = tally();
  /** Vowels in open syllables that do not end the word, vowels before another vowel. */
  readonly open = tally();
  readonly hiatus = tally();
  /** Words by number of vowels (index 0: none) and by number of sounds. */
  readonly syllables = new Uint32Array(16);
  readonly lengths = new Uint32Array(32);
  /** Words of two and more syllables by the place of their accent, counted from the beginning and from the end (0: first, last). */
  readonly accentFromStart = new Uint32Array(16);
  readonly accentFromEnd = new Uint32Array(16);
  /** The first two sounds of words that begin with two consonants, and the last two of those that end so: `a << 8 | b`. */
  private starts: number[] = [];
  private ends: number[] = [];
  /** Stretches of three and more consonants inside words. */
  triples = 0;

  /** How often one sound (or the word edge, 0) is followed by another, and one vowel by another in the next syllable. */
  private readonly next = new Uint16Array(256 * 256);
  private readonly nextVowel = new Uint16Array(256 * 256);

  /** Sounds of the language, consonants and vowels, by id. */
  consonants: number[] = [];
  vowels: number[] = [];
  /** Vowels without length and nasality. */
  qualities: number[] = [];

  read(p: Packed, stress: StressRule): this {
    const b = p.codes;
    const n = p.length;
    for (const t of [this.count, this.first, this.last, this.between, this.beforeC, this.afterC, this.closing, this.stressed, this.weakLast, this.weakInner, this.weakFirst, this.weak, this.open, this.hiatus, this.syllables, this.lengths, this.accentFromStart, this.accentFromEnd, this.tones, this.next, this.nextVowel])
      t.fill(0);
    this.kept.clear();
    this.stress = stress;
    this.starts = [];
    this.ends = [];
    this.triples = 0;
    let words = 0;
    let accents = 0;
    let toned = 0;
    let vowels = 0;
    let nv = 0;
    let start = 1;
    let lastVowel = 0;
    /** Number of the accented vowel, from 1; 0 before it is reached. */
    let accent = 0;
    let run = 0;
    let accentAt = accentIn(b, 1);
    for (let i = 1; i < n; i++) {
      const c = b[i]!;
      const prev = b[i - 1]!;
      if (c === 0) {
        if (prev !== 0) this.next[(prev & SEG_MASK) << 8]!++;
        words++;
        this.syllables[Math.min(nv, 15)]!++;
        this.lengths[Math.min(i - start, 31)]!++;
        if (accent > 0) {
          accents++;
          if (nv > 1) {
            this.accentFromStart[Math.min(accent - 1, 15)]!++;
            this.accentFromEnd[Math.min(nv - accent, 15)]!++;
          }
        }
        if (run > 1) this.ends.push(((b[i - 2]! & SEG_MASK) << 8) | (prev & SEG_MASK));
        nv = 0;
        lastVowel = 0;
        accent = 0;
        run = 0;
        start = i + 1;
        accentAt = i + 1 < n ? accentIn(b, i + 1) : -1;
        continue;
      }
      const id = c & SEG_MASK;
      const after = b[i + 1]!;
      this.count[id]!++;
      this.next[((prev & SEG_MASK) << 8) | id]!++;
      if (prev === 0) this.first[id]!++;
      if (after === 0) this.last[id]!++;
      if (id < 0x80) {
        run++;
        const v = (prev & 0x80) !== 0;
        const w = (after & 0x80) !== 0;
        if (v && w) this.between[id]!++;
        if (!w && after !== 0) this.beforeC[id]!++;
        if (!v && prev !== 0) this.afterC[id]!++;
        if (v && !w) this.closing[id]!++;
        continue;
      }
      if (run > 1 && nv === 0) this.starts.push(((b[start]! & SEG_MASK) << 8) | (b[start + 1]! & SEG_MASK));
      if (run > 2 && nv > 0) this.triples++;
      run = 0;
      vowels++;
      nv++;
      if (lastVowel !== 0) this.nextVowel[(lastVowel << 8) | id]!++;
      lastVowel = id;
      const tone = (c & TONE_MASK) >> TONE_SHIFT;
      this.tones[tone]!++;
      if (tone !== 0) toned++;
      const single = after !== 0 && (after & 0x80) === 0 && (b[i + 2]! & 0x80) !== 0;
      if (single) this.open[id]!++;
      if ((after & 0x80) !== 0) this.hiatus[id]!++;
      if ((c & STRESS_BIT) !== 0) {
        this.stressed[id]!++;
        accent = nv;
        continue;
      }
      this.weak[id]!++;
      if (after === 0 && nv > 1) this.weakLast[id]!++;
      if (single && (prev & 0x80) === 0 && prev !== 0 && (b[i - 2]! & 0x80) !== 0) this.weakInner[id]!++;
      if (i < accentAt && nv === 1) this.weakFirst[id]!++;
    }
    this.words = words;
    this.sounds = n - 1 - words;
    this.accented = words > 0 ? accents / words : 0;
    this.toned = vowels > 0 ? toned / vowels : 0;
    this.consonants = [];
    this.vowels = [];
    this.qualities = [];
    for (let id = 1; id < 256; id++) {
      if (this.count[id] === 0) continue;
      if (id < 0x80) this.consonants.push(id);
      else {
        this.vowels.push(id);
        const q = id & QUALITY;
        if (this.qualities[this.qualities.length - 1] !== q) this.qualities.push(q);
      }
    }
    return this;
  }

  has(id: number): boolean {
    return this.count[id]! > 0;
  }

  /** Those of a list that the language has. */
  own(ids: readonly number[]): number[] {
    return ids.filter((id) => this.count[id]! > 0);
  }

  hasAny(ids: readonly number[]): boolean {
    for (const id of ids) if (this.count[id]! > 0) return true;
    return false;
  }

  /** How often one of `a` is followed directly by one of `b`; 0 in a list is the edge of the word. */
  followed(a: readonly number[], b: readonly number[]): number {
    return meetings(this.next, this.heard(a), this.heard(b));
  }

  /**
   * What a list holds of sounds that the words have. The catalogue asks about lists of a hundred sounds and more, of which a
   * language has twenty; the lists themselves never change, so what is left of each is kept until the next reading.
   */
  private heard(ids: readonly number[]): readonly number[] {
    if (ids.length < 8) return ids;
    let own = this.kept.get(ids);
    if (!own) this.kept.set(ids, (own = ids.filter((id) => id === 0 || this.count[id]! > 0)));
    return own;
  }
  private readonly kept = new Map<readonly number[], readonly number[]>();

  /** How often `b` directly follows `a`. */
  adjacent(a: number, b: number): number {
    return this.next[(a << 8) | b]!;
  }

  /** Words that begin with two consonants, and words that end with two. */
  get startClusters(): number {
    return this.starts.length;
  }

  get endClusters(): number {
    return this.ends.length;
  }

  /** Words that begin with a sound of `a` and one of `b`, and words that end so. Only consonants count. */
  starting(a: readonly number[], b: readonly number[]): number {
    return pairsAmong(this.starts, a, b);
  }

  ending(a: readonly number[], b: readonly number[]): number {
    return pairsAmong(this.ends, a, b);
  }

  /** How often a vowel of `a` is followed by one of `b` in the next syllable. */
  ahead(a: readonly number[], b: readonly number[]): number {
    return meetings(this.nextVowel, this.heard(a), this.heard(b));
  }

  /** Mean number of sounds in a word. */
  get length(): number {
    return this.words > 0 ? this.sounds / this.words : 0;
  }

  /** Whether words have an accent that sound laws can take their bearings from. */
  get accent(): boolean {
    return this.accented > 0.5;
  }

  /** Words of two and more syllables whose accent is not where a simple rule wants it. */
  get misplaced(): number {
    const many = this.words - this.syllables[0]! - this.syllables[1]!;
    switch (this.stress.t) {
      case 'initial':
        return many - this.accentFromStart[0]!;
      case 'final':
        return many - this.accentFromEnd[0]!;
      case 'penult':
        return many - this.accentFromEnd[1]!;
      default:
        return 0;
    }
  }

  /** Whether syllables bear tones. */
  get tonal(): boolean {
    return this.toned > 0.3;
  }

  /** Share of vowels that are long, and nasal. */
  get long(): number {
    return this.shareOf(LONG_BIT);
  }

  get nasal(): number {
    return this.shareOf(NASAL_BIT);
  }

  private shareOf(bit: number): number {
    let n = 0;
    let all = 0;
    for (const v of this.vowels) {
      all += this.count[v]!;
      if ((v & bit) !== 0) n += this.count[v]!;
    }
    return all > 0 ? n / all : 0;
  }
}

/** The sum of a table of pairs over all pairs of two lists. */
function meetings(table: Uint16Array, a: readonly number[], b: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    const row = a[i]! << 8;
    for (let k = 0; k < b.length; k++) n += table[row | b[k]!]!;
  }
  return n;
}

function pairsAmong(list: readonly number[], a: readonly number[], b: readonly number[]): number {
  let n = 0;
  for (const x of list) if (a.includes(x >> 8) && b.includes(x & 0xff)) n++;
  return n;
}

/** Index of the accented vowel of the word that starts at `from`, or -1. */
function accentIn(b: Uint16Array, from: number): number {
  for (let i = from; b[i] !== 0 && i < b.length; i++) if ((b[i]! & STRESS_BIT) !== 0) return i;
  return -1;
}

export function sum(t: Tally, ids: readonly number[]): number {
  let n = 0;
  for (const id of ids) n += t[id]!;
  return n;
}

const all = (test: (id: number) => boolean): number[] => {
  const out: number[] = [];
  for (const s of SEGMENTS) if (s && test(s.id)) out.push(s.id);
  return out;
};

/** Sets of sounds that the catalogue speaks of all the time. */
export const EDGE = [0];
export const VOWELS = all((s) => has(s, 'syllabic'));
export const CONSONANTS = all((s) => !has(s, 'syllabic'));
export const FRONT = all((s) => has(s, 'front'));
export const HIGH_FRONT = all((s) => has(s, 'front') && has(s, 'high'));
export const FRONT_VOWELS = FRONT.filter((s) => s >= 0x80);
export const BACK = all((s) => has(s, 'back'));
export const BACK_VOWELS = BACK.filter((s) => s >= 0x80);
export const ROUND = all((s) => has(s, 'round'));
export const HIGH = all((s) => s >= 0x80 && has(s, 'high'));
export const LOW = all((s) => has(s, 'low'));
export const LONG = VOWELS.filter((v) => (v & LONG_BIT) !== 0);
export const NASAL_VOWELS = VOWELS.filter((v) => (v & NASAL_BIT) !== 0);
export const STOPS = all((s) => has(s, 'stop'));
export const OBSTRUENTS = all((s) => has(s, 'obstruent'));
export const NASALS = all((s) => s < 0x80 && has(s, 'nasal'));
export const LIQUIDS = all((s) => has(s, 'liquid'));
export const RHOTICS = all((s) => has(s, 'rhotic'));
export const GLIDES = all((s) => has(s, 'glide'));
export const FRICATIVES = all((s) => has(s, 'fricative'));
export const VOICELESS = OBSTRUENTS.filter((s) => !has(s, 'voice'));
export const VOICED = OBSTRUENTS.filter((s) => has(s, 'voice'));
export const S = segs('s');
