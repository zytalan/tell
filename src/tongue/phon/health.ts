/**
 * What makes a language hard to live in: words that sound alike, words too short to be told apart or too long to say,
 * heaps of consonants, too few or too many sounds, sounds that nobody can keep apart, inventories that no language on
 * Earth has. Sound laws are blind to all this, but speakers are not: they do not take up a change that would leave them
 * without a language. choose.ts weighs changes by how much worse they make things.
 */
import { clamp, dlog } from '../../kernel/index.ts';
import { has, seg, segs } from './features.ts';
import { ipaOf } from './ipa.ts';
import type { Packed } from './sca.ts';
import { LONG_BIT, NASAL_BIT, SEGMENTS, SEG_MASK, TONE_MASK } from './segments.ts';

/** How high a sound rises in the syllable, for the shape of clusters: 0 stops, 1 fricatives, 2 nasals, 3 liquids, 4 glides, 5 vowels. */
const RISE = new Uint8Array(256);
for (const s of SEGMENTS) {
  if (!s) continue;
  RISE[s.id] = has(s.id, 'syllabic') ? 5 : has(s.id, 'glide') ? 4 : has(s.id, 'liquid') ? 3 : has(s.id, 'nasal') ? 2 : has(s.id, 'fricative') ? 1 : 0;
}
const HISS = new Uint8Array(256);
for (const s of segs('s ʃ ʂ ɕ z ʒ')) HISS[s] = 1;
const THROAT = new Uint8Array(256);
for (const s of segs('h ʔ ɦ ħ ʕ')) THROAT[s] = 1;

/** How hard two consonants are at the beginning and at the end of a word, 0 for easy ones. */
const START = new Float32Array(1 << 14);
const END = new Float32Array(1 << 14);
for (let a = 1; a < 128; a++) {
  if (!SEGMENTS[a]) continue;
  for (let b = 1; b < 128; b++) {
    if (!SEGMENTS[b]) continue;
    const up = RISE[b]! - RISE[a]!;
    let s = up >= 2 ? 0 : up === 1 ? 0.6 : up === 0 ? 1 : 2;
    if (HISS[a] === 1 && RISE[b]! <= 4 && b !== a) s = Math.min(s, 0.15);
    if (THROAT[a] === 1 || THROAT[b] === 1) s += 0.5;
    if (a === b) s = 1.2;
    START[(a << 7) | b] = s;
    let e = up <= -1 ? 0 : up === 0 ? 0.4 : up === 1 ? 1 : 2;
    if (HISS[b] === 1 && RISE[a] === 0) e = 0.15;
    if (THROAT[a] === 1 || THROAT[b] === 1) e += 0.7;
    if (a === b) e = 0.3;
    END[(a << 7) | b] = e;
  }
}

/** Sounds that few languages keep apart, and how much trouble the contrast is. */
const UNEASY: { a: number; b: number; much: number }[] = [];
for (const line of [
  'ʃ ʂ 1', 'ʃ ɕ 1', 'ʒ ʐ 1', 'ʒ ʑ 1', 'tʃ ʈʂ 1', 'tʃ tɕ 1', 'dʒ ɖʐ 1', 'dʒ dʑ 1', 'c tʃ 0.6', 'c tɕ 1', 'ɟ dʒ 0.6', 'ɟ dʑ 1', 'ç ʃ 0.6', 'ç ɕ 1', 'ç x 0.6', 'ʝ j 0.8', 'ʝ ʒ 0.6',
  'β v 1', 'β w 0.8', 'v w 0.3', 'ʋ v 1', 'ʋ w 1', 'ɸ f 1', 'x χ 0.8', 'x h 0.3', 'χ h 0.5', 'ħ h 0.3', 'ɣ ʁ 0.8', 'ɣ g 0.2', 'ʔ q 0.1', 'r ɾ 0.9', 'r ʀ 1', 'r ɹ 1', 'ɾ ɹ 1', 'ɾ ʀ 0.8', 'ʀ ʁ 1', 'ʁ ɹ 1', 'ɾ ɽ 0.8', 'r ɽ 0.6', 'l ɫ 1',
  'l ɭ 0.4', 'n ɳ 0.4', 'θ s 0.2', 'θ f 0.4', 'ð z 0.2', 'ð d 0.2', 'h ɦ 1', 'ɯ ɨ 1.2', 'ɤ ə 1', 'ɤ ʌ 1', 'ʌ ə 1', 'ɑ a 0.4', 'ɑ ɒ 1.2', 'ɒ ɔ 1', 'æ ɛ 0.5', 'æ a 0.3', 'ɪ e 0.4', 'ʊ o 0.4', 'ɪ i 0.3', 'ʊ u 0.3', 'ʏ y 0.6',
  'ʏ ø 0.6', 'œ ø 0.7', 'ə ɨ 0.6', 'ə ɯ 0.3', 'y i 0.1', 'ɛ e 0.1', 'ɔ o 0.1', 'kʷ k͡p 1', 'gʷ ɡ͡b 1', 'kʷ qʷ 0.6', 'k q 0.2', 'lʲ ʎ 1', 'nʲ ɲ 1', 'tʲ c 1', 'tʲ tɕ 0.8', 'ɬ s 0.1',
]) {
  const [a, b, w] = line.split(' ');
  UNEASY.push({ a: seg(a!), b: seg(b!), much: Number(w) });
}

