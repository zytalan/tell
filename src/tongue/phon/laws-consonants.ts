/**
 * Sound laws of single consonants: weakening and strengthening, voicing, palatalisation, velars and their kin, shifts of
 * whole rows, liquids, throat sounds. See schema.ts for how to read an entry.
 */
import { distance, has, nearest, seg, segs } from './features.ts';
import { ipaOf, listSounds } from './ipa.ts';
import { CONSONANTS, FRONT, FRONT_VOWELS, HIGH, HIGH_FRONT, ROUND, STOPS, VOWELS, sum, type Profile } from './profile.ts';
import {
  AFTER_CONSONANT,
  AFTER_I,
  AFTER_LIQUID,
  AFTER_NASAL,
  AFTER_ROUND,
  AFTER_STRESSED,
  AFTER_VOWEL,
  AFTER_WEAK,
  AMONG_VOICED,
  BEFORE_BACK,
  BEFORE_CONSONANT,
  BEFORE_FRONT,
  BEFORE_FRONT_BUT_S,
  BEFORE_I,
  BEFORE_ROUND,
  BEFORE_STRESSED,
  BEFORE_VOWEL,
  BESIDE_ROUND,
  BETWEEN,
  CODA,
  EVERYWHERE,
  FINAL,
  INITIAL,
  NOT_INITIAL,
  atLeast,
  beside,
  braces,
  custom,
  pairs,
  reach,
  room,
  row,
  rule,
  shift,
  written,
  type Pair,
  type Schema,
  type Where,
} from './schema.ts';

const VOICED_STOPS = segs('b d ɖ ɟ g ɢ gʷ');
const PLAIN_STOPS = segs('p t k q c ʈ kʷ');
const ASPIRATES = segs('pʰ tʰ ʈʰ kʰ kʷʰ tsʰ tʃʰ');
const T_AND_S = segs('t d ts dz s z n');
const has1 = (p: Profile, x: string): boolean => p.has(seg(x));
const without = (p: Profile, x: string): number => (p.hasAny(segs(x)) ? 0 : 1);

const BEFORE_T: Where = beside('V_T', 'before a voiceless stop', [], segs('p t k q ʈ c ts tʃ kʷ'));
const BEFORE_A = beside('_{a aː æ æː}', 'before a', [], segs('a aː æ æː'));
const BEFORE_U = beside('_{u uː}', 'before u', [], segs('u uː'));
const BEFORE_S = beside('_{s ʃ}', 'before s', [], segs('s ʃ'));
const NEXT_TO_S = beside('_s, s_', 'beside s', segs('s'), segs('s'));
const RUKI = beside('{r ɾ k g q u uː w i iː j}_', 'after r, u, k and i', segs('r ɾ k g q u uː w i iː j'), []);
const BEFORE_VOWEL_NOT_HIGH = beside('_[+syllabic -high]', 'before vowels other than i and u', [], VOWELS.filter((v) => !has(v, 'high')));

// ---------------------------------------------------------------------------------------------------------------
// Weakening
// ---------------------------------------------------------------------------------------------------------------

const LENITION: Schema[] = [
  row({
    id: 'voicing', name: 'Voicing between vowels', family: 'lenition', share: 1.9,
    seen: 'Latin to Spanish, Danish, Korean',
    drift: { strength: -1, voice: 1 },
    maps: [['p b t d ʈ ɖ c ɟ k g q ɢ kʷ gʷ ts dz tʃ dʒ tɕ dʑ', 1]],
    where: [[BETWEEN, 5], [AMONG_VOICED, 2], [AFTER_WEAK, 1]],
    parts: [['', 5], ['p t ʈ c k q kʷ', 2], ['k q kʷ', 0.7], ['t ʈ', 0.4], ['p', 0.3]],
    when: (p) => (atLeast(p, PLAIN_STOPS, 2) ? 1 : 0),
  }),
  row({
    id: 'voicing-spirants', name: 'Voicing of fricatives', family: 'lenition', share: 1.3,
    seen: 'Old English, Northern Italian, Proto-Germanic (Verner)',
    drift: { strength: -1, voice: 1 },
    maps: [['s z f v θ ð x ɣ ʃ ʒ ɸ β χ ʁ ɕ ʑ ʂ ʐ xʷ ɣʷ ɬ ɮ', 1]],
    where: [[BETWEEN, 4], [AMONG_VOICED, 1.5], [AFTER_WEAK, 3]],
    parts: [['', 4], ['s ʃ', 1.5], ['f ɸ θ x xʷ', 1]],
  }),
  row({
    id: 'voicing-nasal', name: 'Voicing after nasals', family: 'lenition', share: 1.3,
    seen: 'Modern Greek, Japanese, Zoque',
    drift: { voice: 1 },
    maps: [['p b t d ʈ ɖ c ɟ k g q ɢ kʷ gʷ ts dz tʃ dʒ tɕ dʑ', 1]],
    where: [[AFTER_NASAL, 4], [beside('R_', 'after nasals, liquids and glides', segs('m n ɲ ŋ ɳ r l ɾ w j'), []), 1]],
  }),
  row({
    id: 'spirants-voiced', name: 'Voiced stops become fricatives', family: 'lenition', share: 1.6,
    seen: 'Spanish, Greek, Hebrew, Dravidian',
    drift: { strength: -1 },
    maps: [['b β d ð g ɣ gʷ ɣʷ ɢ ʁ ɟ ʝ ɖ ɽ', 3], ['b v d ð g ɣ gʷ w ɢ ʁ ɟ ʝ ɖ ɽ', 2]],
    where: [[BETWEEN, 4], [AFTER_VOWEL, 3], [CODA, 0.6], [EVERYWHERE, 0.35]],
    parts: [['', 4], ['b g gʷ ɢ', 1], ['g gʷ ɢ', 1.2], ['b', 0.8], ['d ɖ', 0.4]],
  }),
  row({
    id: 'spirants-voiceless', name: 'Voiceless stops become fricatives', family: 'lenition', share: 0.9,
    seen: 'Hebrew and Aramaic, Tuscan, Irish',
    drift: { strength: -1 },
    maps: [['p ɸ t θ k x q χ kʷ xʷ', 2], ['p f t θ k x q χ kʷ xʷ', 2], ['p f k x q χ kʷ xʷ', 1]],
    where: [[AFTER_VOWEL, 3], [BETWEEN, 3], [CODA, 1.4], [AFTER_STRESSED, 0.4]],
    parts: [['', 3], ['k q kʷ', 2], ['p', 0.6], ['p k q kʷ', 0.6]],
  }),
  row({
    id: 'k-to-x', name: 'Back stops become fricatives', family: 'lenition', share: 0.5,
    seen: 'Hungarian, Khalkha Mongolian, Liverpool English',
    drift: { strength: -1 },
    maps: [['k x kʰ x q χ', 1]],
    where: [[BEFORE_BACK, 1.5], [BEFORE_VOWEL_NOT_HIGH, 1], [NOT_INITIAL, 0.7], [CODA, 1]],
    parts: [['k kʰ', 2], ['q', 1]],
    when: (p) => 0.4 + 0.6 * without(p, 'x'),
  }),
  row({
    id: 'stops-before-stops', name: 'Stops become fricatives before stops', family: 'lenition', share: 1.4,
    seen: 'Modern Greek, Celtic, Germanic, Persian',
    drift: { strength: -1 },
    maps: [['p f k x q χ b v g ɣ kʷ x', 3], ['p ɸ k x q χ kʷ x', 1]],
    where: [[BEFORE_T, 3], [BEFORE_CONSONANT, 1]],
  }),
  row({
    id: 'spirants-to-glides', name: 'Voiced fricatives become glides', family: 'lenition', share: 1.5,
    seen: 'Middle English, Danish, Turkish',
    drift: { strength: -1 },
    maps: [['β w ɣʷ w ɣ w ʝ j v w', 2], ['ɣ j ʝ j', 2], ['β w ʝ j', 1]],
    where: [[BETWEEN, 2], [AFTER_ROUND, 1.5], [CODA, 2], [BEFORE_FRONT, 1], [EVERYWHERE, 1]],
    when: (p) => (p.hasAny(segs('β ɣ ʝ ɣʷ')) ? 1 : 0),
  }),
  row({
    id: 'spirant-loss', name: 'Loss of voiced fricatives', family: 'lenition', share: 1.5,
    seen: 'French, Portuguese, Danish',
    drift: { strength: -1 },
    maps: [['ɣ 0 ʝ 0 ɰ 0', 3], ['ð 0', 2], ['β 0', 1], ['ɣ 0 ð 0 β 0', 1.5], ['ɦ 0', 1]],
    where: [[BETWEEN, 4], [EVERYWHERE, 0.6], [FINAL, 1]],
  }),
  row({
    id: 'voiced-stop-loss', name: 'Loss of voiced stops between vowels', family: 'lenition', share: 0.7,
    seen: 'Portuguese, French, Prakrit',
    drift: { strength: -1 },
    maps: [['g 0', 3], ['d 0', 1.5], ['g 0 d 0', 1]],
    where: [[BETWEEN, 1]],
  }),
  row({
    id: 's-to-h', name: 's becomes h', family: 'lenition', share: 1.2,
    seen: 'Greek, Iranian, Armenian, Welsh, Polynesian',
    drift: { strength: -1, throat: 1 },
    maps: [['s h', 1]],
    where: [[beside('#_V, V_V', 'before a vowel at the beginning of a word and between vowels', [0], []), 3], [CODA, 2.5], [INITIAL, 1], [BETWEEN, 1], [EVERYWHERE, 0.8]],
  }),
  row({
    id: 'f-to-h', name: 'Lip fricatives become h', family: 'lenition', share: 1.4,
    seen: 'Spanish, Japanese, Hawaiian',
    drift: { strength: -1, throat: 1 },
    maps: [['f h ɸ h', 1]],
    where: [[INITIAL, 2], [EVERYWHERE, 2], [BEFORE_VOWEL, 1]],
  }),
  row({
    id: 'p-to-f', name: 'p becomes a fricative', family: 'lenition', share: 0.8,
    seen: 'Arabic, Celtic, Japanese, Kannada',
    drift: { strength: -1 },
    maps: [['p ɸ', 1.4], ['p f', 2]],
    where: [[EVERYWHERE, 2], [INITIAL, 1], [BEFORE_VOWEL, 1.4]],
    when: (p) => (has1(p, 'f') || has1(p, 'ɸ') ? 0.35 : 1),
  }),
  row({
    id: 'x-to-h', name: 'Back fricatives become h', family: 'lenition', share: 1.5,
    seen: 'Germanic, Caribbean Spanish',
    drift: { strength: -1 },
    maps: [['x h χ h xʷ ʍ', 3], ['ħ h x h χ h', 1], ['x h', 1]],
    where: [[EVERYWHERE, 2], [INITIAL, 2], [BEFORE_VOWEL, 2]],
  }),
  row({
    id: 'flapping', name: 'Stops become a flap', family: 'lenition', share: 1,
    seen: 'Tagalog, American English, Hausa',
    drift: { strength: -1 },
    maps: [['d ɾ ɗ ɾ', (p) => (has1(p, 'r') ? 0.4 : 2)], ['d r', (p) => (has1(p, 'r') ? 2 : 0)], ['t ɾ d ɾ', 0.5]],
    where: [[BETWEEN, 3], [AFTER_STRESSED, 1]],
  }),
  custom({
    id: 'chain-lenition', name: 'Chain of weakening', family: 'lenition', drift: { strength: -1, voice: 1, twins: -1 },
    seen: 'Western Romance, Welsh',
    weight: (p) => (p.followed(STOPS, STOPS) > 0 && twins(p, PLAIN_STOPS) > 0.02 * p.words && atLeast(p, VOICED_STOPS, 2) && atLeast(p, PLAIN_STOPS, 2) ? 0.9 : 0),
    instances: (_, p) => {
      const weak = pairs('b β d ð g ɣ gʷ ɣʷ').filter(([a]) => p.between[a]! > 0);
      const voiced = pairs('p b t d k g kʷ gʷ').filter(([a]) => p.between[a]! > 0);
      if (weak.length < 2 || voiced.length < 2) return [];
      return [
        {
          rules: [rule(weak, BETWEEN), rule(voiced, BETWEEN), 'P: > P'],
          gloss: `Between vowels every stop takes the place of the next weaker one: ${listSounds(weak.map((x) => x[0]))} become fricatives, ${listSounds(voiced.map((x) => x[0]))} become voiced, long stops become short.`,
        },
      ];
    },
  }),
  row({
    id: 'deaffrication', name: 'Affricates become fricatives', family: 'lenition', share: 1.4,
    seen: 'French, Portuguese, Andalusian',
    drift: { strength: -1 },
    maps: [['tʃ ʃ dʒ ʒ ts s dz z tɕ ɕ dʑ ʑ ʈʂ ʂ ɖʐ ʐ tʃʰ ʃ tsʰ s', 3], ['dʒ ʒ dz z dʑ ʑ ɖʐ ʐ', 2.5], ['ts s dz z tsʰ s', 1.5], ['tʃ ʃ dʒ ʒ tɕ ɕ dʑ ʑ', 1.5]],
    where: [[EVERYWHERE, 4], [BETWEEN, 1.4], [NOT_INITIAL, 0.6], [CODA, 0.8]],
  }),
  row({
    id: 'm-lenition', name: 'm weakens between vowels', family: 'lenition', share: 0.35,
    seen: 'Irish, Breton, Babylonian',
    drift: { strength: -1 },
    maps: [['m w', 2], ['m v', 1], ['m β', 1]],
    where: [[BETWEEN, 1]],
  }),
  row({
    id: 'initial-dropping', name: 'Loss of an initial consonant', family: 'lenition', share: 0.45,
    seen: 'Paman languages, Oceanic, Old Irish (p)',
    drift: { strength: -1 },
    maps: [['p 0', 1], ['k 0 kʷ w', 1], ['ŋ 0', 2], ['g 0', 1], ['w 0 j 0', 1.5], ['b 0', 0.4]],
    where: [[INITIAL, 1]],
    when: (p) => (p.length > 4 ? 1 : 0),
  }),
  row({
    id: 'w-loss', name: 'Loss of w', family: 'lenition', share: 1.5,
    seen: 'Old Norse, Greek, English',
    drift: { strength: -1 },
    maps: [['w 0 ɥ 0', 1]],
    where: [[AFTER_CONSONANT, 1], [BEFORE_ROUND, 3], [AFTER_ROUND, 0.5], [BETWEEN, 1.4], [INITIAL, 0.5], [BEFORE_VOWEL, 0.4]],
  }),
  row({
    id: 'j-loss', name: 'Loss of j', family: 'lenition', share: 1.4,
    seen: 'Greek, Armenian, Old Norse, English',
    drift: { strength: -1 },
    maps: [['j 0', 1]],
    where: [[AFTER_CONSONANT, 1.2], [BETWEEN, 1.5], [BEFORE_I, 3], [INITIAL, 0.6]],
  }),
  row({
    id: 'n-loss', name: 'Loss of nasals between vowels', family: 'lenition', share: 0.4,
    seen: 'Portuguese, Basque, Gascon',
    drift: { strength: -1, nose: 1 },
    maps: [['n 0', 1]],
    where: [[BETWEEN, 1]],
    when: (p) => (p.count[seg('n')]! > 0.2 * p.words ? 1 : 0),
  }),
];

