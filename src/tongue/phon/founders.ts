/**
 * Sound systems for the languages at the beginning of history.
 *
 * A sound system is not a random bag of sounds. Sounds come in rows and series (if b then d, if kʼ then tʼ), series imply
 * each other (voiced stops imply voiceless ones), big inventories go with some kinds of syllables and small ones with
 * others. Rather than drawing segments one by one and testing universals afterwards, each founder starts from one of
 * twenty broad kinds of system that occur on Earth, takes its own choice of the optional parts, its own frequencies and
 * its own gaps. Two founders of the same kind are about as alike as Italian and Swahili.
 */
import { dexp, type Rng } from '../../kernel/index.ts';
import type { Form, StressRule } from '../types.ts';
import { has, seg, segs } from './features.ts';
import type { Phonotactics, Weighted } from './phonotactics.ts';
import { LONG_BIT, NASAL_BIT, SEGMENTS } from './segments.ts';
import { onsetPair } from './syllable.ts';

export interface Phonology extends Phonotactics {
  /** The kind of system it was modelled on; a label for tools, not shown to players. */
  flavour: string;
  harmony: 'none' | 'front' | 'height';
}

/** Always there; or with a chance; or exactly one of several. */
type Part = string | [chance: number, sounds: string] | { one: string[] };

/** Kinds of consonant clusters: T stop, F fricative, R liquid, N nasal, G glide, s the sibilants, O any obstruent. */
type Cluster = 'TR' | 'FR' | 'sT' | 'sN' | 'sR' | 'TN' | 'OG' | 'NG' | 'RG' | 'TF' | 'TT' | 'sTR' | 'NT' | 'RT' | 'RN' | 'RF' | 'Ts';

interface Flavour {
  id: string;
  share: number;
  consonants: Part[];
  vowels: Part[];
  /** Chance that vowel length matters, and that nasal vowels do. */
  long?: number;
  nasal?: number;
  /** Consonants that never begin a word. */
  notFirst?: string;
  /** Consonants that may end a word, '*' for all, '' for none; and how often words do end in one. */
  finals: string;
  closedEnd: number;
  /** Consonants that may close an inner syllable, and how often inner syllables are closed. */
  codas: string;
  closed: number;
  /** Clusters at the beginning and at the end of words, with chances. */
  begin?: [Cluster, number][];
  end?: [Cluster, number][];
  /** Chance that the language has long consonants. */
  twins?: number;
  /** How often words begin with a vowel, and how often two vowels meet. */
  bare: number;
  hiatus?: number;
  lengths: number[];
  stress: [StressRule, number][];
  /** Chance of tone, and the tones. */
  tone?: number;
  tones?: string[];
  harmony?: [Phonology['harmony'], number];
}

const FREE: StressRule = { t: 'free', fallback: 'penult' };
const WEIGHT: StressRule = { t: 'weight', fallback: 'penult' };
const WEIGHT3: StressRule = { t: 'weight', fallback: 'antepenult' };
const at = (t: StressRule['t']): StressRule => ({ t });
const FIVE = 'a e i o u';

