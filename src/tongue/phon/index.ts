/** Sounds, words and sound laws. See docs/spec/phon.md and docs/notes/phon.md. */
export { SEGMENTS, SEG_MASK, STRESS_BIT, TONES, TONE_MASK, TONE_SHIFT, segByIpa, segment, type Segment } from './segments.ts';
export { distance, has, nearest, seg, segs } from './features.ts';
export { NotationError, bare, enumerate, ipa, ipaOf, listSounds, nameCase, parse, plain, scholar } from './ipa.ts';
export { assignStress, describeStress, stressIndex, syllableCount, syllables, type Syllable } from './syllable.ts';
export { adapt, coin, inventoryOf, learn, type CoinOptions, type Phonotactics } from './phonotactics.ts';
export { FLAVOUR_IDS, foundPhonology, type Phonology } from './founders.ts';
export {
  NOTATION,
  apply,
  applyLaw,
  check,
  compile,
  consonantsOf,
  format,
  idle,
  pack,
  packedSpace,
  ready,
  run,
  runLaw,
  unpack,
  vowelsOf,
  type NotationExample,
  type Packed,
  type Ready,
  type Rule,
} from './sca.ts';
export { FAMILIES, type Family, type Schema } from './schema.ts';
export { LAWS, schemaOf } from './laws.ts';
export { advance, branch, judge, proposeLaw, startState, withForms, type LawOptions, type PastLaw, type PhonState, type Verdict } from './choose.ts';
export { align, correspondences, similarity, type Correspondence } from './compare.ts';