function twins(p: Profile, ids: readonly number[]): number {
  let n = 0;
  for (const c of ids) n += p.followed([c], [c]);
  return n;
}

// ---------------------------------------------------------------------------------------------------------------
// Strengthening
// ---------------------------------------------------------------------------------------------------------------

const FORTITION: Schema[] = [
  row({
    id: 'j-fortition', name: 'j hardens', family: 'fortition', share: 2,
    seen: 'Italian, Kyrgyz, Argentine Spanish, Greek',
    drift: { strength: 1, palate: 1 },
    maps: [['j dʒ', 4], ['j ʒ', 1], ['j ʝ', 0.4], ['j z', 0.4], ['j ɟ', 1]],
    where: [[INITIAL, 4], [BEFORE_VOWEL, 1.6]],
  }),
  row({
    id: 'w-fortition', name: 'w hardens', family: 'fortition', share: 2.4,
    seen: 'Romance, Slavic, German, Persian, Welsh',
    drift: { strength: 1 },
    maps: [['w v', 3], ['w β', 0.7], ['w ʋ', 0.5], ['w gʷ', 1.5], ['w b', 1.5]],
    where: [[BEFORE_VOWEL, 3], [INITIAL, 1.6]],
  }),
  row({
    id: 'l-to-d', name: 'Liquids harden to d', family: 'fortition', share: 0.8,
    seen: 'Tswana, Ganda, Fula, Hopi',
    drift: { strength: 1 },
    maps: [['l d', 2], ['ɾ d', 1.4], ['l d ɾ d', 0.4]],
    where: [[{ ...BEFORE_VOWEL, at: '_[+syllabic +high]', says: 'before high vowels', count: (p, c) => p.followed([c], HIGH) }, 2], [INITIAL, 1.4], [AFTER_NASAL, 1]],
  }),
  row({
    id: 's-to-t', name: 'Fricatives become stops', family: 'fortition', share: 0.6,
    seen: 'Vietnamese, Kuki-Chin, Finnish in loans',
    drift: { strength: 1 },
    maps: [['s t', 1.4], ['f p ɸ p', 1], ['x k χ q', 1.4], ['f p s t x k', 0.6]],
    where: [[INITIAL, 2], [AFTER_NASAL, 1.4], [CODA, 0.6], [EVERYWHERE, 0.8]],
  }),
  row({
    id: 'dental-stopping', name: 'Dental fricatives become stops', family: 'fortition', share: 2.2,
    seen: 'German, Swedish, Dutch, spoken Arabic',
    drift: { strength: 1 },
    maps: [['θ t ð d', 1]],
    where: [[EVERYWHERE, 4], [INITIAL, 0.8], [beside('_C, C_', 'beside a consonant', CONSONANTS, CONSONANTS), 0.5]],
    parts: [['', 3], ['ð', 1], ['θ', 0.6]],
  }),
  row({
    id: 'dental-shift', name: 'Dental fricatives change place', family: 'fortition', share: 1.6,
    seen: 'Latin, London English, Persian',
    maps: [['θ s ð z', 2], ['θ f ð v', 1], ['θ s', 0.5], ['θ h', 0.5], ['ð l', 0.3]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'spirants-to-stops', name: 'Voiced fricatives harden', family: 'fortition', share: 2.2,
    seen: 'German, Spanish, Bantu after nasals',
    drift: { strength: 1 },
    maps: [['β b v b ð d ɣ g ʁ ɢ', 3], ['β b v b', 1.2], ['ð d', 1], ['ɣ g', 1.2]],
    where: [[INITIAL, 2], [AFTER_NASAL, 2.5], [AFTER_LIQUID, 1], [EVERYWHERE, 0.8]],
  }),
  row({
    id: 'spirants-unvoiced', name: 'Fricatives become voiceless', family: 'fortition', share: 1.1,
    seen: 'Spanish, Dutch',
    drift: { strength: 1, voice: -1 },
    maps: [['z s ʒ ʃ v f ð θ ɣ x β ɸ ʁ χ ʐ ʂ ʑ ɕ', 1], ['z s ʒ ʃ ʐ ʂ ʑ ɕ dz ts dʒ tʃ', 1.2], ['ɣ x ʁ χ', 0.6]],
    where: [[EVERYWHERE, 3], [INITIAL, 1]],
  }),
  row({
    id: 'dissimilated-spirants', name: 'Fricatives harden beside s', family: 'dissimilation', share: 1.3,
    seen: 'Modern Greek, German (Fuchs)',
    drift: { strength: 1 },
    maps: [['x k χ q f p θ t ɸ p', 1]],
    where: [[NEXT_TO_S, 2], [BEFORE_S, 1.5]],
  }),
  row({
    id: 'aspiration', name: 'Voiceless stops become aspirated', family: 'fortition', share: 1.4,
    seen: 'Germanic, Armenian, Danish',
    drift: { strength: 1 },
    maps: [['p pʰ t tʰ k kʰ kʷ kʷʰ', 3], ['p pʰ t tʰ k kʰ kʷ kʷʰ ts tsʰ tʃ tʃʰ', 1]],
    where: [[INITIAL, 2], [BEFORE_STRESSED, 1.6]],
    when: (p) => without(p, 'pʰ tʰ kʰ') * room(p),
  }),
  row({
    id: 'implosion', name: 'Voiced stops become implosive', family: 'fortition', share: 0.5,
    seen: 'Vietnamese, Khmer, Swahili',
    maps: [['b ɓ d ɗ', 3], ['b ɓ d ɗ g ɠ', 0.6]],
    where: [[INITIAL, 2], [BEFORE_VOWEL, 1.5]],
    when: (p) => without(p, 'ɓ ɗ') * room(p),
  }),
  row({
    id: 'affrication-after-n', name: 's becomes ts after nasals and liquids', family: 'epenthesis', share: 0.9,
    seen: 'Central Italian, Yiddish, Zulu',
    drift: { strength: 1 },
    maps: [['s ts z dz ʃ tʃ ʒ dʒ', 3], ['s ts', 1]],
    where: [[AFTER_NASAL, 3], [beside('{n l r ɾ}_', 'after n, l and r', segs('n l r ɾ'), []), 2]],
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Palatal and hushing sounds
// ---------------------------------------------------------------------------------------------------------------

/** What velars become when the front of the tongue takes over, by depth. */
const HUSH = 'k tʃ g dʒ x ʃ ɣ ʒ kʰ tʃʰ gʱ dʒ kʼ tʃʼ ŋ ɲ';
const HISS = 'k ts g dz x s ɣ z kʰ tsʰ gʱ dz kʼ tsʼ ŋ n';
const SOFT = 'k tɕ g dʑ x ɕ ɣ ʑ kʰ tɕ gʱ dʑ kʼ tɕ ŋ ɲ';
const PALATAL = 'k c g ɟ x ç ɣ ʝ ŋ ɲ';
const newness = (sounds: string, many: number, few: number) => {
  const ids = segs(sounds);
  return (p: Profile): number => (p.hasAny(ids) ? few : many);
};

/** Consonant and j melted into one. */
function yod(p: Profile, map: string): Pair[] {
  return pairs(map).filter(([a]) => p.followed([a], [seg('j')]) > 0);
}
const yodRule = (list: readonly Pair[]): string => `${list.map(([a]) => ipaOf(a) + 'j').join(' ')} > ${list.map(([, b]) => ipaOf(b)).join(' ')}`;

const PALATALISATION: Schema[] = [
  row({
    id: 'velar-palatalisation', name: 'Palatalisation of velars', family: 'palatalisation', share: 3,
    seen: 'Slavic, Italian, English, Indo-Iranian, Mandarin',
    drift: { palate: 1 },
    maps: [[HUSH, newness('tʃ', 4, 3)], [HISS, newness('ts', 1.6, 1)], [SOFT, newness('tɕ', 1.4, 1)], [PALATAL, 0.6]],
    where: [[BEFORE_FRONT, 3], [BEFORE_FRONT_BUT_S, 1.4], [BEFORE_I, 3]],
    parts: [['', 5], ['k g kʰ gʱ kʼ', 1.4], ['g ɣ', 0.6]],
  }),
  row({
    id: 'velar-palatalisation-a', name: 'Palatalisation of velars before a', family: 'palatalisation', share: 0.35,
    seen: 'French, Romansh, Friulian',
    drift: { palate: 1 },
    maps: [['k tʃ g dʒ x ʃ kʰ tʃʰ', 2], [SOFT, 1]],
    where: [[BEFORE_A, 1]],
    // Before a the tongue is reached last, when i and e have already had their way.
    when: (p) => (p.followed(segs('k g'), FRONT_VOWELS) < 0.02 * p.words ? 1 : 0),
  }),
  row({
    id: 'velar-palatalisation-after', name: 'Palatalisation of velars after i', family: 'palatalisation', share: 0.6,
    seen: 'Slavic, Old English',
    drift: { palate: 1 },
    maps: [['k tʃ g dʒ x ʃ ɣ ʒ', 2], ['k ts g dz x s', 1], ['k c g ɟ x ç ŋ ɲ', 0.5]],
    where: [[AFTER_I, 1]],
  }),
  custom({
    id: 'yod-melting', name: 'Consonants melt with j', family: 'palatalisation', drift: { palate: 1 },
    seen: 'English, Late Latin, Slavic, Greek',
    weight: (p) => 2.4 * reach(p, p.followed(segs('t d s z n l k g ts'), [seg('j')])),
    instances: (rng, p) => {
      const sets: [string, number][] = [
        ['t tʃ d dʒ s ʃ z ʒ n ɲ l ʎ k tʃ g dʒ ts tʃ x ʃ', 4],
        ['t ts d dz s ʃ z ʒ n ɲ l ʎ k ts g dz x ʃ', 2],
        ['t tɕ d dʑ s ɕ z ʑ n ɲ l ʎ k tɕ g dʑ x ɕ', 1.4],
        ['n ɲ l ʎ', 1.4],
        ['t s d z', 0.5],
      ];
      return [0, 1, 2]
        .map(() => yod(p, sets[Math.max(0, rng.weighted(sets.map((x) => x[1])))]![0]))
        .filter((l) => l.length > 0)
        .map((l) => ({ rules: [yodRule(l)], gloss: `${listSounds(l.map((x) => x[0]))} ${l.length === 1 ? 'melts' : 'melt'} with a following j into ${listSounds([...new Set(l.map((x) => x[1]))])}.` }));
    },
  }),
  custom({
    id: 'labial-yod', name: 'j hardens after lip sounds', family: 'palatalisation', drift: { palate: 1, strength: 1 },
    seen: 'French, Slavic, Tswana, Moldavian',
    weight: (p) => 0.8 * reach(p, p.followed(segs('p b m v f ɸ β'), [seg('j')])),
    instances: (rng, p) => {
      const own = p.own(segs('p b m v f ɸ β')).filter((c) => p.followed([c], [seg('j')]) > 0);
      if (own.length === 0) return [];
      const list = braces(own);
      if (has1(p, 'ʎ') || rng.chance(0.4)) return [{ rules: [`j > ʎ / ${list}_`], gloss: `After ${listSounds(own)} j becomes ʎ.` }];
      const melt = pairs('p tʃ b dʒ m ɲ v dʒ f ʃ β dʒ ɸ ʃ').filter(([a]) => own.includes(a));
      return [{ rules: [yodRule(melt)], gloss: `${listSounds(melt.map((x) => x[0]))} ${melt.length === 1 ? 'melts' : 'melt'} with a following j into ${listSounds([...new Set(melt.map((x) => x[1]))])}.` }];
    },
  }),
  row({
    id: 'dental-assibilation', name: 'Dental stops hiss before i', family: 'palatalisation', share: 1.8,
    seen: 'Finnish, Greek, Japanese, Quebec French, Bantu',
    drift: { palate: 1 },
    maps: [['t ts d dz', 2.4], ['t tʃ d dʒ', 2], ['t tɕ d dʑ', 1], ['t s', 1.2]],
    where: [[BEFORE_I, 4], [beside('_[+syllabic +high]', 'before i and u', [], VOWELS.filter((v) => has(v, 'high'))), 0.8]],
    parts: [['', 3], ['t', 1.2]],
  }),
  row({
    id: 'dental-before-u', name: 'Dental stops hiss before u', family: 'palatalisation', share: 0.4,
    seen: 'Japanese, Bantu',
    maps: [['t ts d dz', 1]],
    where: [[BEFORE_U, 1]],
  }),
  row({
    id: 's-palatalisation', name: 'Palatalisation of s', family: 'palatalisation', share: 1.6,
    seen: 'Korean, Japanese, Polish',
    drift: { palate: 1 },
    maps: [['s ʃ z ʒ', newness('ʃ', 3, 2)], ['s ɕ z ʑ', newness('ɕ', 1, 1)]],
    where: [[BEFORE_I, 4], [BEFORE_FRONT, 1]],
  }),
  row({
    id: 'nl-palatalisation', name: 'Palatalisation of n and l', family: 'palatalisation', share: 1.2,
    seen: 'Slavic, Basque, Greek dialects',
    drift: { palate: 1 },
    maps: [['n ɲ l ʎ', 3], ['n ɲ', 1.5]],
    where: [[BEFORE_I, 3], [BEFORE_FRONT, 0.8], [AFTER_I, 0.8]],
  }),
  custom({
    id: 'soft-consonants', name: 'Softening of consonants', family: 'palatalisation', drift: { palate: 1 },
    seen: 'Russian, Irish, Lithuanian, Marshallese',
    weight: (p) => (p.hasAny(segs('tʲ nʲ lʲ pʲ')) ? 0 : 0.5 * room(p) * reach(p, p.followed(CONSONANTS, HIGH_FRONT))),
    instances: (rng, p) => {
      const list = pairs('p pʲ b bʲ m mʲ t tʲ d dʲ n nʲ s sʲ z zʲ l lʲ r rʲ k kʲ g gʲ').filter(([a]) => p.followed([a], FRONT) > 0);
      const some = rng.chance(0.4) ? list.filter(([a]) => has(a, 'coronal')) : list;
      const where = rng.chance(0.6) ? BEFORE_I : BEFORE_FRONT;
      return [{ rules: [rule(some, where), 'j > 0 / [+palatalized]_'], gloss: `${where.says.charAt(0).toUpperCase() + where.says.slice(1)} consonants become soft.` }];
    },
  }),
  row({
    id: 'soft-loss', name: 'Soft consonants harden', family: 'palatalisation', share: 1.4,
    seen: 'Czech, Belarusian',
    drift: { palate: -1 },
    maps: [['pʲ p bʲ b mʲ m tʲ t dʲ d nʲ n sʲ s zʲ z lʲ l rʲ r kʲ k gʲ g', 1]],
    where: [[EVERYWHERE, 2], [CODA, 2], [BEFORE_CONSONANT, 1.4]],
    parts: [['', 3], ['pʲ bʲ mʲ', 2], ['rʲ', 0.8]],
  }),
  row({
    id: 'soft-to-palatal', name: 'Soft consonants become palatal', family: 'palatalisation', share: 1.6,
    seen: 'Polish, Irish dialects, Upper Sorbian',
    drift: { palate: 1 },
    maps: [['tʲ tɕ dʲ dʑ sʲ ɕ zʲ ʑ nʲ ɲ lʲ ʎ rʲ ʒ kʲ c gʲ ɟ', 2], ['tʲ tʃ dʲ dʒ sʲ ʃ zʲ ʒ nʲ ɲ lʲ ʎ rʲ r', 2], ['tʲ ts dʲ dz sʲ s zʲ z nʲ ɲ lʲ l', 0.8]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'yeismo', name: 'ʎ becomes j', family: 'palatalisation', share: 2.4,
    seen: 'Spanish, French, Hungarian',
    drift: { palate: -1, strength: -1 },
    maps: [['ʎ j', 5], ['ʎ ʒ', 0.8], ['ʎ l', 1]],
    where: [[EVERYWHERE, 4], [CODA, 0.5], [BETWEEN, 0.5]],
  }),
  row({
    id: 'gn-loss', name: 'ɲ loses its colour', family: 'palatalisation', share: 1.1,
    seen: 'Malagasy, Polynesian',
    drift: { palate: -1 },
    maps: [['ɲ n', 4], ['ɲ j', 0.8], ['ɲ ŋ', 0.4]],
    where: [[EVERYWHERE, 1.6], [CODA, 2], [FINAL, 1]],
  }),
  row({
    id: 'hush-to-hiss', name: 'Hushing sounds become hissing', family: 'palatalisation', share: 1.2,
    seen: 'Polish dialects, Venetian, Lower Sorbian',
    drift: { palate: -1 },
    maps: [['ʃ s ʒ z tʃ ts dʒ dz tɕ ts dʑ dz ɕ s ʑ z tʃʰ tsʰ tʃʼ tsʼ', 3], ['tʃ ts dʒ dz tɕ ts dʑ dz', 1.5], ['ʃ s ʒ z ɕ s ʑ z', 1.5]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 's-before-consonant', name: 's becomes ʃ before consonants', family: 'palatalisation', share: 0.9,
    seen: 'German, Portuguese, Romansh',
    drift: { palate: 1 },
    maps: [['s ʃ z ʒ', 1]],
    where: [[beside('#_C', 'at the beginning of a word before a consonant', [], CONSONANTS), 1.4], [BEFORE_CONSONANT, 1.4], [beside('_{t tʰ d n l}', 'before t, d, n and l', [], segs('t tʰ d n l')), 0.8]],
  }),
  row({
    id: 'ruki', name: 's becomes ʃ after r, u, k and i', family: 'palatalisation', share: 0.6,
    seen: 'Indo-Iranian, Slavic, Lithuanian',
    drift: { palate: 1 },
    maps: [['s ʃ z ʒ', newness('ʃ', 3, 1.5)], ['s ʂ z ʐ', newness('ʈ ʂ', 0, 3)], ['s x', 0.4]],
    where: [[RUKI, 1]],
  }),
  row({
    id: 'sh-to-x', name: 'Hushing sounds move back to x', family: 'palatalisation', share: 0.9,
    seen: 'Spanish, Pashto, Swedish',
    drift: { palate: -1 },
    maps: [['ʃ x ʒ x', 1], ['ʃ x', 1], ['ʂ x ʃ x', 1]],
    where: [[EVERYWHERE, 1]],
    when: (p) => (p.hasAny(segs('ʃ ʂ')) ? 1 : 0),
  }),
  row({
    id: 'retroflexion', name: 'Hushing sounds curl back', family: 'palatalisation', share: 0.55,
    seen: 'Polish, Mandarin, Russian',
    maps: [['ʃ ʂ ʒ ʐ tʃ ʈʂ dʒ ɖʐ', 1]],
    where: [[EVERYWHERE, 1]],
    when: (p) => (p.hasAny(segs('ʈ ɖ ɕ tɕ')) ? 1.4 : 0.5),
  }),
  row({
    id: 'curl-loss', name: 'Curled sounds straighten', family: 'palatalisation', share: 1,
    seen: 'Taiwanese Mandarin, Hanoi Vietnamese',
    maps: [['ʂ s ʐ z ʈʂ ts ɖʐ dz', 2], ['ʂ ʃ ʐ ʒ ʈʂ tʃ ɖʐ dʒ', 2]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'palatal-stops', name: 'Palatal stops become affricates', family: 'palatalisation', share: 1.6,
    seen: 'Indo-Aryan, Old French, Malay',
    drift: { palate: 1 },
    maps: [['c tʃ ɟ dʒ', 4], ['c tɕ ɟ dʑ', 2], ['c ts ɟ dz', 1.4]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'c-cedilla', name: 'ç changes place', family: 'palatalisation', share: 1.4,
    seen: 'Rhineland German, Norwegian dialects',
    maps: [['ç ʃ ʝ j', 2], ['ç h ʝ j', 1.5], ['ç x ʝ ɣ', 1], ['ç s', 0.5]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'ich-laut', name: 'x follows the tongue forward', family: 'palatalisation', share: 0.4,
    seen: 'German, Greek',
    drift: { palate: 1 },
    maps: [['x ç ɣ ʝ', 1]],
    where: [[AFTER_I, 1], [BEFORE_FRONT, 1]],
    when: room,
  }),
  row({
    id: 'sibilant-merger', name: 'Two hissing rows become one', family: 'palatalisation', share: 1.6,
    seen: 'Cantonese, Vietnamese, Serbian dialects',
    maps: [['ɕ ʃ ʑ ʒ tɕ tʃ dʑ dʒ', 2], ['ʂ ʃ ʐ ʒ ʈʂ tʃ ɖʐ dʒ', 1.4], ['ɕ s ʑ z tɕ ts dʑ dz', 0.8]],
    where: [[EVERYWHERE, 1]],
    when: (p) => (p.hasAny(segs('ʃ tʃ ʒ dʒ')) && p.hasAny(segs('ɕ tɕ ʂ ʈʂ')) ? 1.4 : 0.3),
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Velars, uvulars, labiovelars
// ---------------------------------------------------------------------------------------------------------------

const VELARS: Schema[] = [
  custom({
    id: 'satem', name: 'Palatal stops become fricatives, rounded velars become plain', family: 'velars', drift: { palate: 1 },
    seen: 'Indo-Iranian, Balto-Slavic, Armenian, Albanian',
    weight: (p) => (p.hasAny(segs('c ɟ kʲ')) && p.hasAny(segs('k kʷ')) ? 2 * reach(p, sum(p.count, segs('c ɟ kʲ gʲ'))) : 0),
    instances: (rng, p) => {
      const outcomes = ['c s ɟ z kʲ s gʲ z', 'c ʃ ɟ ʒ kʲ ʃ gʲ ʒ', 'c ɕ ɟ ʑ kʲ ɕ gʲ ʑ', 'c ts ɟ dz kʲ ts gʲ dz', 'c θ ɟ ð kʲ θ gʲ ð'];
      const round = pairs('kʷ k gʷ g gʷʱ gʱ kʷʰ kʰ').filter(([a]) => p.has(a));
      return rng.sample(outcomes, 3).map((o) => {
        const list = pairs(o).filter(([a]) => p.has(a));
        const d = shift(list);
        return round.length === 0 ? { ...d, name: 'Palatal stops become fricatives' } : { rules: [...d.rules, rule(round)], gloss: `${d.gloss.slice(0, -1)}, while ${listSounds(round.map((x) => x[0]))} ${round.length === 1 ? 'loses its' : 'lose their'} rounding.` };
      });
    },
  }),
  row({
    id: 'centum', name: 'Palatal stops fall in with velars', family: 'velars', share: 1.2,
    seen: 'Greek, Latin, Celtic, Tocharian',
    drift: { palate: -1 },
    maps: [['c k ɟ g kʲ k gʲ g', 1]],
    where: [[EVERYWHERE, 3], [BEFORE_CONSONANT, 1], [BEFORE_BACK, 0.8]],
    when: (p) => (has1(p, 'k') ? 1 : 0),
  }),
  row({
    id: 'kw-to-p', name: 'Rounded velars become labial', family: 'velars', share: 0.8,
    seen: 'Greek, Oscan, Welsh, Romanian',
    maps: [['kʷ p gʷ b gʷʱ bʱ kʷʰ pʰ kʷʼ pʼ qʷ p', 1]],
    where: [[EVERYWHERE, 3], [beside('_{a aː o oː ɔ ɔː}, _C', 'before a and o and before consonants', [], segs('a aː o oː ɔ ɔː')), 1.2]],
  }),
  row({
    id: 'kw-to-k', name: 'Rounded velars become plain', family: 'velars', share: 0.9,
    seen: 'French, Irish, Slavic, Greek beside u',
    drift: { strength: -1 },
    maps: [['kʷ k gʷ g gʷʱ gʱ kʷʰ kʰ kʷʼ kʼ xʷ x ɣʷ ɣ qʷ q', 1]],
    where: [[EVERYWHERE, 1.6], [BESIDE_ROUND, 2.4], [BEFORE_FRONT, 1], [beside('_{C #}', 'at the end of a syllable', [], [0, ...CONSONANTS]), 1]],
  }),
  row({
    id: 'kw-to-t', name: 'Rounded velars become dental before front vowels', family: 'velars', share: 0.45,
    seen: 'Greek, Lycian',
    maps: [['kʷ t gʷ d gʷʱ dʱ kʷʰ tʰ', 2], ['kʷ tʃ gʷ dʒ', 1]],
    where: [[BEFORE_FRONT, 1]],
  }),
  row({
    id: 'xw-to-f', name: 'Rounded fricatives move to the lips', family: 'velars', share: 1.8,
    seen: 'Latin, Aberdeen Scots',
    maps: [['xʷ f ʍ f ɣʷ w', 3], ['xʷ h ʍ w ɣʷ g', 1], ['ʍ w', 1.4]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'velar-rounding', name: 'Velars take rounding from a vowel', family: 'velars', share: 1.2,
    seen: 'Chaha, Nuxalk, Hausa',
    maps: [['k kʷ g gʷ x xʷ', 3], ['k kʷ g gʷ x xʷ kʼ kʷʼ kʰ kʷʰ q qʷ', 1]],
    where: [[beside('[+round]_V', 'after rounded vowels and before another vowel', ROUND, []), 2], [BEFORE_ROUND, 1]],
    when: (p) => (p.hasAny(segs('kʷ gʷ')) ? 0.6 : room(p)),
  }),
  custom({
    id: 'kw-fusion', name: 'Velar and w become one sound', family: 'velars',
    seen: 'Latin, Amharic, Cantonese',
    weight: (p) => 1.2 * reach(p, p.followed(segs('k g x q h kʰ'), [seg('w')])),
    instances: (_, p) => {
      const list = pairs('k kʷ g gʷ x xʷ q qʷ kʰ kʷʰ kʼ kʷʼ h ʍ').filter(([a]) => p.followed([a], [seg('w')]) > 0);
      if (list.length === 0) return [];
      return [{ rules: [`${list.map(([a]) => ipaOf(a) + 'w').join(' ')} > ${written(list.map((x) => x[1]))}`], gloss: `${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'melts' : 'melt'} with a following w into ${listSounds(list.map((x) => x[1]))}.` }];
    },
  }),
  row({
    id: 'kp-simplification', name: 'Double stops become single', family: 'velars', share: 1,
    seen: 'Igbo dialects',
    maps: [['k͡p p ɡ͡b b', 2], ['k͡p kʷ ɡ͡b gʷ', 1], ['k͡p b ɡ͡b b', 0.5]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'kw-to-kp', name: 'Rounded velars become double stops', family: 'velars', share: 0.3,
    seen: 'Sawabantu',
    maps: [['kʷ k͡p gʷ ɡ͡b', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'uvular-fronting', name: 'Uvulars become velar', family: 'velars', share: 1.5,
    seen: 'Mayan, Turkish, Ecuadorian Quechua, Bedouin Arabic',
    drift: { throat: -1 },
    maps: [['q k ɢ g qʼ kʼ χ x ʁ ɣ qʷ kʷ', 3], ['q k qʼ kʼ ɢ g', 1], ['q g', 0.4]],
    where: [[EVERYWHERE, 3], [BEFORE_FRONT, 1], [BEFORE_CONSONANT, 0.6]],
  }),
  row({
    id: 'velar-backing', name: 'Velars move back before back vowels', family: 'velars', share: 0.5,
    seen: 'Turkic, Mongolic',
    drift: { throat: 1 },
    maps: [['k q g ɢ x χ kʼ qʼ', 1], ['k q', 1], ['k q g ʁ', 1]],
    where: [[BEFORE_BACK, 2], [beside('_{a aː o oː u uː ɑ ɑː}', 'before a, o and u', [], segs('a aː o oː u uː ɑ ɑː')), 1.4]],
    when: (p) => (has1(p, 'q') ? 0.4 : room(p)),
  }),
  row({
    id: 'q-spirant', name: 'q becomes a fricative', family: 'velars', share: 1.1,
    seen: 'Cuzco Quechua, Kazakh',
    drift: { strength: -1 },
    maps: [['q χ', 3], ['q χ ɢ ʁ', 2], ['q x', 1]],
    where: [[CODA, 2], [AFTER_VOWEL, 1.4], [EVERYWHERE, 1]],
  }),
  row({
    id: 'q-debuccalised', name: 'q becomes a glottal stop', family: 'velars', share: 0.9,
    seen: 'Cairene Arabic, Tagalog, Tongan',
    drift: { strength: -1, throat: 1 },
    maps: [['q ʔ qʼ ʔ', 2], ['qʼ ʔ', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'back-spirant-merger', name: 'Back fricatives move into the throat', family: 'velars', share: 0.6,
    seen: 'Hebrew, Aramaic',
    drift: { throat: 1 },
    maps: [['χ ħ ʁ ʕ', 2], ['x ħ ɣ ʕ', 1]],
    where: [[EVERYWHERE, 1]],
    when: (p) => (p.hasAny(segs('ħ ʕ')) ? 1 : 0.2),
  }),
  row({
    id: 'k-to-p', name: 'Velars become labial before dentals', family: 'velars', share: 0.5,
    seen: 'Romanian, Dalmatian',
    maps: [['k p g b', 1]],
    where: [[beside('_{t d ts s n}', 'before dental consonants', [], T_AND_S), 1]],
  }),
  row({
    id: 'x-to-f', name: 'x becomes f after rounded vowels', family: 'velars', share: 0.4,
    seen: 'English (laugh, rough)',
    maps: [['x f ɣ v', 2], ['x f', 1]],
    where: [[beside('[+round]_{C #}', 'after rounded vowels at the end of a syllable', ROUND, []), 1]],
  }),
  row({
    id: 'yod-from-velar', name: 'Velars become j before consonants', family: 'velars', share: 1.2,
    seen: 'French, Spanish, Welsh, Middle English',
    drift: { strength: -1 },
    maps: [['k j g j x j ɣ j c j', 3], ['x j ɣ j', 1]],
    where: [[beside('V_{t d s n l}', 'before dental consonants', [], segs('t d s n l')), 3], [beside('[+front]_C', 'after front vowels and before a consonant', FRONT, []), 1]],
  }),
  row({
    id: 'waw-from-stop', name: 'Stops become w before consonants', family: 'velars', share: 0.9,
    seen: 'Occitan, Danish, Hausa',
    drift: { strength: -1 },
    maps: [['p w b w β w v w f w', 2], ['b w β w v w', 2], ['p w b w k w g w', 0.6]],
    where: [[beside('V_C', 'after a vowel and before a consonant', [], CONSONANTS), 2], [CODA, 1.4]],
  }),
  row({
    id: 'ng-hardening', name: 'ŋ changes place', family: 'velars', share: 0.6,
    seen: 'Hawaiian, Maori of the South Island',
    maps: [['ŋ n', 4], ['ŋ k', 0.6], ['ŋ g', 0.8], ['ŋ m', 0.2]],
    where: [[INITIAL, 2], [EVERYWHERE, 1.4], [BEFORE_VOWEL, 1]],
  }),
  row({
    id: 'g-to-ng', name: 'g becomes ŋ between vowels', family: 'velars', share: 0.6,
    seen: 'Japanese',
    drift: { nose: 1 },
    maps: [['g ŋ', 3], ['g ŋ ɢ ŋ', 0.5]],
    where: [[BETWEEN, 1]],
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Shifts of whole rows
// ---------------------------------------------------------------------------------------------------------------

const enough = (p: Profile, ids: readonly number[]): boolean => atLeast(p, ids, 2);
const some = (p: Profile, map: string): Pair[] => pairs(map).filter(([a]) => p.has(a));

/** Consonants met in fewer than one word of thirty, the rarest first. */
function rareConsonants(p: Profile): number[] {
  return p.consonants.filter((c) => p.count[c]! < p.words / 30).sort((a, b) => p.count[a]! - p.count[b]! || a - b);
}

const SHIFTS: Schema[] = [
  custom({
    id: 'grimm', most: 0.95, rest: 3000, name: 'Shift of all stops', family: 'consonant shift', drift: { strength: -1 },
    seen: 'Germanic',
    weight: (p) => (enough(p, segs('p t k')) && enough(p, segs('b d g')) ? 1.8 : 0),
    instances: (rng, p) => {
      const after = rng.chance(0.7) ? 'O_' : 's_';
      const spirants = some(p, rng.chance(0.6) ? 'p f t θ k x kʷ xʷ q χ c ç' : 'p ɸ t θ k x kʷ xʷ q χ c ç');
      const plain = some(p, 'b p d t g k gʷ kʷ ɢ q ɟ c');
      const breath = some(p, 'bʱ b dʱ d gʱ g gʷʱ gʷ pʰ p tʰ t kʰ k');
      return [
        {
          rules: [rule(spirants, EVERYWHERE, after), rule(plain), ...(breath.length > 0 ? [rule(breath)] : [])],
          gloss: `The rows of stops move round: ${listSounds(spirants.map((x) => x[0]))} become fricatives, ${listSounds(plain.map((x) => x[0]))} become voiceless${breath.length > 0 ? `, ${listSounds(breath.map((x) => x[0]))} lose their breath` : ''}.`,
        },
      ];
    },
  }),
  custom({
    id: 'high-german', most: 0.9, rest: 3000, name: 'Voiceless stops become affricates and fricatives', family: 'consonant shift', drift: { strength: -1 },
    seen: 'High German, Liverpool English',
    weight: (p) => (enough(p, segs('p t k')) ? 1.8 : 0),
    instances: (rng, p) => {
      const depth = rng.weighted([2, 2, 1]);
      const inner = some(p, ['t s', 'p f t s', 'p f t s k x'][depth]!);
      const outer = some(p, ['t ts', 'p pf t ts', 'p pf t ts k kx'][rng.chance(0.6) ? Math.min(depth, 1) : 0]!);
      if (inner.length === 0) return [];
      return [
        {
          rules: [rule(inner, AFTER_VOWEL), rule(outer, { ...INITIAL, at: '#_V, R_V' })],
          gloss: `After vowels ${listSounds(inner.map((x) => x[0]))} ${inner.length === 1 ? 'becomes' : 'become'} ${listSounds(inner.map((x) => x[1]))}; at the beginning of a word and after sonorants ${listSounds(outer.map((x) => x[0]))} ${outer.length === 1 ? 'becomes' : 'become'} ${listSounds(outer.map((x) => x[1]))}.`,
        },
      ];
    },
  }),
  custom({
    id: 'row-turn', most: 0.95, rest: 3000, name: 'Voiced stops become voiceless, voiceless ones aspirated', family: 'consonant shift', drift: { strength: 1, voice: -1 },
    seen: 'Armenian, Danish, Icelandic',
    weight: (p) => (enough(p, segs('p t k')) && enough(p, segs('b d g')) && !p.hasAny(ASPIRATES) ? 2.6 : 0),
    instances: (_, p) => {
      const up = some(p, 'p pʰ t tʰ k kʰ kʷ kʷʰ ts tsʰ tʃ tʃʰ');
      const down = some(p, 'b p d t g k gʷ kʷ dz ts dʒ tʃ');
      const breath = some(p, 'bʱ b dʱ d gʱ g gʷʱ gʷ');
      return [
        {
          rules: [rule(up, EVERYWHERE, 'O_'), rule(down), ...(breath.length > 0 ? [rule(breath)] : [])],
          gloss: `${listSounds(up.map((x) => x[0]))} become aspirated, and ${listSounds(down.map((x) => x[0]))} take their place.`,
        },
      ];
    },
  }),
  row({
    id: 'devoicing', name: 'Loss of voicing', family: 'consonant shift', share: 0.9,
    seen: 'Tocharian, Mandarin, Estonian',
    drift: { voice: -1 },
    maps: [['b p d t ɖ ʈ ɟ c g k ɢ q gʷ kʷ dz ts dʒ tʃ', 1]],
    where: [[EVERYWHERE, 1.4], [INITIAL, 1.4]],
  }),
  row({
    id: 'aspirates-to-spirants', name: 'Aspirates become fricatives', family: 'consonant shift', share: 0.9,
    seen: 'Greek, Venda, Latin',
    drift: { strength: -1 },
    maps: [['pʰ f tʰ θ ʈʰ ʂ kʰ x kʷʰ xʷ tsʰ s tʃʰ ʃ', 3], ['pʰ ɸ tʰ θ kʰ x kʷʰ xʷ', 1], ['pʰ f kʰ x', 1], ['pʰ f', 1]],
    where: [[EVERYWHERE, 4], [AFTER_VOWEL, 1]],
  }),
  row({
    id: 'aspiration-loss', name: 'Aspirates lose their breath', family: 'consonant shift', share: 0.8,
    seen: 'Sinhalese',
    drift: { strength: -1 },
    maps: [['pʰ p tʰ t ʈʰ ʈ kʰ k kʷʰ kʷ tsʰ ts tʃʰ tʃ', 1]],
    where: [[EVERYWHERE, 1.5], [BEFORE_CONSONANT, 1], [CODA, 1], [NOT_INITIAL, 1]],
  }),
  row({
    id: 'voiced-aspirates', name: 'Voiced aspirates dissolve', family: 'consonant shift', share: 2.4,
    seen: 'Slavic, Celtic, Greek, Latin, Iranian',
    maps: [['bʱ b dʱ d gʱ g gʷʱ gʷ', 3], ['bʱ pʰ dʱ tʰ gʱ kʰ gʷʱ kʷʰ', 1.4], ['bʱ f dʱ θ gʱ x gʷʱ xʷ', 1], ['bʱ β dʱ ð gʱ ɣ gʷʱ ɣʷ', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'ejectives-plain', name: 'Ejectives become plain', family: 'consonant shift', share: 1,
    seen: 'Cushitic',
    drift: { throat: -1 },
    maps: [['pʼ p tʼ t kʼ k qʼ q kʷʼ kʷ tsʼ ts tʃʼ tʃ tɬʼ tɬ', 1]],
    where: [[EVERYWHERE, 1.4], [CODA, 2], [BEFORE_CONSONANT, 1]],
    parts: [['', 3], ['pʼ', 1]],
  }),
  row({
    id: 'ejectives-voiced', name: 'Ejectives become voiced', family: 'consonant shift', share: 0.8,
    seen: 'Chechen, Ingush',
    drift: { throat: -1, voice: 1 },
    maps: [['pʼ b tʼ d kʼ g qʼ ɢ kʷʼ gʷ tsʼ dz tʃʼ dʒ', 1]],
    where: [[BETWEEN, 1.4], [EVERYWHERE, 1], [NOT_INITIAL, 0.8]],
  }),
  row({
    id: 'emphatics', name: 'Ejectives become emphatic', family: 'consonant shift', share: 0.4,
    seen: 'Arabic, Aramaic',
    maps: [['tʼ tˤ tsʼ sˤ kʼ q', 1]],
    where: [[EVERYWHERE, 1]],
    when: (p) => (has1(p, 'tʼ') && has1(p, 'kʼ') ? 1 : 0),
  }),
  row({
    id: 'emphasis-loss', name: 'Emphatics become plain', family: 'consonant shift', share: 1,
    seen: 'Maltese, Modern Hebrew',
    drift: { throat: -1 },
    maps: [['tˤ t dˤ d sˤ s ɫ l', 2], ['tˤ t dˤ d sˤ ts', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'implosives', name: 'Implosives dissolve', family: 'consonant shift', share: 1,
    seen: 'Vietnamese, Bantu, Thai',
    maps: [['ɓ b ɗ d ɠ g', 2], ['ɓ m ɗ n', 0.8], ['ɗ l', 0.6], ['ɓ w ɗ l', 0.4]],
    where: [[EVERYWHERE, 2], [BETWEEN, 0.8]],
  }),
  row({
    id: 'retroflex-loss', name: 'Retroflexes fall in with dentals', family: 'consonant shift', share: 1.1,
    seen: 'Assamese',
    maps: [['ʈ t ɖ d ʈʰ tʰ ɳ n ɭ l ɽ ɾ', 2], ['ɳ n ɭ l', 2], ['ɭ l ɽ l', 1]],
    where: [[EVERYWHERE, 3], [INITIAL, 0.6], [CODA, 1]],
  }),
  custom({
    id: 'polynesian-chain', name: 't moves into the place of k', family: 'consonant shift', drift: { strength: -1 },
    seen: 'Hawaiian, Samoan, Luangiua',
    weight: (p) => (has1(p, 't') && has1(p, 'k') ? 0.5 * (p.consonants.length < 16 ? 1.4 : 0.15) * reach(p, p.count[seg('k')]!) : 0),
    instances: (rng, p) =>
      rng.chance(0.65)
        ? [{ rules: ['k > ʔ', 't > k'], gloss: 'k becomes a glottal stop, and t takes its place.' }, { rules: ['k > ʔ'], gloss: 'k becomes a glottal stop.', name: 'k becomes a glottal stop' }]
        : [{ rules: ['k > ʔ'], gloss: 'k becomes a glottal stop.', name: 'k becomes a glottal stop' }].filter(() => p.has(seg('k'))),
  }),
  row({
    id: 'laterals', name: 'Rare laterals dissolve', family: 'consonant shift', share: 1.8,
    seen: 'Arabic, Hebrew, Nahuatl dialects',
    maps: [['tɬ t tɬʼ tʼ', 1.4], ['tɬ l tɬʼ l', 0.8], ['tɬ k tɬʼ kʼ', 0.5], ['ɬ ʃ', 0.8], ['ɬ s', 1], ['ɬ l ɮ l', 1.4], ['ɬ x', 0.5], ['tɬ ɬ tɬʼ tɬ', 0.7]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'labial-spirants', name: 'Lip fricatives move to the teeth', family: 'consonant shift', share: 2.4,
    seen: 'Latin to Romance, Proto-Germanic to English',
    maps: [['ɸ f β v', 3], ['β v', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'v-weakening', name: 'v becomes w', family: 'consonant shift', share: 0.8,
    seen: 'Ukrainian, Hawaiian, Hindi',
    drift: { strength: -1 },
    maps: [['v w ʋ w', 3], ['v ʋ', 0.6]],
    where: [[EVERYWHERE, 2], [CODA, 2], [BETWEEN, 1]],
  }),
  row({
    id: 'v-hardening', name: 'ʋ becomes v', family: 'consonant shift', share: 1.2,
    seen: 'Czech, Bengali',
    drift: { strength: 1 },
    maps: [['ʋ v', 3], ['ʋ b', 1]],
    where: [[EVERYWHERE, 2], [INITIAL, 1.4]],
  }),
  row({
    id: 'zh-weakening', name: 'ʒ dissolves', family: 'consonant shift', share: 0.7,
    seen: 'Slovene',
    maps: [['ʒ z', 2], ['ʒ j', 1.4], ['ʒ r', 0.4]],
    where: [[EVERYWHERE, 2], [BETWEEN, 1]],
  }),
  row({
    id: 'whispered-sonorants', name: 'Voiceless sonorants become voiced', family: 'consonant shift', share: 2.4,
    seen: 'English, Thai, Greek',
    drift: { voice: 1 },
    maps: [['m̥ m n̥ n l̥ l r̥ r ʍ w', 3], ['l̥ ɬ r̥ ʂ', 0.7], ['m̥ m n̥ n l̥ ɬ r̥ r', 0.8]],
    where: [[EVERYWHERE, 1]],
  }),
  custom({
    id: 's-sonorant', name: 's melts into a following sonorant', family: 'consonant shift', drift: { strength: -1 },
    seen: 'Greek, Burmese',
    weight: (p) => 0.5 * room(p) * reach(p, p.followed([seg('s')], segs('m n l r w'))),
    instances: (_, p) => {
      const list = pairs('m m̥ n n̥ l l̥ r r̥ w ʍ').filter(([a]) => p.followed([seg('s')], [a]) > 0);
      if (list.length === 0) return [];
      return [{ rules: [`${list.map(([a]) => 's' + ipaOf(a)).join(' ')} > ${written(list.map((x) => x[1]))}`], gloss: `s before ${listSounds(list.map((x) => x[0]))} is lost and leaves the sound after it voiceless.` }];
    },
  }),
  row({
    id: 'denasalisation', name: 'Nasals become voiced stops', family: 'consonant shift', share: 0.3,
    seen: 'Korean, Lushootseed, Southern Min',
    drift: { nose: -1 },
    maps: [['m b n d ŋ g', 1]],
    where: [[INITIAL, 2], [{ ...BEFORE_VOWEL, at: '_[+syllabic -nasal]' }, 0.6]],
    when: (p) => (enough(p, segs('b d g')) ? 0.6 : 1),
  }),
  custom({
    id: 'prenasalisation', name: 'Voiced stops become nasal and stop', family: 'consonant shift', drift: { nose: 1 },
    seen: 'Fijian, Japanese of the north',
    weight: (p) => (enough(p, segs('b d g')) ? 0.3 * reach(p, sum(p.between, segs('b d g'))) : 0),
    instances: (_, p) => {
      const list = pairs('b m d n g ŋ').filter(([a]) => p.between[a]! > 0);
      if (list.length === 0) return [];
      return [{ rules: [`${written(list.map((x) => x[0]))} > ${list.map(([a, n]) => ipaOf(n) + ipaOf(a)).join(' ')} / V_V`], gloss: `Between vowels ${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'gets a nasal' : 'get a nasal'} in front.` }];
    },
  }),
  custom({
    id: 'rare-consonant', name: 'Rare consonants fall in with common ones', family: 'consonant shift',
    seen: 'English (wh), French (gn), Hebrew',
    weight: (p) => 0.3 * Math.min(6, rareConsonants(p).length),
    instances: (_, p) => {
      const list: Pair[] = [];
      for (const c of rareConsonants(p).slice(0, 5)) {
        const to = nearest(c, p.consonants.filter((x) => p.count[x]! > 3 * p.count[c]!));
        if (to > 0 && distance(c, to) < 0.24) list.push([c, to]);
      }
      return [shift(list), shift(list.slice(0, 2))];
    },
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Liquids
// ---------------------------------------------------------------------------------------------------------------

const LIQUID_LAWS: Schema[] = [
  row({
    id: 'rhotacism', name: 'Rhotacism', family: 'liquids', share: 1.3,
    seen: 'Latin, North and West Germanic, Umbrian',
    drift: { strength: -1 },
    maps: [['z r', (p) => (has1(p, 'z') && has1(p, 'r') ? 4 : 0)], ['z ɾ', (p) => (has1(p, 'z') && has1(p, 'ɾ') ? 3 : 0)], ['s r', (p) => (has1(p, 'z') || !has1(p, 'r') ? 0 : 1)], ['s ɾ', (p) => (has1(p, 'z') || !has1(p, 'ɾ') ? 0 : 1)]],
    where: [[BETWEEN, 3], [NOT_INITIAL, 0.6], [AFTER_WEAK, 1], [FINAL, 0.4]],
  }),
  row({
    id: 'l-r-merger', name: 'l and r fall together', family: 'liquids', share: 0.9,
    seen: 'Polynesian, Old Iranian, Japanese',
    maps: [['l r', (p) => (has1(p, 'r') ? 1 : 0)], ['r l', (p) => (has1(p, 'l') ? 1.4 : 0.3)], ['ɾ l', (p) => (has1(p, 'l') ? 1.4 : 0.5)], ['l ɾ', (p) => (has1(p, 'ɾ') ? 1.4 : 0.5)]],
    where: [[EVERYWHERE, 1.2], [BETWEEN, 1], [INITIAL, 0.8], [CODA, 0.7], [AFTER_CONSONANT, 0.7]],
  }),
  row({
    id: 'lambdacism', name: 'Dentals become l', family: 'liquids', share: 0.5,
    seen: 'Latin, Pashto',
    drift: { strength: -1 },
    maps: [['d l', 2], ['ð l', 2], ['d l ð l', 1]],
    where: [[BETWEEN, 2], [INITIAL, 1], [EVERYWHERE, 0.8]],
  }),
  row({
    id: 'l-vocalisation', name: 'l becomes a glide', family: 'liquids', share: 1.8,
    seen: 'French, Polish, Brazilian Portuguese, Dutch',
    drift: { strength: -1, glide: 1 },
    maps: [['l w ɫ w ɭ w', 4], ['ɫ w', 3], ['l j', 0.6]],
    where: [[CODA, 5], [beside('V_C', 'after a vowel and before a consonant', [], CONSONANTS), 2]],
  }),
  row({
    id: 'l-to-j', name: 'l becomes j after stops', family: 'liquids', share: 0.8,
    seen: 'Italian',
    drift: { palate: 1 },
    maps: [['l j', 3], ['l ʎ', 1]],
    where: [[beside('P_V', 'after stops', STOPS, []), 2], [beside('{k g q x}_V', 'after velars', segs('k g q x'), []), 1.4]],
  }),
  row({
    id: 'uvular-r', name: 'r moves to the back of the mouth', family: 'liquids', share: 0.55,
    seen: 'French, German, Danish, Hebrew',
    maps: [['r ʁ ɾ ʁ', 2], ['r ʀ', 1.4]],
    where: [[EVERYWHERE, 3], [INITIAL, 0.6]],
    when: (p) => (p.hasAny(segs('ʁ ʀ')) ? 0 : 1),
  }),
  row({
    id: 'uvular-r-weakening', name: 'The trill at the back becomes a fricative', family: 'liquids', share: 1.6,
    seen: 'French, German',
    drift: { strength: -1 },
    maps: [['ʀ ʁ', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'r-weakening', name: 'r loses its trill', family: 'liquids', share: 0.8,
    seen: 'English, Swedish, Spanish between vowels',
    drift: { strength: -1 },
    maps: [['r ɹ', 1.2], ['r ɾ', 2]],
    where: [[EVERYWHERE, 1.4], [BETWEEN, 1.2]],
    when: (p) => (p.hasAny(segs('ɾ ɹ')) ? 0.4 : 1),
  }),
  row({
    id: 'r-assibilation', name: 'r becomes a hissing sound', family: 'liquids', share: 0.4,
    seen: 'Czech, Polish, Andean Spanish',
    drift: { palate: 1 },
    maps: [['r ʐ ɾ ʐ', 1.4], ['r ʒ rʲ ʒ', 1.4], ['rʲ ʒ', 3]],
    where: [[BEFORE_I, 3], [INITIAL, 0.6]],
  }),
  row({
    id: 'r-from-n', name: 'n becomes r between vowels', family: 'liquids', share: 0.4,
    seen: 'Tosk Albanian, Romanian dialects',
    drift: { strength: -1 },
    maps: [['n r', (p) => (has1(p, 'r') ? 1 : 0)], ['n ɾ', (p) => (has1(p, 'r') ? 0 : 1)]],
    where: [[BETWEEN, 1]],
  }),
  row({
    id: 'l-to-r', name: 'l becomes r', family: 'liquids', share: 0.7,
    seen: 'Romanian, Ligurian',
    drift: { strength: -1 },
    maps: [['l r', (p) => (has1(p, 'r') ? 1 : 0)], ['l ɾ', (p) => (has1(p, 'r') ? 0 : 1)]],
    where: [[BETWEEN, 2], [BEFORE_CONSONANT, 1.4]],
  }),
  row({
    id: 'n-l', name: 'n and l fall together', family: 'liquids', share: 0.5,
    seen: 'Cantonese, Algonquian',
    maps: [['n l', 1.4], ['l n', 1]],
    where: [[INITIAL, 2], [EVERYWHERE, 0.4]],
    when: (p) => (has1(p, 'n') && has1(p, 'l') ? 1 : 0),
  }),
  row({
    id: 'dark-l', name: 'l darkens', family: 'liquids', share: 0.3,
    seen: 'Latin, Russian, Portuguese',
    maps: [['l ɫ', 1]],
    where: [[CODA, 3], [BEFORE_BACK, 1]],
    when: (p) => room(p) * without(p, 'ɫ'),
  }),
  row({
    id: 'r-glide', name: 'ɹ dissolves', family: 'liquids', share: 1,
    seen: 'English of London',
    drift: { strength: -1 },
    maps: [['ɹ w', 1], ['ɹ j', 0.7], ['ɹ r', 1.4], ['ɹ l', 0.6]],
    where: [[EVERYWHERE, 2], [BEFORE_VOWEL, 1]],
  }),
  row({
    id: 'retroflex-after-r', name: 'Dentals curl back after r', family: 'liquids', share: 0.7,
    seen: 'Swedish, Norwegian, Sanskrit',
    maps: [['t ʈ d ɖ n ɳ l ɭ s ʂ', 1]],
    where: [[beside('{r ɾ ɹ}_', 'after r', segs('r ɾ ɹ'), []), 1]],
    when: (p) => (p.hasAny(segs('ʈ ɖ ɳ ʂ')) ? 1.4 : room(p)),
    then: () => ['r ɾ ɹ > 0 / _[+retroflex]'],
  }),
  custom({
    id: 'tr-to-ch', name: 'Stop and r become one sound', family: 'liquids', drift: { palate: 1 },
    seen: 'Vietnamese, Tibetan, Chilean Spanish',
    weight: (p) => 0.7 * reach(p, p.followed(segs('t d'), segs('r ɾ ɹ'))),
    instances: (rng, p) => {
      const r = p.own(segs('r ɾ ɹ'))[0];
      if (r === undefined) return [];
      const curled = p.hasAny(segs('ʈ ɖ ʂ')) || rng.chance(0.4);
      const list = pairs(curled ? 't ʈʂ d ɖʐ' : 't tʃ d dʒ').filter(([a]) => p.followed([a], [r]) > 0);
      if (list.length === 0) return [];
      return [{ rules: [`${list.map(([a]) => ipaOf(a) + ipaOf(r)).join(' ')} > ${written(list.map((x) => x[1]))}`], gloss: `${list.map(([a]) => ipaOf(a) + ipaOf(r)).join(' and ')} ${list.length === 1 ? 'becomes' : 'become'} ${listSounds(list.map((x) => x[1]))}.` }];
    },
  }),
  row({
    id: 'r-merger', name: 'The two r sounds fall together', family: 'liquids', share: 1.8,
    seen: 'Judaeo-Spanish, Basque dialects, Portuguese creoles',
    maps: [['ɾ r', 2], ['r ɾ', 1]],
    where: [[EVERYWHERE, 2], [INITIAL, 0.6], [CODA, 0.6]],
    when: (p) => (has1(p, 'r') && has1(p, 'ɾ') ? 1 : 0),
  }),
  row({
    id: 'flap-merger', name: 'The curled flap becomes r', family: 'liquids', share: 1.4,
    seen: 'Eastern Bengali',
    maps: [['ɽ r', (p) => (has1(p, 'r') ? 2 : 0)], ['ɽ ɾ', (p) => (has1(p, 'r') ? 0.4 : 2)], ['ɽ l', 0.7]],
    where: [[EVERYWHERE, 1]],
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Throat sounds
// ---------------------------------------------------------------------------------------------------------------

const THROAT: Schema[] = [
  row({
    id: 'h-loss', name: 'Loss of h', family: 'throat', share: 2.6,
    seen: 'Latin to Romance, Greek, Serbian, London English',
    drift: { throat: -1, strength: -1 },
    maps: [['h 0 ɦ 0', 1]],
    where: [[EVERYWHERE, 2.4], [BETWEEN, 2], [INITIAL, 1.4], [CODA, 1.4], [AFTER_CONSONANT, 2]],
  }),
  row({
    id: 'glottal-stop-loss', name: 'Loss of the glottal stop', family: 'throat', share: 1.7,
    seen: 'Arabic as spoken, Samoan, Maltese',
    drift: { throat: -1 },
    maps: [['ʔ 0', 1]],
    where: [[EVERYWHERE, 1.6], [BETWEEN, 1], [CODA, 1.6], [beside('_C, C_', 'beside a consonant', CONSONANTS, CONSONANTS), 1.4], [INITIAL, 1.4]],
  }),
  row({
    id: 'pharyngeal-loss', name: 'Pharyngeals weaken', family: 'throat', share: 1.4,
    seen: 'Akkadian, Maltese, Amharic, Hebrew',
    drift: { throat: -1 },
    maps: [['ħ h ʕ ʔ', 3], ['ʕ ʔ', 1.4], ['ħ x ʕ ʔ', 0.8], ['ʕ 0', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'k-to-glottal', name: 'Final stops become glottal', family: 'throat', share: 1.4,
    seen: 'Malay, Burmese, English of London, Southern Min',
    drift: { throat: 1, strength: -1 },
    maps: [['p ʔ t ʔ k ʔ q ʔ', 1], ['k ʔ q ʔ', 2], ['t ʔ', 1]],
    where: [[FINAL, 3], [CODA, 2]],
  }),
  custom({
    id: 'glottal-fusion', name: 'Stop and glottal stop become an ejective', family: 'throat', drift: { throat: 1 },
    seen: 'Yapese',
    weight: (p) => 0.8 * reach(p, p.followed(segs('p t k q ts tʃ'), [seg('ʔ')]) + p.followed([seg('ʔ')], segs('p t k q ts tʃ'))),
    instances: (_, p) => {
      const list = pairs('p pʼ t tʼ k kʼ q qʼ ts tsʼ tʃ tʃʼ').filter(([a]) => p.followed([a], [seg('ʔ')]) + p.followed([seg('ʔ')], [a]) > 0);
      if (list.length === 0) return [];
      const to = written(list.map((x) => x[1]));
      return [{ rules: [`${list.map(([a]) => ipaOf(a) + 'ʔ').join(' ')} > ${to}`, `${list.map(([a]) => 'ʔ' + ipaOf(a)).join(' ')} > ${to}`], gloss: `${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'melts' : 'melt'} with a glottal stop beside them into ${listSounds(list.map((x) => x[1]))}.` }];
    },
  }),
  custom({
    id: 'breath-fusion', name: 'Stop and h become an aspirate', family: 'throat', drift: { throat: -1 },
    seen: 'Indo-Aryan, Greek at word joins',
    weight: (p) => 1.2 * reach(p, p.followed(segs('p t k ts tʃ b d g'), [seg('h')])),
    instances: (_, p) => {
      const list = pairs('p pʰ t tʰ k kʰ ts tsʰ tʃ tʃʰ b bʱ d dʱ g gʱ').filter(([a]) => p.followed([a], [seg('h')]) > 0);
      if (list.length === 0) return [];
      return [{ rules: [`${list.map(([a]) => ipaOf(a) + 'h').join(' ')} > ${written(list.map((x) => x[1]))}`], gloss: `${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'melts' : 'melt'} with a following h into ${listSounds(list.map((x) => x[1]))}.` }];
    },
  }),
  custom({
    id: 's-stop-aspirates', name: 's before a stop turns into breath', family: 'throat', drift: { strength: -1 },
    seen: 'Prakrit, Andalusian Spanish, Tsakonian',
    weight: (p) => 0.6 * room(p) * reach(p, p.followed([seg('s')], segs('p t k'))),
    instances: (rng, p) => {
      const list = pairs('p pʰ t tʰ k kʰ').filter(([a]) => p.followed([seg('s')], [a]) > 0);
      if (list.length === 0) return [];
      const from = list.map(([a]) => 's' + ipaOf(a)).join(' ');
      const inner = rng.chance(0.5) ? [`${from} > ${list.map(([a, b]) => ipaOf(a) + ipaOf(b)).join(' ')} / V_`] : [];
      return [{ rules: [...inner, `${from} > ${written(list.map((x) => x[1]))}`], gloss: `s before ${listSounds(list.map((x) => x[0]))} is lost and leaves the stop aspirated.` }];
    },
  }),
];

/** The consonant part of the catalogue. */
export const CONSONANT_LAWS: readonly Schema[] = [...LENITION, ...FORTITION, ...PALATALISATION, ...VELARS, ...SHIFTS, ...LIQUID_LAWS, ...THROAT];