const FLAVOURS: Flavour[] = [
  {
    // Polynesia: very few consonants, open syllables, vowels touching.
    id: 'atoll', share: 1,
    consonants: ['p t k m n', [0.75, 'ŋ'], [0.65, 'ʔ'], [0.7, 'h'], [0.5, 's'], { one: ['f', 'v', 'f v', 'w', 'ɸ w'] }, { one: ['l', 'ɾ', 'l', 'l ɾ'] }],
    vowels: [FIVE], long: 0.75,
    finals: '', closedEnd: 0, codas: '', closed: 0, bare: 0.2, hiatus: 0.16,
    lengths: [2, 50, 38, 10], stress: [[at('penult'), 3], [WEIGHT, 3]],
  },
  {
    // West and Central Africa: two rows of stops, seven vowels, tone, prenasal clusters.
    id: 'savanna', share: 1.2,
    consonants: ['p b t d k ɡ m n ɲ s l w j', [0.7, 'ŋ'], [0.6, 'f'], [0.3, 'v z'], [0.45, 'tʃ dʒ'], [0.45, 'k͡p ɡ͡b'], [0.35, 'ɓ ɗ'], [0.45, 'h'], [0.5, 'r']],
    vowels: [{ one: ['i e ɛ a ɔ o u', 'i e ɛ a ɔ o u', FIVE] }], long: 0.35, nasal: 0.25,
    finals: '', closedEnd: 0, codas: 'NT', closed: 0.2, begin: [['OG', 0.3], ['NT', 0.3]], bare: 0.12, hiatus: 0.05,
    lengths: [8, 56, 30, 6], stress: [[at('none'), 3], [at('penult'), 2]], tone: 0.85, tones: ['H L', 'H L', 'H M L', 'H L F'], harmony: ['height', 0.45],
  },
  {
    // The steppe: front and back vowels that do not mix, no clusters in front, many closed syllables.
    id: 'steppe', share: 1.1,
    consonants: ['b t d k ɡ s m n l r j', [0.7, 'p'], [0.45, 'q'], [0.7, 'tʃ'], [0.4, 'dʒ'], [0.4, 'z'], [0.7, 'ʃ'], { one: ['x', 'h', 'χ', ''] }, [0.8, 'ŋ'], [0.3, 'w']],
    vowels: ['a o u e i', { one: ['y ø ɯ', 'y ø', 'y ø ɯ'] }], long: 0.3,
    notFirst: 'ŋ r', finals: 'p t k q s ʃ z m n ŋ l r j', closedEnd: 0.6, codas: 'p t k q s ʃ m n ŋ l r j', closed: 0.42, bare: 0.16,
    lengths: [18, 56, 23, 3], stress: [[at('final'), 3], [at('initial'), 2]], harmony: ['front', 0.9],
  },
  {
    // The northern forest: long and short vowels and consonants, stress on the first syllable, few stops.
    id: 'taiga', share: 1,
    consonants: ['p t k s m n l r j', { one: ['v', 'w', 'ʋ'] }, [0.55, 'h'], { one: ['tʃ', 'ts', ''] }, [0.45, 'ʃ'], [0.2, 'ð'], [0.6, 'ŋ'], [0.45, 'ɲ'], [0.3, 'ʎ'], [0.15, 'ɬ']],
    vowels: ['i e u o', { one: ['æ ɑ', 'a', 'æ ɑ'] }, [0.75, 'y ø']], long: 0.7,
    notFirst: 'ŋ ð', finals: 'n s t l r k m', closedEnd: 0.35, codas: 'n s t l r k h m', closed: 0.3, twins: 0.85, bare: 0.14,
    lengths: [5, 66, 26, 3], stress: [[at('initial'), 1]], harmony: ['front', 0.75],
  },
  {
    // Semitic: throat sounds, emphatics, three vowels, words built around consonants.
    id: 'oasis', share: 1.1,
    consonants: ['b t d k ʔ h ħ ʕ s z ʃ m n l r w j', { one: ['f', 'p'] }, { one: ['ɡ', 'dʒ', 'ɡ'] }, { one: ['tˤ sˤ q', 'tʼ tsʼ kʼ', 'tˤ sˤ dˤ q'] }, [0.5, 'θ ð'], [0.7, 'x'], [0.5, 'ɣ'], [0.25, 'ɬ']],
    vowels: [{ one: ['a i u', 'a i u', 'a i u e'] }], long: 1,
    finals: '*', closedEnd: 0.62, codas: '*', closed: 0.38, twins: 0.5, end: [['RT', 0.35]], bare: 0,
    lengths: [12, 62, 24, 2], stress: [[WEIGHT, 3], [WEIGHT3, 1], [at('penult'), 1]],
  },
  {
    // The Caucasus: ejectives, sounds made far back, heaps of consonants and few vowels.
    id: 'ridge', share: 0.9,
    consonants: ['p b t d k ɡ pʼ tʼ kʼ ts tsʼ s z x m n r l', [0.7, 'q qʼ'], [0.8, 'dz'], [0.6, 'tʃ tʃʼ dʒ'], [0.6, 'ʃ'], [0.65, 'ʁ'], [0.4, 'h'], [0.6, 'w'], [0.6, 'j'], [0.15, 'ɬ tɬʼ']],
    vowels: [{ one: [FIVE, FIVE, 'a ə', 'a e i u', 'a e i u ə'] }],
    finals: 't k s x m n l r b d ts tʃ q', closedEnd: 0.5, codas: 'm n r l s x t k b d', closed: 0.36,
    begin: [['TR', 0.6], ['sT', 0.7], ['TF', 0.6], ['TN', 0.35], ['sTR', 0.2], ['FR', 0.4]], end: [['RT', 0.6], ['sT', 0.5]], bare: 0.1,
    lengths: [22, 58, 18, 2], stress: [[at('penult'), 2], [at('initial'), 2], [FREE, 1]],
  },
  {
    // Old Indo-European: three rows of stops, labiovelars, clusters with s and with liquids, movable stress.
    id: 'river', share: 1.1,
    consonants: ['p t d k ɡ bʱ dʱ ɡʱ s m n l r w j', [0.5, 'b'], [0.7, 'kʷ ɡʷ ɡʷʱ'], [0.45, 'c ɟ'], { one: ['h', 'x', 'h x', ''] }],
    vowels: ['e o a i u'], long: 0.85,
    finals: 's n r t m', closedEnd: 0.6, codas: 'n m r l s k p t w j', closed: 0.4,
    begin: [['TR', 0.9], ['sT', 0.8], ['sN', 0.5], ['sR', 0.3], ['OG', 0.5], ['sTR', 0.4]], end: [['RT', 0.4], ['Ts', 0.3], ['RF', 0.3]], bare: 0.1,
    lengths: [20, 60, 18, 2], stress: [[FREE, 1]],
  },
  {
    // Old Chinese and its neighbours: short words, clusters in front, strict ends.
    id: 'delta', share: 0.9,
    consonants: ['p t k b d ɡ pʰ tʰ kʰ s h m n ŋ l r w j', { one: ['c', 'ts tsʰ', 'tʃ'] }, [0.7, 'ʔ'], [0.6, 'ɲ'], [0.3, 'ʃ'], [0.25, 'x']],
    vowels: ['i e a o u', { one: ['ə', 'ɨ', 'ɛ ɔ ə', 'ɛ ɔ'] }], long: 0.3,
    finals: 'p t k ʔ m n ŋ s l r h', closedEnd: 0.72, codas: 'm n ŋ r l k p t', closed: 0.3,
    begin: [['TR', 0.9], ['OG', 0.5], ['sT', 0.4], ['sN', 0.4], ['sR', 0.4], ['FR', 0.4]], bare: 0,
    lengths: [40, 54, 6], stress: [[at('final'), 1]], tone: 0.15, tones: ['H L', 'H M L'],
  },
  {
    // Australia: no fricatives at all, but five or six places for stops and nasals.
    id: 'dune', share: 0.8,
    consonants: [{ one: ['p t c k', 'b d ɟ ɡ', 'p t c k'] }, 'm n ɲ ŋ l w j', { one: ['ʈ ɳ ɭ', 'ʈ ɳ ɭ', ''] }, { one: ['r ɹ', 'r', 'ɾ ɽ'] }, [0.45, 'ʎ']],
    vowels: ['a i u', [0.25, 'e o']], long: 0.5,
    notFirst: 'ʈ ɖ ɳ ɭ r ɾ ɽ ɹ l ʎ n t', finals: 'n l r ɲ ŋ', closedEnd: 0.3, codas: 'n ŋ ɲ m l r ɳ', closed: 0.36, bare: 0.06,
    lengths: [1, 56, 35, 8], stress: [[at('initial'), 1]],
  },
  {
    // South India: tongue-tip and curled-tongue sounds side by side, long vowels and long consonants.
    id: 'monsoon', share: 1,
    consonants: ['p t ʈ k m n ɳ s l r j', { one: ['ʋ', 'v', 'w'] }, [0.75, 'b d ɖ ɡ'], { one: ['tʃ', 'c', 'tʃ dʒ'] }, [0.35, 'pʰ tʰ kʰ bʱ dʱ ɡʱ'], [0.6, 'ɭ'], [0.4, 'ɲ'], [0.5, 'h'], [0.25, 'ʂ']],
    vowels: [FIVE], long: 0.95,
    notFirst: 'ʈ ɖ ɳ ɭ', finals: 'n m l r', closedEnd: 0.25, codas: 'n m ɳ r l', closed: 0.3, twins: 0.8, bare: 0.18,
    lengths: [10, 60, 27, 3], stress: [[at('initial'), 2], [WEIGHT, 1]],
  },
  {
    // The Maya highlands: plain and glottalised stops and affricates, roots of the shape CVC.
    id: 'cloud', share: 0.9,
    consonants: ['t k ts tʃ ʔ tʼ kʼ tsʼ tʃʼ s ʃ m n l w j', { one: ['p ɓ', 'p', 'p pʼ'] }, [0.55, 'q qʼ'], { one: ['x', 'χ', 'h'] }, [0.55, 'r'], [0.3, 'h']],
    vowels: [FIVE], long: 0.5,
    finals: '*', closedEnd: 0.86, codas: '*', closed: 0.36, bare: 0,
    lengths: [34, 58, 8], stress: [[at('final'), 3], [at('penult'), 1]],
  },
  {
    // The Andes: three vowels or five, q beside k, stress on the second last syllable.
    id: 'sierra', share: 0.9,
    consonants: ['p t k q tʃ s h m n ɲ l w j', { one: ['', '', 'pʰ tʰ kʰ tʃʰ', 'pʼ tʼ kʼ qʼ tʃʼ', 'pʰ tʰ kʰ pʼ tʼ kʼ'] }, [0.5, 'ʃ'], [0.7, 'ʎ'], { one: ['r', 'ɾ'] }],
    vowels: ['a i u', [0.4, 'e o']], long: 0.25,
    finals: 'n s r k q j m w t', closedEnd: 0.35, codas: 'n m s r k q l j w', closed: 0.38, bare: 0.12,
    lengths: [2, 60, 33, 5], stress: [[at('penult'), 1]],
  },
  {
    // The Northwest coast: laterals of every sort, rounded velars, few lip sounds.
    id: 'fjord', share: 0.8,
    consonants: ['t k tʼ kʼ ts tsʼ ʔ s ɬ x h n l j w', { one: ['m p', 'm', 'm b'] }, [0.7, 'tɬ'], [0.6, 'tɬʼ'], [0.6, 'kʷ kʷʼ'], [0.7, 'q qʼ'], [0.45, 'tʃ tʃʼ ʃ'], [0.4, 'χ'], [0.35, 'xʷ']],
    vowels: [{ one: ['a e i o', 'i a u ə', 'a i u', 'a ɛ i o u'] }], long: 0.4,
    finals: 't k s ɬ x n l ʔ ts q m', closedEnd: 0.7, codas: 's ɬ x n l t k m', closed: 0.4,
    begin: [['sT', 0.6], ['sN', 0.4], ['TF', 0.3]], end: [['sT', 0.4], ['RT', 0.4], ['Ts', 0.5]], bare: 0,
    lengths: [30, 54, 14, 2], stress: [[at('penult'), 1], [WEIGHT, 1], [at('initial'), 1]],
  },
  {
    // Island Southeast Asia: four vowels, words of two closed syllables, nasals before stops.
    id: 'archipelago', share: 1.1,
    consonants: ['p b t d k ɡ m n ŋ s l r w j', [0.7, 'ʔ'], [0.6, 'ɲ'], [0.75, 'h'], [0.3, 'dʒ'], [0.2, 'q'], [0.2, 'z']],
    vowels: [{ one: ['a i u ə', 'a i u ə', 'a i u e o', 'a i u'] }],
    finals: 'p t k ʔ m n ŋ s h l r q', closedEnd: 0.62, codas: 'NT m n ŋ r l s', closed: 0.2, bare: 0.15, hiatus: 0.03,
    lengths: [2, 80, 16, 2], stress: [[at('penult'), 4], [at('final'), 1]],
  },
  {
    // Japan and the like: open syllables closed only by a nasal or by doubling.
    id: 'island', share: 0.9,
    consonants: ['t k b d ɡ s z m n w j', { one: ['p', 'ɸ', 'h'] }, { one: ['r', 'ɾ'] }, [0.4, 'h'], [0.3, 'tʃ'], [0.25, 'ts']],
    vowels: [{ one: [FIVE, FIVE, 'a i u e o ɨ', 'a i u'] }], long: 0.3,
    finals: 'n', closedEnd: 0.18, codas: 'n', closed: 0.12, twins: 0.6, bare: 0.17, hiatus: 0.07,
    lengths: [4, 54, 35, 7], stress: [[at('none'), 2], [at('initial'), 1], [at('penult'), 2]],
  },
  {
    // New Guinea: hardly a dozen consonants.
    id: 'highland', share: 0.8,
    consonants: ['p t k m n', { one: ['s', 's', 'ɸ'] }, [0.6, 'b d ɡ'], { one: ['l', 'ɾ', 'r', 'l r'] }, [0.9, 'w'], [0.9, 'j'], [0.35, 'h'], [0.25, 'ŋ'], [0.2, 'kʷ'], [0.2, 'ʔ'], [0.2, 'β ɣ']],
    vowels: [FIVE], nasal: 0.1,
    finals: 'n m p k l', closedEnd: 0.22, codas: 'n m NT', closed: 0.1, bare: 0.18, hiatus: 0.1,
    lengths: [4, 54, 35, 7], stress: [[at('penult'), 2], [at('initial'), 2], [at('none'), 1]], tone: 0.4, tones: ['H L', 'H L F'],
  },
  {
    // The Baltic: hissing and hushing sounds, voiced and voiceless throughout, clusters of moderate size.
    id: 'birch', share: 0.9,
    consonants: ['p b t d k ɡ s z ʃ ʒ m n l r j v', [0.35, 'x'], [0.5, 'ts'], [0.5, 'tʃ'], [0.3, 'ɲ']],
    vowels: ['a e i u', [0.6, 'o'], [0.25, 'ə']], long: 0.7,
    finals: 's t n r l k m ʃ', closedEnd: 0.55, codas: 'n m r l s ʃ k p', closed: 0.38,
    begin: [['TR', 0.9], ['sT', 0.8], ['FR', 0.4], ['sN', 0.4], ['OG', 0.3], ['sTR', 0.4]], end: [['RT', 0.4], ['sT', 0.4]], bare: 0.13,
    lengths: [18, 60, 20, 2], stress: [[FREE, 2], [at('initial'), 2]],
  },
  {
    // The Horn of Africa: ejectives and implosives, long consonants, central vowels.
    id: 'plateau', share: 0.9,
    consonants: ['b t d k ɡ tʼ kʼ s ʃ h m n l r w j', { one: ['f', 'p f', 'f'] }, [0.6, 'tʃ tʃʼ dʒ'], [0.4, 'sˤ'], [0.6, 'z'], [0.6, 'ʔ'], [0.3, 'ħ ʕ'], [0.4, 'ɲ'], [0.4, 'kʷ ɡʷ'], [0.35, 'ɗ'], [0.25, 'x']],
    vowels: ['a e i o u', { one: ['ə ɨ', '', 'ə'] }], long: 0.35,
    finals: 'b t d k s m n l r ʃ', closedEnd: 0.5, codas: 'b t d k s m n l r', closed: 0.32, twins: 0.8, bare: 0.12,
    lengths: [8, 62, 27, 3], stress: [[at('penult'), 1]],
  },
  {
    // Mainland Southeast Asia: syllables that say everything at once, with implosives, many vowels and tones.
    id: 'bamboo', share: 0.8,
    consonants: ['p pʰ t tʰ k kʰ ʔ s h m n ŋ l w j', [0.75, 'ɓ ɗ'], { one: ['c', 'tɕ', 'tʃ'] }, [0.6, 'ɲ'], [0.5, 'f'], [0.6, 'r'], [0.3, 'x']],
    vowels: ['i e ɛ a ɔ o u', [0.7, 'ɯ'], [0.6, 'ə']], long: 0.45,
    finals: 'p t k ʔ m n ŋ w j', closedEnd: 0.72, codas: 'm n ŋ p t k', closed: 0.3,
    begin: [['TR', 0.6], ['OG', 0.35]], bare: 0,
    lengths: [42, 54, 4], stress: [[at('none'), 1], [at('final'), 1]], tone: 0.8, tones: ['H M L', 'H M L R F', 'H L F', 'H M L R'],
  },
  {
    // The Mediterranean of old: a plain, middling system with clear vowels.
    id: 'harbour', share: 1,
    consonants: ['p t k s m n l r', [0.7, 'b d ɡ'], [0.5, 'f'], [0.5, 'h'], [0.35, 'pʰ tʰ kʰ'], [0.4, 'ts'], [0.3, 'ʃ'], [0.75, 'w'], [0.7, 'j'], [0.2, 'z']],
    vowels: [{ one: [FIVE, 'a e i u', FIVE] }], long: 0.5,
    finals: 's n r l t m', closedEnd: 0.42, codas: 'n m r l s k p t', closed: 0.3, twins: 0.4,
    begin: [['TR', 0.6], ['sT', 0.4], ['FR', 0.2]], bare: 0.2, hiatus: 0.04,
    lengths: [6, 56, 33, 5], stress: [[at('penult'), 1], [at('initial'), 1], [WEIGHT3, 2], [FREE, 1]],
  },
];