/**
 * How many of a hundred languages of Earth have a sound, roughly, after the PHOIBLE collection. Sounds that are not listed
 * are found in one or two.
 */
export const COMMON =
  'm 96 i 92 k 90 j 90 u 88 p 86 a 86 w 82 n 78 t 68 l 68 s 67 b 63 ŋ 63 e 61 o 60 ɡ 57 h 56 d 46 r 44 f 44 ɲ 42 tʃ 40 ʔ 37 ʃ 37 ɛ 37 ɔ 35 z 30 ' +
  'dʒ 27 v 27 ɾ 26 ts 22 ə 22 kʰ 20 pʰ 20 tʰ 19 x 19 ɪ 16 ʊ 15 ɨ 16 ʒ 16 ʈ 12 ɣ 14 c 12 ɳ 11 ɟ 10 kʷ 12 k͡p 12 ɡ͡b 12 ɓ 11 β 10 dz 10 ɗ 9 ɖ 9 ɭ 9 q 8 ' +
  'kʼ 8 tʃʰ 8 ʂ 7 æ 7 ɑ 8 tʃʼ 7 pʼ 6 ɡʷ 6 ʎ 6 y 6 ɯ 7 ɹ 6 tʼ 6 tsʼ 5 ɕ 5 tɕ 5 ɬ 5 ð 5 χ 5 ʁ 5 ɸ 5 ɽ 5 tsʰ 5 ʌ 5 θ 4 ħ 4 ɦ 4 qʼ 4 ʋ 4 ɤ 4 ɐ 4 ɠ 4 ' +
  'ʕ 3 ʐ 3 ʈʂ 3 dʑ 3 ø 4 œ 3 ɒ 3 ç 3 bʱ 3 dʱ 3 ɡʱ 3 xʷ 3 kʷʰ 3 nʲ 3 lʲ 3 tʲ 3 sʲ 3 ʉ 3';
/** How much a sound asks of its speakers: 0 for those that half of all languages have, 1.6 for the rarest. */
const DEAR = (() => {
  const cost = new Float32Array(256).fill(1.6);
  const words = COMMON.split(' ');
  for (let i = 0; i < words.length; i += 2) cost[seg(words[i]!)] = 0.5 * Math.max(0, dlog(40 / Number(words[i + 1])));
  return cost;
})();
const LONG_COST = 0.08;
const NASAL_COST = 0.16;
/**
 * Sounds that differ from plain ones by the same addition come in rows: a language that has pʰ can have tʰ and kʰ for
 * little more. The price is paid once for the row, and a trifle for each sound in it.
 */
const ROWS: readonly [members: number[], price: number][] = (
  [
    ['aspirated', 0.35],
    ['breathy', 1.2],
    ['ejective', 0.8],
    ['implosive', 0.6],
    ['palatalized', 0.9],
    ['labialized', 0.5],
    ['pharyngealized', 1.2],
  ] as const
).map(([f, price]) => [SEGMENTS.flatMap((s) => (s && s.id < 0x80 && has(s.id, f) ? [s.id] : [])), price]);
const MEMBER_COST = 0.12;
for (const [members] of ROWS) for (const id of members) DEAR[id] = MEMBER_COST;

