/**
 * The universal segment table: every speech sound any language in any world can have, as a feature bundle.
 *
 * Ids are permanent, because forms are stored as strings of ids and seeds must keep meaning the same world.
 *   0          word boundary
 *   1 .. 127   consonants, in the order of CONSONANTS below
 *   128 ..     vowels: 128 + quality * 4 + (nasal ? 2 : 0) + (long ? 1 : 0)
 * A segment code in a Form adds tone and stress above the low byte; see types.ts.
 */

export type Place =
  | 'bilabial'
  | 'labiodental'
  | 'dental'
  | 'alveolar'
  | 'postalveolar'
  | 'retroflex'
  | 'palatal'
  | 'velar'
  | 'labiovelar'
  | 'uvular'
  | 'pharyngeal'
  | 'glottal';

export type Manner = 'stop' | 'affricate' | 'fricative' | 'nasal' | 'trill' | 'tap' | 'approximant';

/** Laryngeal setting. */
export type Phonation = 'voiceless' | 'voiced' | 'aspirated' | 'breathy' | 'ejective' | 'implosive';

export type Secondary = 'none' | 'labialized' | 'palatalized' | 'pharyngealized';

export interface Consonant {
  id: number;
  kind: 'C';
  ipa: string;
  /** Scholarly transliteration (š, ḫ, ṭ). */
  scholar: string;
  /** Plain letters for names in English sentences (sh, kh, t). */
  plain: string;
  place: Place;
  manner: Manner;
  phonation: Phonation;
  secondary: Secondary;
  lateral: boolean;
  sonority: number;
}

export interface Vowel {
  id: number;
  kind: 'V';
  ipa: string;
  scholar: string;
  plain: string;
  /** 0 open .. 6 close. */
  height: number;
  /** 0 front, 1 central, 2 back. */
  back: number;
  round: boolean;
  long: boolean;
  nasal: boolean;
  quality: number;
  sonority: number;
}

export type Segment = Consonant | Vowel;

type CRow = [ipa: string, place: Place, manner: Manner, phonation: Phonation, scholar: string, plain: string, extra?: Secondary | 'lateral' | 'lateral+palatalized' | 'lateral+pharyngealized' | 'lateral+ejective'];