/** The kinds of founder there are, for tests and tools. */
export const FLAVOUR_IDS: readonly string[] = FLAVOURS.map((f) => f.id);

/** How common each sound is where it occurs at all; every language departs from this in its own way. */
const COMMON = ((): Float64Array => {
  const w = new Float64Array(256).fill(1.6);
  const set = (n: number, list: string): void => segs(list).forEach((id) => (w[id] = n));
  set(10, 't n');
  set(9, 'k');
  set(8, 's m');
  set(7.5, 'r l ɾ');
  set(6, 'p');
  set(5, 'b d ʔ h');
  set(4.5, 'j w q c');
  set(4, 'ɡ ŋ ʃ f v ʋ x tʰ kʰ');
  set(3.5, 'tʃ ɲ ts ɬ kʼ tʼ');
  set(3, 'z ħ ʕ χ ʈ ɖ ɗ ɟ dʱ bʱ kʷ ɳ ɭ ɾ');
  set(2.4, 'dʒ pʰ ɓ tsʼ tʃʼ sˤ tˤ θ ʎ ɣ ʁ ɡʱ ɹ ɽ');
  set(30, 'a ɑ');
  set(18, 'i');
  set(14, 'u e');
  set(12, 'o ə');
  set(9, 'ɛ ɔ ɯ ɨ æ');
  set(5, 'y');
  set(4, 'ø');
  return w;
})();