const ALL: readonly number[] = SEGMENTS.flatMap((s) => (s ? [s.id] : []));
const pick = (test: (id: number) => boolean): number[] => ALL.filter(test);
const VOICELESS_STOPS = pick((s) => has(s, 'stop') && !has(s, 'voice') && !has(s, 'guttural'));
const NASALS = pick((s) => s < 0x80 && has(s, 'nasal'));
const STOPS = pick((s) => has(s, 'stop') && !has(s, 'guttural'));
const FRICATIVES = pick((s) => has(s, 'fricative'));
const SONORANTS = pick((s) => s < 0x80 && (has(s, 'liquid') || has(s, 'glide')));
const SIBILANTS = ['s z', 'ʃ ʒ', 'ʂ ʐ', 'ɕ ʑ'].map(segs);
const LOWS = segs('a ɑ ɒ æ aː ɑː ɒː æː');
const HIGHS = segs('i u ɪ ʊ ɨ ɯ y iː uː ɨː ɯː yː');
const ROUNDED_FRONT: [round: number[], plain: number[], name: string][] = [
  [segs('y yː'), segs('i iː'), 'y without i'],
  [segs('ø øː œ œː'), segs('e eː ɛ ɛː'), 'ø without e'],
];
const PLACE_STOPS = ['p b pʰ bʱ pʼ ɓ', 't d tʰ dʱ tʼ ɗ ʈ ɖ ʈʰ', 'k g kʰ gʱ kʼ ɠ q'].map(segs);
const SCHWA = segs('ə ɨ ɯ');
/** The bits of a vowel that hold its colour, without length and nasality. */
const QUALITY = SEG_MASK & ~(LONG_BIT | NASAL_BIT);
/** Consonants that are hardly more than breath. */
const SOFTEST = segs('h ʔ ɦ j w ɰ ʍ ʋ');

/** Everything about a vocabulary that decides how well it serves. */
export class Health {
  words = 0;
  /** Mean number of sounds in a word. */
  length = 0;
  /** Distinct sounds, and those met only once or twice. */
  size = 0;
  marginal = 0;
  /** Shares of the words: with the form of another word, of fewer than three sounds, of a single sound, without vowel. */
  homophones = 0;
  short = 0;
  single = 0;
  mute = 0;
  /** Hardness of clusters per word. */
  awkward = 0;
  toned = 0;
  readonly count = new Uint32Array(256);
  /** Hash table of the word forms: the key, and how many words have it. */
  private keys = new Int32Array(4096);
  private times = new Uint16Array(4096);

  read(p: Packed): this {
    const { count } = this;
    count.fill(0);
    const b = p.codes;
    const n = p.length;
    let words = 0;
    let short = 0;
    let single = 0;
    let mute = 0;
    let toned = 0;
    let vowels = 0;
    let hard = 0;
    let start = 1;
    let run = 0;
    let nv = 0;
    let hash = 0;
    let cap = this.keys.length;
    while (cap < p.words * 3) cap *= 2;
    if (cap !== this.keys.length) {
      this.keys = new Int32Array(cap);
      this.times = new Uint16Array(cap);
    } else this.times.fill(0);
    const { keys, times } = this;
    let alike = 0;
    for (let i = 1; i < n; i++) {
      const c = b[i]!;
      if (c === 0) {
        words++;
        const length = i - start;
        if (length < 3) short++;
        if (length < 2) single++;
        if (nv === 0) mute++;
        if (run > 1) {
          hard += END[((b[i - 2]! & 127) << 7) | (b[i - 1]! & 127)]!;
          if (run > 2) hard += run - 2;
        }
        // Forms that share a 32-bit hash count as the same word: among a few thousand words that never happens.
        hash = (hash ^ (hash >>> 15)) | 0;
        let at = hash & (cap - 1);
        while (times[at]! > 0 && keys[at] !== hash) at = (at + 1) & (cap - 1);
        if (times[at] === 0) keys[at] = hash;
        times[at]!++;
        if (times[at] === 2) alike += 2;
        else if (times[at]! > 2) alike++;
        hash = 0;
        run = 0;
        nv = 0;
        start = i + 1;
        continue;
      }
      hash = Math.imul(hash ^ c, 0x01000193) + 0x9e3779b9;
      hash ^= hash >>> 13;
      const id = c & SEG_MASK;
      count[id]!++;
      if (id < 0x80) {
        run++;
        continue;
      }
      if (run > 1) {
        const first = b[i - run]! & 127;
        const last = b[i - 1]! & 127;
        if (nv === 0) {
          hard += START[(first << 7) | (b[i - run + 1]! & 127)]!;
          if (run > 2) hard += (run - 2) * (HISS[first] === 1 && RISE[last]! >= 3 ? 0.5 : 1.2);
        } else if (run > 2) {
          // Three consonants inside a word are easy when the outer ones lean on their vowels.
          const middle = b[i - 2]! & 127;
          hard += run === 3 ? (HISS[middle] === 1 || RISE[last]! >= 3 ? 0.25 : RISE[middle]! > 1 ? 1 : 0.6) : run - 2;
        }
      }
      if (run === 0 && nv > 0) {
        // Two vowels in a row are nothing special, but two of the same colour, or three in a row, do not stay apart for long.
        if (((b[i - 1]! ^ id) & QUALITY) === 0) hard += 0.6;
        else if (nv > 1 && (b[i - 2]! & 0x80) !== 0) hard += 0.6;
      }
      run = 0;
      nv++;
      vowels++;
      if ((c & TONE_MASK) !== 0) toned++;
    }
    const w = Math.max(1, words);
    this.words = words;
    this.length = (n - 1 - words) / w;
    this.homophones = alike / w;
    this.short = short / w;
    this.single = single / w;
    this.mute = mute / w;
    this.awkward = hard / w;
    this.toned = vowels > 0 ? toned / vowels : 0;
    this.size = 0;
    this.marginal = 0;
    const rare = Math.max(1, 0.002 * words);
    for (const id of ALL) {
      if (count[id] === 0) continue;
      this.size++;
      if (count[id]! <= rare) this.marginal++;
    }
    return this;
  }