/** Order is permanent. Append only. */
const CONSONANTS: CRow[] = [
  // stops
  ['p', 'bilabial', 'stop', 'voiceless', 'p', 'p'],
  ['b', 'bilabial', 'stop', 'voiced', 'b', 'b'],
  ['pʰ', 'bilabial', 'stop', 'aspirated', 'pʰ', 'ph'],
  ['bʱ', 'bilabial', 'stop', 'breathy', 'bʰ', 'bh'],
  ['pʼ', 'bilabial', 'stop', 'ejective', 'ṗ', 'p'],
  ['ɓ', 'bilabial', 'stop', 'implosive', 'ḇ', 'b'],
  ['t', 'alveolar', 'stop', 'voiceless', 't', 't'],
  ['d', 'alveolar', 'stop', 'voiced', 'd', 'd'],
  ['tʰ', 'alveolar', 'stop', 'aspirated', 'tʰ', 'th'],
  ['dʱ', 'alveolar', 'stop', 'breathy', 'dʰ', 'dh'],
  ['tʼ', 'alveolar', 'stop', 'ejective', 'ṫ', 't'],
  ['ɗ', 'alveolar', 'stop', 'implosive', 'ḋ', 'd'],
  ['ʈ', 'retroflex', 'stop', 'voiceless', 'ṭ', 't'],
  ['ɖ', 'retroflex', 'stop', 'voiced', 'ḍ', 'd'],
  ['ʈʰ', 'retroflex', 'stop', 'aspirated', 'ṭʰ', 'th'],
  ['c', 'palatal', 'stop', 'voiceless', 'ḱ', 'ky'],
  ['ɟ', 'palatal', 'stop', 'voiced', 'ǵ', 'gy'],
  ['k', 'velar', 'stop', 'voiceless', 'k', 'k'],
  ['ɡ', 'velar', 'stop', 'voiced', 'g', 'g'],
  ['kʰ', 'velar', 'stop', 'aspirated', 'kʰ', 'kh'],
  ['ɡʱ', 'velar', 'stop', 'breathy', 'gʰ', 'gh'],
  ['kʼ', 'velar', 'stop', 'ejective', 'ḳ', 'k'],
  ['ɠ', 'velar', 'stop', 'implosive', 'ġ', 'g'],
  ['q', 'uvular', 'stop', 'voiceless', 'q', 'q'],
  ['ɢ', 'uvular', 'stop', 'voiced', 'ɢ', 'g'],
  ['qʼ', 'uvular', 'stop', 'ejective', 'q̇', 'q'],
  ['ʔ', 'glottal', 'stop', 'voiceless', 'ʾ', "'"],
  ['kʷ', 'velar', 'stop', 'voiceless', 'kʷ', 'kw', 'labialized'],
  ['ɡʷ', 'velar', 'stop', 'voiced', 'gʷ', 'gw', 'labialized'],
  ['kʷʰ', 'velar', 'stop', 'aspirated', 'kʷʰ', 'khw', 'labialized'],
  ['ɡʷʱ', 'velar', 'stop', 'breathy', 'gʷʰ', 'ghw', 'labialized'],
  ['kʷʼ', 'velar', 'stop', 'ejective', 'ḳʷ', 'kw', 'labialized'],
  ['qʷ', 'uvular', 'stop', 'voiceless', 'qʷ', 'qw', 'labialized'],
  ['k͡p', 'labiovelar', 'stop', 'voiceless', 'kp', 'kp'],
  ['ɡ͡b', 'labiovelar', 'stop', 'voiced', 'gb', 'gb'],
  ['pʲ', 'bilabial', 'stop', 'voiceless', 'pʲ', 'py', 'palatalized'],
  ['bʲ', 'bilabial', 'stop', 'voiced', 'bʲ', 'by', 'palatalized'],
  ['tʲ', 'alveolar', 'stop', 'voiceless', 'tʲ', 'ty', 'palatalized'],
  ['dʲ', 'alveolar', 'stop', 'voiced', 'dʲ', 'dy', 'palatalized'],
  ['kʲ', 'velar', 'stop', 'voiceless', 'kʲ', 'ky', 'palatalized'],
  ['ɡʲ', 'velar', 'stop', 'voiced', 'gʲ', 'gy', 'palatalized'],
  ['tˤ', 'alveolar', 'stop', 'voiceless', 'ṭ', 't', 'pharyngealized'],
  ['dˤ', 'alveolar', 'stop', 'voiced', 'ḍ', 'd', 'pharyngealized'],
  // affricates
  ['ts', 'alveolar', 'affricate', 'voiceless', 'c', 'ts'],
  ['dz', 'alveolar', 'affricate', 'voiced', 'dz', 'dz'],
  ['tsʰ', 'alveolar', 'affricate', 'aspirated', 'cʰ', 'ts'],
  ['tsʼ', 'alveolar', 'affricate', 'ejective', 'c̣', 'ts'],
  ['tʃ', 'postalveolar', 'affricate', 'voiceless', 'č', 'ch'],
  ['dʒ', 'postalveolar', 'affricate', 'voiced', 'ǰ', 'j'],
  ['tʃʰ', 'postalveolar', 'affricate', 'aspirated', 'čʰ', 'ch'],
  ['tʃʼ', 'postalveolar', 'affricate', 'ejective', 'č̣', 'ch'],
  ['tɕ', 'palatal', 'affricate', 'voiceless', 'ć', 'ch'],
  ['dʑ', 'palatal', 'affricate', 'voiced', 'đ', 'j'],
  ['ʈʂ', 'retroflex', 'affricate', 'voiceless', 'c̣', 'ch'],
  ['ɖʐ', 'retroflex', 'affricate', 'voiced', 'ẓ̌', 'j'],
  ['tɬ', 'alveolar', 'affricate', 'voiceless', 'ƛ', 'tl', 'lateral'],
  ['tɬʼ', 'alveolar', 'affricate', 'ejective', 'ƛ̣', 'tl', 'lateral'],
  ['pf', 'labiodental', 'affricate', 'voiceless', 'pf', 'pf'],
  ['kx', 'velar', 'affricate', 'voiceless', 'kḫ', 'kkh'],
  // fricatives
  ['ɸ', 'bilabial', 'fricative', 'voiceless', 'ɸ', 'f'],
  ['β', 'bilabial', 'fricative', 'voiced', 'β', 'v'],
  ['f', 'labiodental', 'fricative', 'voiceless', 'f', 'f'],
  ['v', 'labiodental', 'fricative', 'voiced', 'v', 'v'],
  ['θ', 'dental', 'fricative', 'voiceless', 'ṯ', 'th'],
  ['ð', 'dental', 'fricative', 'voiced', 'ḏ', 'dh'],
  ['s', 'alveolar', 'fricative', 'voiceless', 's', 's'],
  ['z', 'alveolar', 'fricative', 'voiced', 'z', 'z'],
  ['ʃ', 'postalveolar', 'fricative', 'voiceless', 'š', 'sh'],
  ['ʒ', 'postalveolar', 'fricative', 'voiced', 'ž', 'zh'],
  ['ʂ', 'retroflex', 'fricative', 'voiceless', 'ṣ̌', 'sh'],
  ['ʐ', 'retroflex', 'fricative', 'voiced', 'ẓ', 'zh'],
  ['ɕ', 'palatal', 'fricative', 'voiceless', 'ś', 'sh', 'palatalized'],
  ['ʑ', 'palatal', 'fricative', 'voiced', 'ź', 'zh', 'palatalized'],
  ['ç', 'palatal', 'fricative', 'voiceless', 'ḫ́', 'hy'],
  ['ʝ', 'palatal', 'fricative', 'voiced', 'ẏ', 'y'],
  ['x', 'velar', 'fricative', 'voiceless', 'ḫ', 'kh'],
  ['ɣ', 'velar', 'fricative', 'voiced', 'ġ', 'gh'],
  ['xʷ', 'velar', 'fricative', 'voiceless', 'ḫʷ', 'khw', 'labialized'],
  ['ɣʷ', 'velar', 'fricative', 'voiced', 'ġʷ', 'ghw', 'labialized'],
  ['χ', 'uvular', 'fricative', 'voiceless', 'ẖ', 'kh'],
  ['ʁ', 'uvular', 'fricative', 'voiced', 'ř', 'gh'],
  ['ħ', 'pharyngeal', 'fricative', 'voiceless', 'ḥ', 'h'],
  ['ʕ', 'pharyngeal', 'fricative', 'voiced', 'ʿ', "'"],
  ['h', 'glottal', 'fricative', 'voiceless', 'h', 'h'],
  ['ɦ', 'glottal', 'fricative', 'voiced', 'ɦ', 'h'],
  ['ɬ', 'alveolar', 'fricative', 'voiceless', 'ł', 'hl', 'lateral'],
  ['ɮ', 'alveolar', 'fricative', 'voiced', 'ɮ', 'zl', 'lateral'],
  ['sʲ', 'alveolar', 'fricative', 'voiceless', 'sʲ', 'sy', 'palatalized'],
  ['zʲ', 'alveolar', 'fricative', 'voiced', 'zʲ', 'zy', 'palatalized'],
  ['sˤ', 'alveolar', 'fricative', 'voiceless', 'ṣ', 's', 'pharyngealized'],
  ['ʍ', 'labiovelar', 'fricative', 'voiceless', 'ʍ', 'wh'],
  // nasals
  ['m', 'bilabial', 'nasal', 'voiced', 'm', 'm'],
  ['n', 'alveolar', 'nasal', 'voiced', 'n', 'n'],
  ['ɳ', 'retroflex', 'nasal', 'voiced', 'ṇ', 'n'],
  ['ɲ', 'palatal', 'nasal', 'voiced', 'ñ', 'ny'],
  ['ŋ', 'velar', 'nasal', 'voiced', 'ŋ', 'ng'],
  ['mʲ', 'bilabial', 'nasal', 'voiced', 'mʲ', 'my', 'palatalized'],
  ['nʲ', 'alveolar', 'nasal', 'voiced', 'nʲ', 'ny', 'palatalized'],
  ['m̥', 'bilabial', 'nasal', 'voiceless', 'm̥', 'hm'],
  ['n̥', 'alveolar', 'nasal', 'voiceless', 'n̥', 'hn'],
  // liquids
  ['l', 'alveolar', 'approximant', 'voiced', 'l', 'l', 'lateral'],
  ['ɭ', 'retroflex', 'approximant', 'voiced', 'ḷ', 'l', 'lateral'],
  ['ʎ', 'palatal', 'approximant', 'voiced', 'ĺ', 'ly', 'lateral'],
  ['ɫ', 'alveolar', 'approximant', 'voiced', 'ḻ', 'l', 'lateral+pharyngealized'],
  ['lʲ', 'alveolar', 'approximant', 'voiced', 'lʲ', 'ly', 'lateral+palatalized'],
  ['l̥', 'alveolar', 'approximant', 'voiceless', 'l̥', 'hl', 'lateral'],
  ['r', 'alveolar', 'trill', 'voiced', 'r', 'r'],
  ['ɾ', 'alveolar', 'tap', 'voiced', 'ɾ', 'r'],
  ['ɽ', 'retroflex', 'tap', 'voiced', 'ṛ', 'r'],
  ['ɹ', 'alveolar', 'approximant', 'voiced', 'ɹ', 'r'],
  ['ʀ', 'uvular', 'trill', 'voiced', 'ṟ', 'r'],
  ['rʲ', 'alveolar', 'trill', 'voiced', 'rʲ', 'ry', 'palatalized'],
  ['r̥', 'alveolar', 'trill', 'voiceless', 'r̥', 'hr'],
  // glides
  ['w', 'labiovelar', 'approximant', 'voiced', 'w', 'w'],
  ['j', 'palatal', 'approximant', 'voiced', 'y', 'y'],
  ['ɥ', 'palatal', 'approximant', 'voiced', 'ẅ', 'yw', 'labialized'],
  ['ʋ', 'labiodental', 'approximant', 'voiced', 'ʋ', 'v'],
  ['ɰ', 'velar', 'approximant', 'voiced', 'ɰ', 'g'],
];