const FRONT = segs('i e ɛ æ y ø');
const BACK = segs('u o ɔ ɑ ɯ a');
/** Vowels that go with either class when harmony by frontness has no partner for them, as i and e do in Finnish. */
const NEUTRAL_WITHOUT: [vowel: string, partner: string][] = [['i', 'ɯ'], ['e', 'a'], ['e', 'ɑ']];

/** Invent the sound system of a founder language. Kinds named in `not` are left out, so that one world can have varied founders. */
export function foundPhonology(rng: Rng, options: { not?: readonly string[]; flavour?: string } = {}): Phonology {
  const pool = FLAVOURS.filter((f) => (options.flavour ? f.id === options.flavour : !options.not?.includes(f.id)));
  const list = pool.length > 0 ? pool : FLAVOURS;
  const f = list[Math.max(0, rng.weighted(list.map((x) => x.share)))]!;
  return build(rng.fork(f.id), f);
}

function choose(rng: Rng, parts: Part[]): number[] {
  const out: number[] = [];
  for (const p of parts) {
    if (typeof p === 'string') out.push(...segs(p));
    else if (Array.isArray(p)) {
      if (rng.chance(p[0])) out.push(...segs(p[1]));
    } else out.push(...segs(rng.pick(p.one)));
  }
  return [...new Set(out)];
}

