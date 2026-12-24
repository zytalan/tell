/**
 * Features: what a bracket in a sound law may ask for, what it may change, and how far apart two sounds are.
 *
 * The segment table describes a sound as a bundle (place, manner, phonation ...). Handbooks speak of the same bundle in
 * plus and minus features. This file translates between the two and keeps the answers in lookup tables, because sound
 * laws ask the same questions millions of times.
 */
import {
  ALL_CONSONANTS,
  CODE_SPACE,
  LONG_BIT,
  NASAL_BIT,
  SEGMENTS,
  SEG_MASK,
  STRESS_BIT,
  TONES,
  TONE_MASK,
  TONE_SHIFT,
  VOWEL_BASE,
  findConsonant,
  findVowel,
  segByIpa,
  type Consonant,
  type Phonation,
  type Place,
  type Segment,
  type Vowel,
} from './segments.ts';

/** Segment id of an IPA symbol that must exist. */
export function seg(ipa: string): number {
  const id = segIfAny(ipa);
  if (id === undefined) throw new Error(`No segment ${ipa}`);
  return id;
}

/** The same for text that may not be a sound at all. */
export function segIfAny(ipa: string): number | undefined {
  // Tables are typed on ordinary keyboards: with the plain letter g, and with accents that are one character with their vowel.
  return segByIpa(ipa) ?? segByIpa((ipa.includes('ç') ? ipa : ipa.normalize('NFD')).replaceAll('g', 'ɡ'));
}

/** Segment ids of a space-separated list of IPA symbols. */
export function segs(list: string): number[] {
  let ids = read.get(list);
  if (!ids) read.set(list, (ids = list.split(/\s+/).filter(Boolean).map(seg)));
  return ids.slice();
}
/** Lists that have been read: the catalogue of sound laws names the same ones whenever it looks at a language. */
const read = new Map<string, number[]>();

/** "p b t d" as the pairs p to b, t to d. */
export function pairMap(list: string): Map<number, number> {
  const ids = segs(list);
  const m = new Map<number, number>();
  for (let i = 0; i + 1 < ids.length; i += 2) m.set(ids[i]!, ids[i + 1]!);
  return m;
}

// ---------------------------------------------------------------------------------------------------------------
// Asking
// ---------------------------------------------------------------------------------------------------------------

const GLIDES = new Set(segs('w j ɥ ʋ ɰ'));
const SIBILANTS = new Set(
  segs('s z ʃ ʒ ʂ ʐ ɕ ʑ sʲ zʲ sˤ ts dz tsʰ tsʼ tʃ dʒ tʃʰ tʃʼ tɕ dʑ ʈʂ ɖʐ'),
);
const LABIAL: Place[] = ['bilabial', 'labiodental', 'labiovelar'];
const CORONAL: Place[] = ['dental', 'alveolar', 'postalveolar', 'retroflex'];

const con = (test: (c: Consonant) => boolean) => (s: Segment) => s.kind === 'C' && test(s);
const place = (p: Place) => con((c) => c.place === p);
const isGlide = (s: Segment): boolean => GLIDES.has(s.id);
const isRhotic = con(
  (c) => c.manner === 'trill' || c.manner === 'tap' || (c.manner === 'approximant' && c.place === 'alveolar' && !c.lateral),
);
const isObstruent = con((c) => c.manner === 'stop' || c.manner === 'affricate' || c.manner === 'fricative');

/** Glides carry the features of the vowels they are made of: j is front, w is back and round. */
const frontness = (s: Segment): number =>
  s.kind === 'V' ? s.back : s.ipa === 'j' || s.ipa === 'ɥ' ? 0 : s.ipa === 'w' || s.ipa === 'ɰ' ? 2 : -1;