type VRow = [ipa: string, height: number, back: number, round: boolean, scholar: string, plain: string];

/** Order is permanent. Append only (26 of at most 32 used). */
const VOWELS: VRow[] = [
  ['i', 6, 0, false, 'i', 'i'],
  ['y', 6, 0, true, 'ü', 'u'],
  ['ɨ', 6, 1, false, 'ï', 'i'],
  ['ʉ', 6, 1, true, 'ʉ', 'u'],
  ['ɯ', 6, 2, false, 'ı', 'i'],
  ['u', 6, 2, true, 'u', 'u'],
  ['ɪ', 5, 0, false, 'ɪ', 'i'],
  ['ʏ', 5, 0, true, 'ʏ', 'u'],
  ['ʊ', 5, 2, true, 'ʊ', 'u'],
  ['e', 4, 0, false, 'e', 'e'],
  ['ø', 4, 0, true, 'ö', 'o'],
  ['ɘ', 4, 1, false, 'ė', 'e'],
  ['ɵ', 4, 1, true, 'ȯ', 'o'],
  ['ɤ', 4, 2, false, 'õ', 'o'],
  ['o', 4, 2, true, 'o', 'o'],
  ['ə', 3, 1, false, 'ə', 'e'],
  ['ɛ', 2, 0, false, 'ɛ', 'e'],
  ['œ', 2, 0, true, 'œ', 'o'],
  ['ɜ', 2, 1, false, 'ɜ', 'e'],
  ['ʌ', 2, 2, false, 'ʌ', 'a'],
  ['ɔ', 2, 2, true, 'ɔ', 'o'],
  ['æ', 1, 0, false, 'æ', 'a'],
  ['ɐ', 1, 1, false, 'ɐ', 'a'],
  ['a', 0, 1, false, 'a', 'a'],
  ['ɑ', 0, 2, false, 'å', 'a'],
  ['ɒ', 0, 2, true, 'ɒ', 'o'],
];