const chars = (...ids: number[]): Form => String.fromCharCode(...ids);

function build(rng: Rng, f: Flavour): Phonology {
  const consonants = choose(rng.fork('c'), f.consonants);
  const qualities = choose(rng.fork('v'), f.vowels);
  const r = rng.fork('shape');

  // Every language likes some sounds more than its neighbours do. Exponents above 1 stretch the difference between common
  // and rare sounds.
  const taste = new Map<number, number>();
  const tr = rng.fork('taste');
  const contrast = tr.range(0.9, 1.25);
  const top = 10;
  for (const c of consonants) {
    const w = COMMON[c]! / top;
    taste.set(c, top * (contrast > 1 ? w * (0.35 + 0.65 * w) : w) * dexp(tr.gauss(0, 0.42)));
  }
  for (const v of qualities) taste.set(v, COMMON[v]! * dexp(tr.gauss(0, 0.32)));
  const like = (c: number): number => taste.get(c) ?? 0;

  const among = (list: string): number[] => (list === '*' ? consonants.slice() : segs(list.replace(/\bNT\b/g, '')).filter((c) => consonants.includes(c)));
  const notFirst = new Set(f.notFirst ? segs(f.notFirst) : []);
  const first = consonants.filter((c) => !notFirst.has(c) && (c !== seg('ŋ') || r.chance(0.6)));
  const finals = among(f.finals).filter((c) => !has(c, 'aspirated') && !has(c, 'implosive'));
  const codas = among(f.codas).filter((c) => !has(c, 'aspirated') && !has(c, 'implosive') && !has(c, 'ejective'));

  const singles = first.map((c): [Form, number] => [chars(c), like(c)]);
  const total = singles.reduce((a, [, w]) => a + w, 0);
  const clusterShare = r.range(0.7, 1.3);
  const starts: Weighted<Form> = singles.slice();
  const kinds = f.begin?.filter(([, p]) => r.chance(p + 0.15)) ?? [];
  const startClusters = clusters(rng.fork('starts'), kinds, first, consonants, like);
  scaleInto(starts, startClusters, total * Math.min(0.3, 0.08 * kinds.length) * clusterShare);
  const bare = f.bare * r.range(0.6, 1.4);
  if (bare > 0.01) starts.push(['', (total * bare) / (1 - bare)]);

  // Between vowels.
  const hiatus = (f.hiatus ?? 0) * r.range(0.6, 1.4);
  const closed = Math.min(0.6, f.closed * r.range(0.7, 1.3));
  const innerSingles = consonants.map((c): [Form, number] => [chars(c), like(c) * (c === seg('h') || c === seg('ʔ') ? 0.7 : 1)]);
  const innerTotal = innerSingles.reduce((a, [, w]) => a + w, 0);
  const middles: Weighted<Form> = innerSingles.slice();
  const inner: Weighted<Form> = [];
  const mr = rng.fork('middles');
  const twins = f.twins !== undefined && mr.chance(f.twins);
  const nasals = consonants.filter((c) => has(c, 'nasal'));
  const prenasal = f.codas.includes('NT');
  for (const c of prenasal ? [...new Set([...codas, ...nasals])] : codas)
    for (const o of consonants) {
      if (c === o) continue;
      const w = like(c) * like(o) * touch(c, o, prenasal && !codas.includes(c));
      // A third of the possible meetings happen not to occur, as in any real vocabulary.
      if (w > 0 && mr.chance(0.68)) inner.push([chars(c, o), w * mr.range(0.5, 1.5)]);
    }
  if (startClusters.length > 0)
    for (const [cl, w] of startClusters) if (cl.length === 2 && onsetPair(cl.charCodeAt(0), cl.charCodeAt(1))) inner.push([cl, w * 6]);
  if (twins)
    for (const c of consonants)
      if (!has(c, 'guttural') && !has(c, 'glide') && !has(c, 'aspirated') && !has(c, 'voice') === !has(c, 'sonorant') && mr.chance(0.85))
        inner.push([chars(c, c), like(c) * 9]);
  scaleInto(middles, inner, (innerTotal * closed) / (1 - closed));
  if (hiatus > 0.005) middles.push(['', (innerTotal * hiatus) / (1 - hiatus)]);

  // At the end.
  const ends: Weighted<Form> = finals.map((c): [Form, number] => [chars(c), like(c)]);
  const endTotal = ends.reduce((a, [, w]) => a + w, 0);
  if (endTotal > 0) {
    const endKinds = f.end?.filter(([, p]) => r.chance(p + 0.1)) ?? [];
    scaleInto(ends, clusters(rng.fork('ends'), endKinds, finals, finals, like), endTotal * 0.12 * endKinds.length);
    const share = Math.min(0.92, f.closedEnd * r.range(0.75, 1.25));
    ends.push(['', (endTotal * (1 - share)) / share]);
  } else ends.push(['', 1]);

  // Vowels.
  const vr = rng.fork('vowels');
  const long = f.long !== undefined && vr.chance(f.long);
  const nasal = f.nasal !== undefined && vr.chance(f.nasal);
  const longShare = [vr.range(0.18, 0.34), vr.range(0.05, 0.2), vr.range(0.04, 0.24)];
  const slots = [0, 1, 2].map((place): Weighted<number> => {
    const out: Weighted<number> = [];
    for (const q of qualities) {
      // Schwa and its kind keep away from the edges; rounded front vowels like the first syllable.
      const weak = has(q, 'central') && has(q, 'mid');
      let w = like(q) * vr.range(0.8, 1.2) * (weak && place === 2 ? 0.35 : 1);
      if (has(q, 'front') && has(q, 'round') && place > 0) w *= 0.7;
      out.push([q, w * (long ? 1 - longShare[place]! : 1)]);
      if (long && !weak) out.push([q | LONG_BIT, w * longShare[place]! * vr.range(0.7, 1.3)]);
      if (nasal && !weak && !has(q, 'high')) out.push([q | NASAL_BIT, w * 0.14]);
    }
    return out;
  }) as Phonotactics['vowels'];

  const harmony = f.harmony && vr.chance(f.harmony[1]) ? f.harmony[0] : 'none';
  const tones: Weighted<number> = [];
  if (f.tone !== undefined && vr.chance(f.tone)) {
    const set = vr.pick(f.tones!).split(' ');
    for (const t of set) tones.push([' HLMRF'.indexOf(t), vr.range(0.6, 1.4)]);
  }
  const stress = f.stress[Math.max(0, vr.weighted(f.stress.map((s) => s[1])))]![0];
  const accent = [vr.range(0.2, 1), vr.range(0.6, 1.2), vr.range(0.2, 0.8), 0.2];
  const wl = rng.fork('lengths');
  const phonology: Phonology = {
    flavour: f.id,
    harmony,
    starts: tidy(starts),
    middles: tidy(middles),
    ends: tidy(ends),
    vowels: slots,
    follow: harmonyTable(harmony, slots),
    after: lipsAndPalate(consonants, slots),
    tones,
    lengths: f.lengths.map((w) => w * wl.range(0.75, 1.3)),
    stress,
    accent,
    mend: { how: f.closedEnd < 0.45 ? 'insert' : 'drop', vowel: [...segs('ə ɨ ɯ i e u')].find((v) => qualities.includes(v)) ?? qualities[0]! },
  };
  return phonology;
}