  private any(ids: readonly number[]): boolean {
    for (const id of ids) if (this.count[id]! > 0) return true;
    return false;
  }

  private kinds(ids: readonly number[]): number {
    let n = 0;
    for (const id of ids) if (this.count[id]! > 0) n++;
    return n;
  }

  /** Vowels by quality alone. */
  get qualities(): number {
    const { count } = this;
    let n = 0;
    // Length and nasality are the lowest two bits.
    for (let id = 128; id < 256; id += 4) if (count[id]! + count[id + 1]! + count[id + 2]! + count[id + 3]! > 0) n++;
    return n;
  }

  get consonants(): number {
    let n = 0;
    for (let id = 1; id < 128; id++) if (this.count[id]! > 0) n++;
    return n;
  }

  /** What about the inventory is unlike the languages of Earth, and how much. Nothing for an ordinary one. */
  oddities(): Oddities {
    const out: Oddities = [];
    this.faults(out);
    return out;
  }

  /** The sum of the oddities. They are put on a list only if there is one: the sum alone is asked for every law tried out. */
  private faults(list: Oddities | null): number {
    const { count } = this;
    const lips = this.any(PLACE_STOPS[0]!);
    const tip = this.any(PLACE_STOPS[1]!);
    const back = this.any(PLACE_STOPS[2]!);
    const stops = (lips ? 1 : 0) + (tip ? 1 : 0) + (back ? 1 : 0);
    let sum = 0;
    sum += told(list, 'few places for stops', stops === 3 ? 0 : stops === 2 ? 1 : 4);
    if (!tip) sum += told(list, 'no t', 1.5);
    if (!back) sum += told(list, 'no k', 1);
    if (!this.any(VOICELESS_STOPS)) sum += told(list, 'no voiceless stops', 6);
    const nasals = this.kinds(NASALS);
    sum += told(list, 'few nasals', nasals === 0 ? 2.5 : nasals === 1 ? 0.6 : 0);
    if (!this.any(FRICATIVES)) sum += told(list, 'no fricatives', 0.8);
    const sonorants = this.kinds(SONORANTS);
    sum += told(list, 'few liquids and glides', sonorants === 0 ? 3 : sonorants === 1 ? 1 : 0);
    if (SIBILANTS.every((x) => this.any(x))) sum += told(list, 'four places for s', 1.2);
    if (!this.any(LOWS)) sum += told(list, 'no a', 5);
    if (!this.any(HIGHS)) sum += told(list, 'no i and no u', 3);
    const q = this.qualities;
    sum += told(list, 'few vowels', 5 * (3 - q));
    if (q > 6) sum += told(list, 'many vowels', 0.07 * square(q - 6));
    for (let k = 0; k < ROUNDED_FRONT.length; k++) {
      const [round, plain, name] = ROUNDED_FRONT[k]!;
      if (this.any(round) && !this.any(plain)) sum += told(list, name, 1.5);
    }
    for (let k = 0; k < UNEASY.length; k++) {
      const { a, b, much } = UNEASY[k]!;
      if (count[a]! > 0 && count[b]! > 0) sum += told(list, list ? `${ipaOf(a)} beside ${ipaOf(b)}` : '', 0.8 * much);
    }
    // One sound must not take over: half of all vowels, or a quarter of the consonants.
    let vowels = 0;
    let consonants = 0;
    let topV = 0;
    let topC = 0;
    for (let id = 1; id < 128; id++) {
      consonants += count[id]!;
      if (count[id]! > topC) topC = count[id]!;
    }
    for (let id = 128; id < 256; id += 4) {
      const all = count[id]! + count[id | 1]! + count[id | 2]! + count[id | 3]!;
      vowels += all;
      if (all > topV) topV = all;
    }
    vowels = Math.max(1, vowels);
    consonants = Math.max(1, consonants);
    sum += told(list, 'one vowel everywhere', square(over(topV / vowels, 0.4) / 0.1));
    sum += told(list, 'one consonant everywhere', square(over(topC / consonants, 0.17) / 0.06));
    sum += told(list, 'pale vowels', square(over(this.total(SCHWA) / vowels, 0.25) / 0.12));
    sum += told(list, 'soft consonants', square(over(this.total(SOFTEST) / consonants, 0.16) / 0.07));
    sum += told(list, 'few stops in words', square(over(0.33, this.total(STOPS) / consonants) / 0.055));
    return sum;
  }