export const BOUNDARY = 0;
export const VOWEL_BASE = 128;
export const LONG_BIT = 1;
export const NASAL_BIT = 2;

export const SEG_MASK = 0xff;
export const TONE_SHIFT = 8;
export const TONE_MASK = 0x700;
export const STRESS_BIT = 0x800;
/** One more than the largest segment code; lookup tables indexed by code have this length. */
export const CODE_SPACE = 0x1000;

export const TONES = ['', 'high', 'low', 'mid', 'rising', 'falling'] as const;

const MACRON: Record<string, string> = {
  a: 'ā', e: 'ē', i: 'ī', o: 'ō', u: 'ū', ü: 'ǖ', ö: 'ȫ', ə: 'ə̄', æ: 'ǣ',
};

function sonorityOf(manner: Manner, phonation: Phonation, lateral: boolean, place: Place): number {
  switch (manner) {
    case 'stop':
      return phonation === 'voiced' || phonation === 'breathy' ? 1.5 : 1;
    case 'affricate':
      return phonation === 'voiced' ? 2 : 1.5;
    case 'fricative':
      return phonation === 'voiced' ? 3 : 2.5;
    case 'nasal':
      return 4;
    case 'trill':
    case 'tap':
      return 5.5;
    case 'approximant':
      return lateral ? 5 : place === 'alveolar' ? 5.5 : 7;
  }
}