/** Add a list to another with a given total weight. */
function scaleInto(into: Weighted<Form>, list: Weighted<Form>, weight: number): void {
  const sum = list.reduce((a, [, w]) => a + w, 0);
  if (sum > 0) for (const [x, w] of list) into.push([x, (w * weight) / sum]);
}

/** Merge entries for the same sequence, drop what would hardly ever occur, and sort by weight. */
function tidy(list: Weighted<Form>): Weighted<Form> {
  const m = new Map<Form, number>();
  for (const [x, w] of list) m.set(x, (m.get(x) ?? 0) + w);
  const sum = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m].filter(([x, w]) => x.length < 2 || w > sum * 0.0008).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** How readily one consonant stands directly before another across a syllable break; 0 for never. */
function touch(a: number, b: number, onlyBeforeStops: boolean): number {
  const x = SEGMENTS[a]!;
  const y = SEGMENTS[b]!;
  if (x.kind === 'V' || y.kind === 'V') return 0;
  const same = x.place === y.place;
  if (has(a, 'nasal')) {
    if (has(b, 'obstruent')) {
      const home = nasalPlace(x.place) === nasalPlace(y.place);
      return home && !has(b, 'guttural') ? 3 : 0;
    }
    return onlyBeforeStops ? 0 : has(b, 'nasal') || has(b, 'glide') ? 0.5 : 0.25;
  }
  if (has(a, 'obstruent') && has(b, 'obstruent')) {
    if (has(a, 'voice') !== has(b, 'voice') || has(b, 'guttural') || has(b, 'aspirated')) return 0;
    if (same && has(a, 'stop') === has(b, 'stop')) return 0;
    if (has(a, 'sibilant') && has(b, 'sibilant')) return 0;
    return has(a, 'fricative') && has(b, 'stop') ? 1.4 : has(b, 'fricative') ? 0.7 : 0.6;
  }
  if (has(b, 'guttural') && b !== seg('ʔ')) return 0.35;
  if (has(a, 'liquid') && has(b, 'liquid')) return 0.12;
  if (has(a, 'guttural')) return 0.6;
  return has(a, 'sonorant') ? 1.3 : 0.6;
}