/** Everything a bracket can ask of a sound taken by itself. Stress, tone and weight are handled by the rules. */
const ASK = {
  syllabic: (s) => s.kind === 'V',
  consonantal: (s) => s.kind === 'C' && !isGlide(s),
  sonorant: (s) => s.kind === 'V' || !isObstruent(s),
  obstruent: isObstruent,
  continuant: (s) => s.kind === 'V' || (s.manner !== 'stop' && s.manner !== 'affricate' && s.manner !== 'nasal'),
  stop: con((c) => c.manner === 'stop'),
  affricate: con((c) => c.manner === 'affricate'),
  fricative: con((c) => c.manner === 'fricative'),
  sibilant: (s) => SIBILANTS.has(s.id),
  nasal: (s) => (s.kind === 'V' ? s.nasal : s.manner === 'nasal'),
  liquid: (s) => isRhotic(s) || (s.kind === 'C' && s.lateral && s.manner === 'approximant'),
  lateral: con((c) => c.lateral),
  rhotic: isRhotic,
  tap: con((c) => c.manner === 'tap'),
  trill: con((c) => c.manner === 'trill'),
  glide: isGlide,
  voice: (s) => s.kind === 'V' || s.phonation === 'voiced' || s.phonation === 'breathy' || s.phonation === 'implosive',
  aspirated: con((c) => c.phonation === 'aspirated' || c.phonation === 'breathy'),
  breathy: con((c) => c.phonation === 'breathy'),
  ejective: con((c) => c.phonation === 'ejective'),
  implosive: con((c) => c.phonation === 'implosive'),
  labialized: con((c) => c.secondary === 'labialized'),
  palatalized: con((c) => c.secondary === 'palatalized'),
  pharyngealized: con((c) => c.secondary === 'pharyngealized'),
  labial: con((c) => LABIAL.includes(c.place)),
  coronal: (s) => s.kind === 'C' && (CORONAL.includes(s.place) || SIBILANTS.has(s.id)),
  dental: place('dental'),
  alveolar: place('alveolar'),
  postalveolar: place('postalveolar'),
  retroflex: place('retroflex'),
  palatal: place('palatal'),
  dorsal: con((c) => ['palatal', 'velar', 'labiovelar', 'uvular'].includes(c.place)),
  velar: place('velar'),
  uvular: place('uvular'),
  pharyngeal: place('pharyngeal'),
  glottal: place('glottal'),
  guttural: con(
    (c) => c.place === 'glottal' || c.place === 'pharyngeal' || (c.place === 'uvular' && c.manner === 'fricative'),
  ),
  high: (s) => (s.kind === 'V' ? s.height >= 5 : frontness(s) >= 0),
  mid: (s) => s.kind === 'V' && s.height >= 2 && s.height <= 4,
  low: (s) => s.kind === 'V' && s.height <= 1,
  front: (s) => frontness(s) === 0,
  central: (s) => frontness(s) === 1,
  back: (s) => frontness(s) === 2,
  round: (s) => (s.kind === 'V' ? s.round : s.ipa === 'w' || s.ipa === 'ɥ'),
  tense: (s) => s.kind === 'V' && (s.height === 6 || s.height === 4),
  long: (s) => s.kind === 'V' && s.long,
} satisfies Record<string, (s: Segment) => boolean>;

export type SegmentFeature = keyof typeof ASK;

/** Features of the vowel in its word rather than of the sound itself. */
export type VowelMark = 'stress' | 'heavy' | 'tone' | 'H' | 'L' | 'M' | 'R' | 'F';
export type Feature = SegmentFeature | VowelMark;

/** Tone features in the order of TONES (index 0, no tone, has no letter). */
export const TONE_LETTERS = ['', 'H', 'L', 'M', 'R', 'F'] as const;

const ALIASES: Record<string, Feature> = {
  syl: 'syllabic',
  cons: 'consonantal',
  son: 'sonorant',
  obs: 'obstruent',
  cont: 'continuant',
  plosive: 'stop',
  aff: 'affricate',
  fric: 'fricative',
  sib: 'sibilant',
  nas: 'nasal',
  lat: 'lateral',
  voi: 'voice',
  voiced: 'voice',
  asp: 'aspirated',
  ej: 'ejective',
  glottalized: 'ejective',
  lab: 'labial',
  cor: 'coronal',
  vel: 'velar',
  hi: 'high',
  lo: 'low',
  rounded: 'round',
  rd: 'round',
  str: 'stress',
  stressed: 'stress',
};

const MARKS: readonly string[] = ['stress', 'heavy', 'tone', 'H', 'L', 'M', 'R', 'F'];

/** The feature a word in a bracket stands for, or undefined. British spellings and the usual abbreviations are accepted. */
export function featureNamed(word: string): Feature | undefined {
  if (MARKS.includes(word)) return word as Feature;
  const w = word.toLowerCase().replace(/ised$/, 'ized');
  if (Object.hasOwn(ASK, w)) return w as Feature;
  return ALIASES[w];
}

export const FEATURE_NAMES: readonly string[] = [...Object.keys(ASK), ...MARKS];

/** Whether a segment id has a feature. */
export function has(id: number, feature: SegmentFeature): boolean {
  const s = SEGMENTS[id & SEG_MASK];
  return s !== undefined && ASK[feature](s);
}

/** All segment ids with every one of the features given as '+voice -stop'. */
export function idsWith(spec: string): number[] {
  const wants = spec.split(/\s+/).filter(Boolean).map((w): [SegmentFeature, boolean] => [w.slice(1) as SegmentFeature, w[0] === '+']);
  const out: number[] = [];
  for (const s of SEGMENTS) if (s && wants.every(([f, on]) => ASK[f](s) === on)) out.push(s.id);
  return out;
}