/** Indexed by segment id; holes are undefined. */
export const SEGMENTS: readonly (Segment | undefined)[] = (() => {
  const table: (Segment | undefined)[] = new Array(256).fill(undefined);
  CONSONANTS.forEach(([ipa, place, manner, phonation, scholar, plain, extra], i) => {
    const lateral = extra !== undefined && extra.startsWith('lateral');
    const tail = lateral ? extra!.slice(8) : (extra ?? 'none');
    const secondary: Secondary =
      tail === 'labialized' || tail === 'palatalized' || tail === 'pharyngealized' ? tail : 'none';
    table[i + 1] = {
      id: i + 1,
      kind: 'C',
      ipa,
      scholar,
      plain,
      place,
      manner,
      phonation,
      secondary,
      lateral,
      sonority: sonorityOf(manner, phonation, lateral, place),
    };
  });
  VOWELS.forEach(([ipa, height, back, round, scholar, plain], q) => {
    for (let bits = 0; bits < 4; bits++) {
      const long = (bits & LONG_BIT) !== 0;
      const nasal = (bits & NASAL_BIT) !== 0;
      const id = VOWEL_BASE + q * 4 + bits;
      table[id] = {
        id,
        kind: 'V',
        ipa: ipa + (nasal ? '\u0303' : '') + (long ? 'ː' : ''),
        scholar: (long ? (MACRON[scholar] ?? scholar + '\u0304') : scholar) + (nasal ? '\u0328' : ''),
        plain,
        height,
        back,
        round,
        long,
        nasal,
        quality: q,
        sonority: 8 + (6 - height) / 6,
      };
    }
  });
  return table;
})();

if (CONSONANTS.length > 127) throw new Error('Too many consonants for the segment space');

export const ALL_CONSONANTS: readonly Consonant[] = SEGMENTS.filter((s): s is Consonant => s?.kind === 'C');
export const ALL_VOWELS: readonly Vowel[] = SEGMENTS.filter((s): s is Vowel => s?.kind === 'V');

export function segId(code: number): number {
  return code & SEG_MASK;
}

export function toneOf(code: number): number {
  return (code & TONE_MASK) >> TONE_SHIFT;
}

export function isStressed(code: number): boolean {
  return (code & STRESS_BIT) !== 0;
}

export function isVowel(code: number): boolean {
  return (code & 0x80) !== 0;
}

export function segment(code: number): Segment {
  const s = SEGMENTS[code & SEG_MASK];
  if (!s) throw new Error(`No such segment: ${code & SEG_MASK}`);
  return s;
}

const BY_IPA = new Map<string, number>();
for (const s of SEGMENTS) if (s) BY_IPA.set(s.ipa, s.id);
// Common typing variants.
BY_IPA.set('g', BY_IPA.get('ɡ')!);
BY_IPA.set('gʷ', BY_IPA.get('ɡʷ')!);
BY_IPA.set('gʱ', BY_IPA.get('ɡʱ')!);
BY_IPA.set('gʲ', BY_IPA.get('ɡʲ')!);

/** Segment id for an IPA symbol of the table, or undefined. */
export function segByIpa(ipa: string): number | undefined {
  return BY_IPA.get(ipa);
}

/** Longest-match tokens for parsing IPA strings, longest first. */
export const IPA_TOKENS: readonly string[] = [...BY_IPA.keys()].sort((a, b) => b.length - a.length);

function consonantKey(c: Pick<Consonant, 'place' | 'manner' | 'phonation' | 'secondary' | 'lateral'>): string {
  return `${c.place}|${c.manner}|${c.phonation}|${c.secondary}|${c.lateral ? 1 : 0}`;
}

const CONSONANT_INDEX = new Map<string, number>();
for (const c of ALL_CONSONANTS) if (!CONSONANT_INDEX.has(consonantKey(c))) CONSONANT_INDEX.set(consonantKey(c), c.id);

/** The consonant with exactly these features, if the table has one. */
export function findConsonant(
  f: Pick<Consonant, 'place' | 'manner' | 'phonation' | 'secondary' | 'lateral'>,
): number | undefined {
  return CONSONANT_INDEX.get(consonantKey(f));
}

/** The vowel with exactly these features, if the table has one. */
export function findVowel(f: Pick<Vowel, 'height' | 'back' | 'round' | 'long' | 'nasal'>): number | undefined {
  for (let q = 0; q < VOWELS.length; q++) {
    const v = VOWELS[q]!;
    if (v[1] === f.height && v[2] === f.back && v[3] === f.round) {
      return VOWEL_BASE + q * 4 + (f.nasal ? NASAL_BIT : 0) + (f.long ? LONG_BIT : 0);
    }
  }
  return undefined;
}