function nasalPlace(p: string): string {
  if (p === 'labiodental') return 'bilabial';
  if (p === 'dental' || p === 'postalveolar') return 'alveolar';
  if (p === 'uvular' || p === 'labiovelar') return 'velar';
  return p;
}

/** Clusters of the given kinds from the consonants a language has, with some left out by accident. */
function clusters(rng: Rng, kinds: [Cluster, number][], heads: number[], tails: number[], like: (c: number) => number): Weighted<Form> {
  const out: Weighted<Form> = [];
  const T = heads.filter((c) => has(c, 'stop') && !has(c, 'guttural'));
  const F = heads.filter((c) => has(c, 'fricative') && !has(c, 'guttural'));
  const s = heads.filter((c) => c === seg('s') || c === seg('ʃ'));
  const R = tails.filter((c) => has(c, 'liquid'));
  const N = tails.filter((c) => has(c, 'nasal') && !has(c, 'velar'));
  const G = tails.filter((c) => c === seg('w') || c === seg('j') || c === seg('ʋ'));
  const plainStop = tails.filter((c) => has(c, 'stop') && !has(c, 'voice') && !has(c, 'guttural') && !has(c, 'aspirated') && !has(c, 'ejective'));
  const put = (kind: Cluster, as: number[], bs: number[], ok: (a: number, b: number) => boolean = () => true): void => {
    const p = kinds.find(([k]) => k === kind)?.[1];
    if (p === undefined) return;
    for (const a of as) for (const b of bs) if (a !== b && ok(a, b) && rng.chance(0.75)) out.push([chars(a, b), p * like(a) * like(b) * rng.range(0.5, 1.5)]);
  };
  const apart = (a: number, b: number): boolean => nasalPlace((SEGMENTS[a] as { place: string }).place) !== nasalPlace((SEGMENTS[b] as { place: string }).place);
  const home = (a: number, b: number): boolean => !apart(a, b);
  put('TR', T, R, onsetPair);
  put('FR', F.filter((c) => !has(c, 'sibilant')), R);
  put('sT', s, plainStop);
  put('sN', s, N);
  put('sR', s, R);
  put('TN', T, N, apart);
  put('OG', [...T, ...F], G, (a, b) => !(b === seg('w') && has(a, 'labial')) && !has(a, 'labialized'));
  put('TF', T.filter((c) => !has(c, 'voice') && !has(c, 'aspirated')), F.filter((c) => !has(c, 'voice')), apart);
  put('NT', heads.filter((c) => has(c, 'nasal')), T, home);
  put('RT', heads.filter((c) => has(c, 'liquid') || has(c, 'nasal')), plainStop, (a, b) => !has(a, 'nasal') || home(a, b));
  put('RF', heads.filter((c) => has(c, 'liquid') || c === seg('n')), s);
  put('Ts', T.filter((c) => !has(c, 'voice') && !has(c, 'coronal')), s);
  const three = kinds.find(([k]) => k === 'sTR')?.[1];
  if (three !== undefined && s.includes(seg('s')))
    for (const t of plainStop) for (const l of R) if (onsetPair(t, l) && rng.chance(0.7)) out.push([chars(seg('s'), t, l), three * 4 * like(t) * like(l)]);
  return out;
}