/** Whether a segment code (with its stress and tone) has a feature. Weight needs the word and is not known here. */
export function codeHas(code: number, feature: Exclude<Feature, 'heavy'>): boolean {
  switch (feature) {
    case 'stress':
      return (code & STRESS_BIT) !== 0;
    case 'tone':
      return (code & TONE_MASK) !== 0;
    case 'H':
    case 'L':
    case 'M':
    case 'R':
    case 'F':
      return (code & TONE_MASK) >> TONE_SHIFT === TONE_LETTERS.indexOf(feature);
    default:
      return has(code, feature);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Changing
// ---------------------------------------------------------------------------------------------------------------

type Bundle = Pick<Consonant, 'place' | 'manner' | 'phonation' | 'secondary' | 'lateral'>;

/** What becomes of a consonant when its manner changes. These outcomes are conventional rather than computable: t > θ. */
const SPIRANT = pairMap(
  'p ɸ b β pʰ ɸ bʱ β ɓ β t θ d ð tʰ θ dʱ ð ɗ ð ʈ ʂ ɖ ʐ ʈʰ ʂ c ç ɟ ʝ k x ɡ ɣ kʰ x ɡʱ ɣ ɠ ɣ q χ ɢ ʁ ʔ h kʷ xʷ ɡʷ ɣʷ kʷʰ xʷ ɡʷʱ ɣʷ ' +
    'qʷ χ k͡p ɸ ɡ͡b β tʲ sʲ dʲ zʲ kʲ ç ɡʲ ʝ tˤ sˤ dˤ ð ts s dz z tsʰ s tʃ ʃ dʒ ʒ tʃʰ ʃ tɕ ɕ dʑ ʑ ʈʂ ʂ ɖʐ ʐ tɬ ɬ pf f kx x w ɣʷ j ʝ l ɮ ʋ v ɰ ɣ',
);
const STOP = pairMap(
  'ɸ p β b f p v b θ t ð d s t z d ʂ ʈ ʐ ɖ ɕ c ʑ ɟ ç c ʝ ɟ x k ɣ ɡ xʷ kʷ ɣʷ ɡʷ χ q ʁ ɢ h ʔ ɬ t ɮ d sʲ tʲ zʲ dʲ sˤ tˤ ts t dz d tsʰ tʰ ' +
    'tsʼ tʼ tɕ c dʑ ɟ ʈʂ ʈ ɖʐ ɖ tɬ t tɬʼ tʼ pf p kx k m b n d ɳ ɖ ɲ ɟ ŋ ɡ mʲ bʲ nʲ dʲ l d r d ɾ d ɽ ɖ ɭ ɖ ɹ d ʎ ɟ w ɡʷ j ɟ ʋ b ɰ ɡ',
);
const AFFRICATE = pairMap(
  'p pf t ts d dz tʰ tsʰ tʼ tsʼ ʈ ʈʂ ɖ ɖʐ c tɕ ɟ dʑ k kx kʰ kx kʲ tɕ ɡʲ dʑ tʲ tɕ dʲ dʑ θ ts s ts z dz ʃ tʃ ʒ dʒ ʂ ʈʂ ʐ ɖʐ ɕ tɕ ʑ dʑ ɬ tɬ f pf x kx',
);
const LATERAL = pairMap('r l ɾ l ɹ l ɽ ɭ rʲ lʲ r̥ l̥ j ʎ d l n l ɲ ʎ t tɬ tʼ tɬʼ s ɬ z ɮ θ ɬ ð l');
const NOT_LATERAL = pairMap('l r ɭ ɽ ʎ j ɫ r lʲ rʲ l̥ r̥ ɬ s ɮ z tɬ ts tɬʼ tsʼ');
const RHOTIC = pairMap('l r ɫ r ɭ ɽ lʲ rʲ l̥ r̥ d ɾ ɖ ɽ z r n r ʁ ʀ ð ɾ');
const TAP = pairMap('t ɾ d ɾ r ɾ l ɾ n ɾ ʈ ɽ ɖ ɽ ɭ ɽ ɹ ɾ');
const TRILL = pairMap('ɾ r ɹ r ʁ ʀ');
const GLIDE = pairMap('b w β w v w ɸ w f w ɡʷ w ɣʷ w kʷ w xʷ w m w ɫ w ɟ j ʝ j ʎ j ɲ j ʒ j dʒ j ɡʲ j ç j ɣ ɰ ɡ ɰ i j ɪ j y ɥ ʏ ɥ u w ʊ w e j o w ø ɥ ɯ ɰ ɨ j');
const SYLLABIC = pairMap('j i w u ɥ y ɰ ɯ ʋ u');
const TO_VOICELESS = pairMap('m m̥ n n̥ l l̥ r r̥ w ʍ j ç');
const TO_VOICED = pairMap('m̥ m n̥ n l̥ l r̥ r ʍ w f v tˤ dˤ sˤ z tɬ ɮ qʼ ɢ qʷ ɢ');
/** Consonants without a stop or nasal at the asked place, and other places the table spells in its own way. */
const POSTALVEOLAR = pairMap('t tʃ d dʒ tʰ tʃʰ tʼ tʃʼ k tʃ ɡ dʒ kʰ tʃʰ kʼ tʃʼ x ʃ ɣ ʒ tsʰ tʃʰ tsʼ tʃʼ');

const PLACES: readonly Place[] = [
  'bilabial', 'labiodental', 'dental', 'alveolar', 'postalveolar', 'retroflex', 'palatal', 'velar', 'labiovelar', 'uvular',
  'pharyngeal', 'glottal',
];

function otherPlaces(b: Bundle): Place[] {
  switch (b.place) {
    case 'bilabial':
      return b.manner === 'fricative' || b.manner === 'affricate' || b.manner === 'approximant' ? ['labiodental', 'labiovelar'] : ['labiodental'];
    case 'labiodental':
      return ['bilabial'];
    case 'dental':
    case 'postalveolar':
      return ['alveolar'];
    case 'alveolar':
      return ['dental'];
    case 'labiovelar':
    case 'uvular':
      return ['velar'];
    default:
      return [];
  }
}

/** The table's consonant for a bundle, or the closest thing it has to one. */
function fit(b: Bundle): number | undefined {
  const phonations: Phonation[] =
    b.phonation === 'breathy' ? ['breathy', 'voiced'] : b.phonation === 'aspirated' ? ['aspirated', 'voiceless'] : [b.phonation];
  for (const phonation of phonations)
    for (const secondary of b.secondary === 'none' ? (['none'] as const) : ([b.secondary, 'none'] as const))
      for (const p of [b.place, ...otherPlaces(b)]) {
        const id = findConsonant({ ...b, phonation, secondary, place: p });
        if (id !== undefined) return id;
      }
  return undefined;
}

function toPlace(c: Consonant, p: Place): number | undefined {
  if (c.place === p) return c.id;
  if (p === 'postalveolar' && POSTALVEOLAR.has(c.id)) return POSTALVEOLAR.get(c.id);
  if (p === 'glottal') return c.manner === 'fricative' ? seg(c.phonation === 'voiced' ? 'ɦ' : 'h') : seg('ʔ');
  if (p === 'pharyngeal') return seg(c.phonation === 'voiced' || c.id === seg('ʔ') ? 'ʕ' : 'ħ');
  const manner = c.manner === 'trill' && p === 'retroflex' ? 'tap' : c.manner;
  return fit({ ...c, manner, place: p, secondary: c.secondary === 'labialized' && p !== 'velar' && p !== 'uvular' ? 'none' : c.secondary });
}

/** Vowels that few languages use as such; a feature change lands on them only when nothing commoner fits. */
const RARE_VOWELS = new Map(segs('ɘ ɜ ɐ ɵ ʉ ʏ ʌ').map((id, i) => [id, [1.4, 1.4, 0.8, 0.4, 0.4, 0.6, 0.3][i]!]));

/** Vowel of the table closest to a target that need not exist. */
function vowelNear(height: number, back: number, round: boolean, like: Vowel): number {
  let best = like.quality;
  let bd = Infinity;
  for (let q = 0; ; q++) {
    const v = SEGMENTS[VOWEL_BASE + q * 4];
    if (!v || v.kind !== 'V') break;
    const d =
      Math.abs(v.height - height) + 1.6 * Math.abs(v.back - back) + (v.round === round ? 0 : 2.5) + (RARE_VOWELS.get(v.id) ?? 0);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return VOWEL_BASE + best * 4 + (like.nasal ? NASAL_BIT : 0) + (like.long ? LONG_BIT : 0);
}

function changeVowel(v: Vowel, f: SegmentFeature, on: boolean): number | undefined {
  switch (f) {
    case 'long':
      return on ? v.id | LONG_BIT : v.id & ~LONG_BIT;
    case 'nasal':
      return on ? v.id | NASAL_BIT : v.id & ~NASAL_BIT;
    case 'round':
      return findVowel({ ...v, round: on }) ?? vowelNear(v.height, on && v.back === 1 ? 2 : v.back, on, v);
    case 'high':
      return on ? vowelNear(6, v.back, v.round, v) : v.height >= 5 ? vowelNear(4, v.back, v.round, v) : v.id;
    case 'mid':
      return on ? (v.height >= 2 && v.height <= 4 ? v.id : vowelNear(v.height > 4 ? 4 : 2, v.back, v.round, v)) : undefined;
    case 'low':
      return on ? (v.height <= 1 ? v.id : vowelNear(v.back === 0 ? 1 : 0, v.back, v.round, v)) : v.height <= 1 ? vowelNear(2, v.back, v.round, v) : v.id;
    case 'front':
      return on ? vowelNear(v.height === 0 ? 1 : v.height, 0, v.round && v.height > 1, v) : v.back === 0 ? vowelNear(v.height === 1 ? 0 : v.height, v.round ? 2 : 1, v.round, v) : v.id;
    case 'central':
      return on ? vowelNear(v.height === 4 || v.height === 2 ? 3 : v.height, 1, v.round && v.height === 6, v) : undefined;
    case 'back':
      return on ? vowelNear(v.height === 1 ? 0 : v.height, 2, v.round, v) : v.back === 2 ? vowelNear(v.height === 0 ? 1 : v.height, 0, v.round && v.height > 1, v) : v.id;
    case 'tense':
      return on
        ? vowelNear(v.height === 5 ? 6 : v.height === 2 ? 4 : v.height, v.back, v.round, v)
        : vowelNear(v.height === 6 ? 5 : v.height === 4 ? 2 : v.height, v.back, v.round, v);
    case 'syllabic':
      return on ? v.id : GLIDE.get(v.id & ~3);
    case 'glide':
      return on ? GLIDE.get(v.id & ~3) : v.id;
    default:
      return undefined;
  }
}

function changeConsonant(c: Consonant, f: SegmentFeature, on: boolean): number | undefined {
  const phon = (p: Phonation): number | undefined => fit({ ...c, phonation: p });
  const second = (s: Consonant['secondary']): number | undefined => (on ? findConsonant({ ...c, secondary: s }) : fit({ ...c, secondary: 'none' }));
  switch (f) {
    case 'voice':
      if (on) return TO_VOICED.get(c.id) ?? phon(c.phonation === 'aspirated' ? 'breathy' : 'voiced');
      return TO_VOICELESS.get(c.id) ?? phon(c.phonation === 'breathy' ? 'aspirated' : 'voiceless');
    case 'aspirated':
      if (on) return phon(c.phonation === 'voiced' ? 'breathy' : 'aspirated');
      return phon(c.phonation === 'breathy' ? 'voiced' : 'voiceless');
    case 'breathy':
      return phon(on ? 'breathy' : 'voiced');
    case 'ejective':
      return phon(on ? 'ejective' : 'voiceless');
    case 'implosive':
      return phon(on ? 'implosive' : 'voiced');
    case 'fricative':
      return on ? SPIRANT.get(c.id) : STOP.get(c.id);
    case 'stop':
      return on ? STOP.get(c.id) : SPIRANT.get(c.id);
    case 'affricate':
      return on ? AFFRICATE.get(c.id) : SPIRANT.get(c.id);
    case 'nasal':
      if (!on) return STOP.get(c.id) ?? (c.id === seg('m̥') ? seg('p') : seg('t'));
      return c.place === 'glottal' || c.place === 'pharyngeal'
        ? undefined
        : fit({ manner: 'nasal', phonation: 'voiced', place: c.place, lateral: false, secondary: c.secondary === 'palatalized' ? 'palatalized' : 'none' });
    case 'lateral':
      return on ? LATERAL.get(c.id) : NOT_LATERAL.get(c.id);
    case 'rhotic':
      return on ? RHOTIC.get(c.id) : NOT_LATERAL.get(c.id);
    case 'tap':
      return on ? TAP.get(c.id) : TRILL.get(c.id);
    case 'trill':
      return on ? (TRILL.get(c.id) ?? RHOTIC.get(c.id)) : TAP.get(c.id);
    case 'glide':
      return on ? GLIDE.get(c.id) : SPIRANT.get(c.id);
    case 'syllabic':
      return on ? SYLLABIC.get(c.id) : c.id;
    case 'labialized':
      return second('labialized');
    case 'palatalized':
      return second('palatalized');
    case 'pharyngealized':
      return second('pharyngealized');
    case 'labial':
      if (isGlide(c)) return on ? seg('w') : undefined;
      return on ? toPlace(c, c.manner === 'fricative' || c.manner === 'affricate' ? 'labiodental' : 'bilabial') : undefined;
    case 'coronal':
      return on ? toPlace(c, 'alveolar') : undefined;
    default:
      return on && PLACES.includes(f as Place) ? toPlace(c, f as Place) : undefined;
  }
}

/** Features that a bracket may ask for but not hand out, because it would not be clear which sound is meant. */
const NOT_SETTABLE: readonly string[] = [
  'consonantal', 'sonorant', 'obstruent', 'continuant', 'sibilant', 'liquid', 'dorsal', 'guttural', 'heavy',
];

export function settable(f: Feature): boolean {
  return !NOT_SETTABLE.includes(f);
}

/** The segment id after one feature has been changed, or undefined when no such sound exists. */
export function changed(id: number, f: SegmentFeature, on: boolean): number | undefined {
  const s = SEGMENTS[id & SEG_MASK];
  if (!s) return undefined;
  if (ASK[f](s) === on) return s.id;
  const out = s.kind === 'V' ? changeVowel(s, f, on) : changeConsonant(s, f, on);
  return out !== undefined && ASK[f](SEGMENTS[out]!) === on ? out : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// Lookup tables by segment code
// ---------------------------------------------------------------------------------------------------------------

export type Want = readonly [Exclude<Feature, 'heavy'>, boolean];

const askTables = new Map<string, Uint8Array>();
const changeTables = new Map<string, Uint16Array>();
const keyOf = (wants: readonly Want[]): string => wants.map(([f, on]) => (on ? '+' : '-') + f).join(' ');

/** Shared table: 1 for every segment code that has all the features. The word boundary never matches. */
export function askTable(wants: readonly Want[]): Uint8Array {
  const key = keyOf(wants);
  let t = askTables.get(key);
  if (!t) {
    t = new Uint8Array(CODE_SPACE);
    for (let code = 0; code < CODE_SPACE; code++) {
      const s = SEGMENTS[code & SEG_MASK];
      if (!s || (s.kind === 'C' && code > SEG_MASK)) continue;
      let ok = true;
      for (const [f, on] of wants) if (codeHas(code, f) !== on) ok = false;
      if (ok) t[code] = 1;
    }
    askTables.set(key, t);
  }
  return t;
}

/** Shared table from segment code to segment code after changing the features; unchanged where there is no such sound. */
export function changeTable(wants: readonly Want[]): Uint16Array {
  const key = keyOf(wants);
  let t = changeTables.get(key);
  if (!t) {
    t = new Uint16Array(CODE_SPACE);
    for (let code = 0; code < CODE_SPACE; code++) t[code] = SEGMENTS[code & SEG_MASK] ? changeCode(code, wants) : code;
    changeTables.set(key, t);
  }
  return t;
}

function changeCode(code: number, wants: readonly Want[]): number {
  let id = code & SEG_MASK;
  let marks = code & ~SEG_MASK;
  for (const [f, on] of wants) {
    if (f === 'stress') marks = on ? marks | STRESS_BIT : marks & ~STRESS_BIT;
    else if (f === 'tone' || f === 'H' || f === 'L' || f === 'M' || f === 'R' || f === 'F') {
      const tone = f === 'tone' ? 0 : TONE_LETTERS.indexOf(f);
      if (on && tone > 0) marks = (marks & ~TONE_MASK) | (tone << TONE_SHIFT);
      else if (!on && (f === 'tone' || (marks & TONE_MASK) >> TONE_SHIFT === tone)) marks &= ~TONE_MASK;
    } else {
      const out = changed(id, f, on);
      if (out === undefined) return code;
      id = out;
    }
  }
  return (id & 0x80) !== 0 ? id | marks : id;
}

// ---------------------------------------------------------------------------------------------------------------
// Agreement: features with values, written α β γ
// ---------------------------------------------------------------------------------------------------------------

/** Properties that a Greek letter can carry from one sound to another. */
export type Agreement = 'place' | 'height' | 'back' | 'tone' | SegmentFeature;

/** Value of a property as a small number, or -1 when the sound has no such property. */
export function agreementValue(what: Agreement, code: number): number {
  const s = SEGMENTS[code & SEG_MASK];
  if (!s) return -1;
  switch (what) {
    case 'place':
      return s.kind === 'C' ? PLACES.indexOf(s.place) : -1;
    case 'height':
      return s.kind === 'V' ? s.height : -1;
    case 'back':
      return s.kind === 'V' ? s.back : frontness(s);
    case 'tone':
      return s.kind === 'V' ? (code & TONE_MASK) >> TONE_SHIFT : -1;
    default:
      return ASK[what](s) ? 1 : 0;
  }
}

const agreeTables = new Map<string, Uint16Array>();

/** Shared table that gives every segment code the value `v` of a property, where the resulting sound exists. */
export function agreeTable(what: Agreement, v: number): Uint16Array {
  const key = `${what} ${v}`;
  let t = agreeTables.get(key);
  if (!t) {
    t = new Uint16Array(CODE_SPACE);
    for (let code = 0; code < CODE_SPACE; code++) t[code] = SEGMENTS[code & SEG_MASK] ? agreeCode(what, v, code) : code;
    agreeTables.set(key, t);
  }
  return t;
}

function agreeCode(what: Agreement, v: number, code: number): number {
  const s = SEGMENTS[code & SEG_MASK]!;
  const marks = code & ~SEG_MASK;
  if (v < 0) return code;
  switch (what) {
    case 'place': {
      if (s.kind === 'V') return code;
      const out = toPlace(s, PLACES[v]!);
      // Place alone changes: a nasal stays a nasal, or stays as it was.
      return out !== undefined && (SEGMENTS[out] as Consonant).manner === s.manner ? out : code;
    }
    case 'height':
      return s.kind === 'V' ? vowelNear(v, s.back, s.round, s) | marks : code;
    case 'back': {
      if (s.kind === 'C') return code;
      const out = v === 0 ? changeVowel(s, 'front', true) : v === 2 ? changeVowel(s, 'back', true) : changeVowel(s, 'central', true);
      return out === undefined ? code : out | marks;
    }
    case 'tone':
      return s.kind === 'V' && v < TONES.length ? (code & ~TONE_MASK) | (v << TONE_SHIFT) : code;
    default: {
      const out = changed(s.id, what, v === 1);
      return out === undefined ? code : (out & 0x80) !== 0 ? out | marks : out;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Distance
// ---------------------------------------------------------------------------------------------------------------

/** The parts of the mouth, and how far apart sounds made there are in history: velars and uvulars trade places easily. */
type Region = 'lip' | 'tip' | 'palate' | 'velum' | 'uvula' | 'throat' | 'glottis' | 'lip+velum';
const REGIONS: readonly Region[] = ['lip', 'tip', 'palate', 'velum', 'uvula', 'throat', 'glottis', 'lip+velum'];
const REGION_OF: Record<Place, Region> = {
  bilabial: 'lip',
  labiodental: 'lip',
  dental: 'tip',
  alveolar: 'tip',
  postalveolar: 'tip',
  retroflex: 'tip',
  palatal: 'palate',
  velar: 'velum',
  labiovelar: 'lip+velum',
  uvular: 'uvula',
  pharyngeal: 'throat',
  glottal: 'glottis',
};
const REGION_DISTANCE: readonly (readonly number[])[] = [
  [0, 0.4, 0.5, 0.42, 0.5, 0.5, 0.42, 0.22],
  [0.4, 0, 0.22, 0.38, 0.45, 0.5, 0.42, 0.44],
  [0.5, 0.22, 0, 0.2, 0.3, 0.45, 0.42, 0.34],
  [0.42, 0.38, 0.2, 0, 0.08, 0.25, 0.3, 0.16],
  [0.5, 0.45, 0.3, 0.08, 0, 0.15, 0.25, 0.22],
  [0.5, 0.5, 0.45, 0.25, 0.15, 0, 0.12, 0.42],
  [0.42, 0.42, 0.42, 0.3, 0.25, 0.12, 0, 0.36],
  [0.22, 0.44, 0.34, 0.16, 0.22, 0.42, 0.36, 0],
];
/** Finer position within the lips and along the tip of the tongue. */
const WITHIN: Partial<Record<Place, number>> = { labiodental: 0.04, alveolar: 0.03, retroflex: 0.1, postalveolar: 0.13 };

function placeDistance(a: Place, b: Place): number {
  const d = REGION_DISTANCE[REGIONS.indexOf(REGION_OF[a])]![REGIONS.indexOf(REGION_OF[b])]!;
  return d > 0 ? d : Math.abs((WITHIN[a] ?? 0) - (WITHIN[b] ?? 0));
}

/**
 * Pairs that history brings together far more often than their articulation suggests. Without them the comparison of
 * kʷ and p, or of s and h, would look like chance.
 */
const KIN: [string, number][] = [
  ['kʷ p', 0.35], ['ɡʷ b', 0.35], ['xʷ f', 0.25], ['ʍ f', 0.25], ['kʷʰ pʰ', 0.35], ['k tʃ', 0.35], ['ɡ dʒ', 0.35], ['k ts', 0.42], ['k s', 0.55],
  ['k tɕ', 0.33], ['x ʃ', 0.4], ['t ts', 0.2], ['t tʃ', 0.3], ['d dʒ', 0.3], ['t s', 0.35], ['d z', 0.35], ['tʃ ʃ', 0.18], ['ts s', 0.18], ['dʒ ʒ', 0.15], ['dz z', 0.15],
  ['s h', 0.35], ['f h', 0.35], ['ɸ h', 0.35], ['x h', 0.18], ['χ h', 0.2], ['ħ h', 0.15], ['ɣ ɦ', 0.2], ['p h', 0.5], ['ʔ h', 0.3], ['ʔ k', 0.35], ['ʔ q', 0.25], ['ʔ t', 0.45],
  ['l r', 0.2], ['l ɾ', 0.2], ['l n', 0.32], ['d r', 0.38], ['d ɾ', 0.28], ['d l', 0.35], ['z r', 0.35], ['ð r', 0.35], ['ð l', 0.35], ['ð z', 0.2], ['ð d', 0.18],
  ['θ s', 0.2], ['θ t', 0.25], ['θ f', 0.2], ['ð v', 0.25], ['w v', 0.15], ['w b', 0.35], ['w ɡʷ', 0.2], ['w ɡ', 0.4], ['w β', 0.12], ['w ʋ', 0.08], ['v ʋ', 0.08], ['w ʍ', 0.1],
  ['j dʒ', 0.35], ['j ʒ', 0.35], ['j ʝ', 0.1], ['j ɟ', 0.3], ['j ʎ', 0.22], ['j l', 0.4], ['j ɣ', 0.38], ['j ɡ', 0.45], ['j ɲ', 0.4], ['w ɣ', 0.35], ['w l', 0.42], ['w ɫ', 0.25],
  ['ŋ n', 0.2], ['ɲ n', 0.18], ['m n', 0.3], ['m b', 0.32], ['n d', 0.35], ['ŋ ɡ', 0.35], ['p f', 0.22], ['p ɸ', 0.15], ['b v', 0.2], ['b β', 0.12], ['k x', 0.22], ['ɡ ɣ', 0.12],
  ['r ʁ', 0.15], ['r ʀ', 0.06], ['r ɾ', 0.04], ['r ɹ', 0.06], ['r ʐ', 0.35], ['ɾ ʁ', 0.2], ['ɹ ʁ', 0.2], ['l ʁ', 0.45], ['ʁ h', 0.35], ['ɬ l', 0.18], ['ɬ s', 0.3], ['tɬ t', 0.3], ['tɬ k', 0.45], ['ʃ x', 0.35], ['ʃ s', 0.15], ['ʒ z', 0.15],
];

function consonantDistance(a: Consonant, b: Consonant): number {
  const sonorantA = isObstruent(a) ? 0 : 1;
  const sonorantB = isObstruent(b) ? 0 : 1;
  let d = placeDistance(a.place, b.place);
  if (sonorantA !== sonorantB) d += 0.42;
  else if (sonorantA === 0) {
    const tight = (c: Consonant): number => (c.manner === 'stop' ? 0 : c.manner === 'affricate' ? 1 : 2);
    d += 0.11 * Math.abs(tight(a) - tight(b));
  } else {
    if ((a.manner === 'nasal') !== (b.manner === 'nasal')) d += 0.3;
    if (isGlide(a) !== isGlide(b)) d += 0.25;
    if (isRhotic(a) !== isRhotic(b)) d += 0.12;
  }
  if (a.lateral !== b.lateral) d += 0.1;
  const voiced = (c: Consonant): boolean => c.phonation === 'voiced' || c.phonation === 'breathy' || c.phonation === 'implosive';
  if (voiced(a) !== voiced(b)) d += 0.12;
  if (a.phonation !== b.phonation) d += 0.06;
  if (a.secondary !== b.secondary) d += 0.08;
  return Math.min(d, 1);
}

function vowelDistance(a: Vowel, b: Vowel): number {
  const d =
    0.075 * Math.abs(a.height - b.height) +
    0.12 * Math.abs(a.back - b.back) +
    (a.round !== b.round ? 0.07 : 0) +
    (a.long !== b.long ? 0.06 : 0) +
    (a.nasal !== b.nasal ? 0.08 : 0);
  return Math.min(d, 1);
}

const DISTANCE: Float32Array = (() => {
  const t = new Float32Array(256 * 256).fill(1);
  for (const a of SEGMENTS)
    for (const b of SEGMENTS) {
      if (!a || !b) continue;
      let d = 1;
      if (a === b) d = 0;
      else if (a.kind === 'C' && b.kind === 'C') d = consonantDistance(a, b);
      else if (a.kind === 'V' && b.kind === 'V') d = vowelDistance(a, b);
      else {
        const [c, v] = a.kind === 'C' ? [a, b as Vowel] : [b as Consonant, a];
        // A glide and its vowel are the same gesture in a different place of the syllable.
        if (isGlide(c)) d = Math.min(1, 0.2 + 0.1 * Math.abs(6 - v.height) + 0.2 * Math.abs(frontness(c) - v.back));
      }
      t[a.id * 256 + b.id] = d;
    }
  const kin: [number, number, number][] = [];
  for (const [pair, d] of KIN) {
    const [x, y] = segs(pair) as [number, number];
    kin.push([x, y, d]);
  }
  // A listed pair speaks for its whole row: if t and s are kin, tʰ and z cannot be strangers.
  const sameRow = (a: Consonant, b: Consonant): boolean => a.place === b.place && a.manner === b.manner && a.lateral === b.lateral;
  for (const [x, y, k] of kin) {
    const cx = SEGMENTS[x] as Consonant;
    const cy = SEGMENTS[y] as Consonant;
    for (const a of ALL_CONSONANTS) {
      if (!sameRow(a, cx)) continue;
      for (const b of ALL_CONSONANTS) {
        if (!sameRow(b, cy)) continue;
        const d = Math.min(t[a.id * 256 + b.id]!, k + 0.6 * (consonantDistance(a, cx) + consonantDistance(b, cy)));
        t[a.id * 256 + b.id] = d;
        t[b.id * 256 + a.id] = d;
      }
    }
  }
  return t;
})();

/**
 * How unlike two sounds are, 0 (same) to 1, by articulation tempered with what is known to turn into what.
 * Stress and tone are ignored.
 */
export function distance(a: number, b: number): number {
  return DISTANCE[(a & SEG_MASK) * 256 + (b & SEG_MASK)]!;
}

/** The member of `among` closest to a sound; the first one wins ties. */
export function nearest(id: number, among: readonly number[]): number {
  let best = -1;
  let bd = Infinity;
  for (const x of among) {
    const d = distance(id, x);
    if (d < bd) {
      bd = d;
      best = x;
    }
  }
  return best;
}