  private total(ids: readonly number[]): number {
    let n = 0;
    for (const id of ids) n += this.count[id]!;
    return n;
  }

  get oddity(): number {
    return this.faults(null);
  }

  private dearness(): number {
    const { count } = this;
    let s = 0;
    for (let id = 1; id < 128; id++) if (count[id]! > 0) s += DEAR[id]!;
    for (const [members, price] of ROWS) if (this.any(members)) s += price;
    for (let id = 128; id < 256; id += 4) {
      const long = count[id | LONG_BIT]! > 0;
      const nasal = count[id | NASAL_BIT]! + count[id | LONG_BIT | NASAL_BIT]! > 0;
      if (count[id]! > 0 || long || nasal) s += DEAR[id]! + (long ? LONG_COST : 0) + (nasal ? NASAL_COST : 0);
    }
    return s;
  }

  /** Total discomfort. Differences of about 1 are felt; 0 is a language like most. */
  strain(ease: Ease): number {
    let s = 2.2 * square(this.homophones / 0.03);
    const tones = this.toned > 0.2;
    // With many sounds and tones words can be short, with few they must be long.
    const lo = clamp(5.1 - 0.03 * this.size - (tones ? 0.5 : 0), 3.2, 4.7);
    if (this.length < lo) s += 1.6 * square((lo - this.length) / 0.4);
    if (this.length > 6.4) s += square((this.length - 6.4) / 0.6);
    const few = tones || ease.length < 3.7 ? 0.32 : 0.1;
    if (this.short > few) s += square((this.short - few) / 0.07);
    s += 1.2 * square(Math.max(0, this.awkward - ease.awkward) / 0.12) + 1.2 * this.awkward;
    if (this.size > ease.size) s += 0.012 * square(this.size - ease.size);
    if (this.size < 17) s += square((17 - this.size) / 2.2);
    s += 0.1 * this.marginal;
    s += (28 / ease.size) * this.dearness();
    return s + 0.8 * this.oddity;
  }
}

/** What the speakers of a language are used to. */
export interface Ease {
  awkward: number;
  length: number;
  /** Number of sounds they can do with. */
  size: number;
}

type Oddities = [what: string, much: number][];

/** Put an oddity on the list, if there is a list and anything odd. Returns how much it is, never less than 0. */
function told(list: Oddities | null, what: string, much: number): number {
  if (much <= 0) return 0;
  if (list) list.push([what, much]);
  return much;
}

function square(x: number): number {
  return x * x;
}
function over(x: number, limit: number): number {
  return Math.max(0, x - limit);
}