function harmonyTable(kind: Phonology['harmony'], slots: Phonotactics['vowels']): Phonotactics['follow'] {
  const out: Phonotactics['follow'] = {};
  if (kind === 'none') return out;
  const ids = [...new Set(slots.flatMap((s) => s.map(([v]) => v)))].sort((a, b) => a - b);
  const base = (v: number): number => v & ~(LONG_BIT | NASAL_BIT);
  const present = new Set(ids.map(base));
  const neutral = new Set(NEUTRAL_WITHOUT.filter(([, p]) => !present.has(seg(p))).map(([v]) => seg(v)));
  if (present.has(seg('ɑ')) || present.has(seg('a'))) neutral.delete(seg('e'));
  const cls = (v: number): number => {
    const q = base(v);
    if (kind === 'front') return neutral.has(q) ? 0 : FRONT.includes(q) ? 1 : BACK.includes(q) ? -1 : 0;
    // Harmony by height: close-mid and open-mid vowels do not mix within a word.
    return q === seg('e') || q === seg('o') ? 1 : q === seg('ɛ') || q === seg('ɔ') ? -1 : 0;
  };
  for (const a of ids) {
    const row: Record<number, number> = {};
    for (const b of ids) if (cls(a) * cls(b) < 0) row[b] = 0.015;
    if (Object.keys(row).length > 0) out[a] = row;
  }
  return out;
}

/** Lip sounds before u and tongue sounds before i are heard badly, so languages have few of them. */
function lipsAndPalate(consonants: number[], slots: Phonotactics['vowels']): Phonotactics['after'] {
  const out: Phonotactics['after'] = {};
  const ids = [...new Set(slots.flatMap((s) => s.map(([v]) => v)))].sort((a, b) => a - b);
  for (const c of consonants) {
    const row: Record<number, number> = {};
    for (const v of ids) {
      if ((c === seg('w') || has(c, 'labialized')) && has(v, 'back') && has(v, 'round')) row[v] = 0.12;
      else if (c === seg('j') && has(v, 'high') && has(v, 'front')) row[v] = 0.12;
      else if (has(c, 'uvular') && has(v, 'high') && has(v, 'front')) row[v] = 0.5;
    }
    if (Object.keys(row).length > 0) out[c] = row;
  }
  return out;
}
