/**
 * What a concept is. A concept is a meaning, not a word: 'river' is the thing every language of the world may have a word
 * for. The tables in this folder say how durable such a word is, what else it comes to mean, what it can be built from,
 * and how the meaning is said in English.
 */
import type { Tech } from '../../history/types.ts';
import type { Role } from '../meaning.ts';
import type { Features, FuncId } from '../types.ts';

export const FIELDS = [
  'land',
  'water',
  'sky',
  'fire',
  'space',
  'body',
  'life',
  'sickness',
  'kin',
  'people',
  'trades',
  'beasts',
  'herding',
  'hunting',
  'plants',
  'farming',
  'food',
  'house',
  'vessels',
  'craft',
  'stone',
  'cloth',
  'travel',
  'trade',
  'war',
  'rule',
  'law',
  'faith',
  'writing',
  'music',
  'disaster',
  'time',
  'number',
  'colour',
  'quality',
  'character',
  'feeling',
  'mind',
  'speech',
  'giving',
  'motion',
  'posture',
  'making',
  'adverb',
  'cry',
  'function',
] as const;
export type Field = (typeof FIELDS)[number];

export const SORTS = [
  'man',
  'woman',
  'person',
  'god',
  'animal',
  'plant',
  'thing',
  'stuff',
  'place',
  'time',
  'abstract',
  'body',
  'group',
] as const;
export type Sort = (typeof SORTS)[number];

/**
 * Which arguments a verb takes. Letters are those of `Clause`: a agent, s sole argument, p patient, r recipient.
 *   intr      s            the wall collapsed
 *   state     s            he lives, he is silent (no end point)
 *   motion    s + to/from  he went to the town
 *   trans     a p          he broke the jar
 *   ditrans   a p r        he gave the jar to the woman
 *   speech    a r          he spoke to the woman (what is said is not a clause)
 *   say-that  a (r) comp   he said that ...; he knows that ... (a full clause)
 *   want-to   a (p) comp   he wants to ..., he lets them ... (the clause shares an argument and is reduced)
 *   weather   nothing      it rains
 */
export const FRAMES = ['intr', 'trans', 'ditrans', 'motion', 'speech', 'state', 'say-that', 'want-to', 'weather'] as const;
export type Frame = (typeof FRAMES)[number];

export const INSTITUTIONS = ['town', 'state', 'temple', 'army', 'market', 'law'] as const;
export type Institution = (typeof INSTITUTIONS)[number];
export type Need = Tech | Institution;

export const COUNTRIES = ['sea', 'river', 'mountain', 'desert', 'steppe', 'forest', 'marsh', 'snow', 'warm', 'cold'] as const;
export type Country = (typeof COUNTRIES)[number];

export type NamingUse = 'person' | 'place' | 'god' | 'month';

export type ConceptPos = 'n' | 'v' | 'adj' | 'num' | 'adv' | 'func' | 'cry';

// ---------------------------------------------------------------------------------------------------------------
// English
// ---------------------------------------------------------------------------------------------------------------

/**
 * The preposition English wants where it differs from the default, by role; `p` and `r` are the patient and the recipient of
 * a verb. An empty string means none: "tell him", "enter the house".
 * Defaults: at > in, to > to, from > from, through > through, with > with, along > with, for > for, against > against,
 * because > because of, about > about, in-time > in, during > for, like > like, under > under, over > over, before > before,
 * behind > behind, between > between, price > for, as > as, by > by, without > without; p > none, r > to.
 */
export type Preps = Partial<Record<Role | 'p' | 'r', string>>;

export interface NounEnglish {
  s: string;
  /** Absent for mass nouns. */
  p?: string;
  /** Cannot be counted: "much water", never "a water". */
  mass?: true;
  /** Always plural: "the cattle are", "the scales are". `p` equals `s`. */
  plural?: true;
  /** On the noun: how to stand at, or in time of, this thing: "on the road", "at night". */
  prep?: Preps;
}

export interface VerbEnglish {
  s: string;
  third: string;
  past: string;
  pp: string;
  ing: string;
  prep?: Preps;
  /** Shape of a complement clause: "say that ...", "want to ...", "let him ...". */
  comp?: 'that' | 'to' | 'bare';
  /** No "do" in questions and negations: "he cannot", "he must not". */
  modal?: true;
  /** Infinitive of a defective verb: can > "be able to". */
  inf?: string;
  /** Only for 'be' and phrases with it: I am, we are, we were. */
  first?: string;
  pl?: string;
  pastPl?: string;
}

export interface AdjEnglish {
  s: string;
  /** Absent when English says "more X", "most X". */
  more?: string;
  most?: string;
  /** After "be", when it differs: a living man, he is alive. */
  pred?: string;
}

export interface NumEnglish {
  s: string;
  ord: string;
}

export interface AdvEnglish {
  s: string;
  /** Where it stands in an English clause: "he always comes", "he comes today", "perhaps he comes". */
  at: 'start' | 'mid' | 'end';
  /** Contains a negation already: "never", "not yet". */
  neg?: true;
}

export interface CryEnglish {
  s: string;
  /** Joins it to a person: "woe to him". */
  prep?: Preps;
}

interface PronounForms {
  s: string;
  obj: string;
  /** "my house". */
  poss: string;
  /** "it is mine". */
  own: string;
  refl: string;
}

export interface FuncEnglish extends Partial<PronounForms> {
  s: string;
  /** "these", "those". */
  p?: string;
  /** For 3sg: she and it. The main forms are "he". */
  f?: PronounForms;
  n?: PronounForms;
  /** For the copula and 'have'. */
  verb?: VerbEnglish;
}

interface EnglishFor {
  n: NounEnglish;
  v: VerbEnglish;
  adj: AdjEnglish;
  num: NumEnglish;
  adv: AdvEnglish;
  func: FuncEnglish;
  cry: CryEnglish;
}
export type English = EnglishFor[ConceptPos];

// ---------------------------------------------------------------------------------------------------------------
// Concepts
// ---------------------------------------------------------------------------------------------------------------

interface ConceptBase {
  /** Lower case, hyphens, unique. Function words are 'f:' + FuncId. A verb whose plain id is taken by a noun is 'to-x'. */
  id: string;
  field: Field;
  /** Chance per millennium that the word survives in this meaning, 0.35 (volatile) .. 0.95 (two, water, name). */
  keep: number;
  /** Relative frequency in speech, 1 (rare) .. 100. */
  freq: number;
  /** For nouns: what sort of thing. */
  sort?: Sort;
  /** For verbs: argument frame. */
  frame?: Frame;
  /** For numbers and fractions. */
  value?: number;
  /** There is only one of it, so its first mention is already "the": the sun, the underworld. */
  unique?: true;
  /** Only exists once a community has this technique or institution. */
  needs?: Need;
  /** Only known to people who live near one of these kinds of country, or trade for it. */
  where?: Country[];
  /** Meanings this one drifts to, or is extended to, with weights 0..1: hand > five, moon > month. */
  drift?: [string, number][];
  /** Compounds, as concept ids in modifier-head order, with weights: king < ['big', 'man']. */
  build?: [string[], number][];
  /** Derivations: pattern, base, weight. hunter < ['agent', 'to-hunt', .6]. */
  derive?: [DerivationId, string, number][];
  /** Words avoided for fear or respect and therefore replaced often. 0..1 */
  taboo?: number;
  /** Name of a pictogram in src/script/pictograms.ts; may be that of another concept (day > sun). */
  pict?: string;
  /** Suitability as an element of names. */
  naming?: NamingUse[];
}

export type Concept = { [P in ConceptPos]: ConceptBase & { pos: P; en: EnglishFor[P] } }[ConceptPos];

// ---------------------------------------------------------------------------------------------------------------
// Word formation and grammaticalisation
// ---------------------------------------------------------------------------------------------------------------

export type DerivationId =
  | 'agent'
  | 'patient'
  | 'instrument'
  | 'place'
  | 'abstract'
  | 'diminutive'
  | 'augmentative'
  | 'collective'
  | 'female'
  | 'inhabitant'
  | 'having'
  | 'lacking'
  | 'like'
  | 'negative'
  | 'ordinal'
  | 'make'
  | 'apply'
  | 'become'
  | 'causative'
  | 'reciprocal';

export interface Derivation {
  id: DerivationId;
  /** "one who does it". */
  gloss: string;
  /** Leipzig-style label for glosses. */
  label: string;
  from: ('n' | 'v' | 'adj' | 'num' | 'name')[];
  to: 'n' | 'v' | 'adj';
  /** Share of languages that have a productive affix of this kind, 0..1. */
  common: number;
  /** Words whose wear yields the affix; the same facts as the `affix` entries of GRAM_PATHS. */
  sources: [string, number][];
  /** English examples for the interface. */
  example: string;
}

/** What a worn-down word turns into. */
export type GramTarget =
  /** A free function word: concept `f:<func>`. */
  | { t: 'word'; func: FuncId }
  /** An inflectional ending (or prefix) on words of class `pos`, expressing `when`. */
  | { t: 'ending'; pos: 'n' | 'v' | 'adj'; when: Partial<Features> }
  /** A derivational affix. */
  | { t: 'affix'; pattern: DerivationId };

export interface GramPath {
  /** Concept or function word that is the source. */
  from: string;
  to: GramTarget;
  /** 0..1, how usual this source is for this target. */
  weight: number;
  /** A language of our own world where it happened, or a gloss of the reasoning. */
  note: string;
}

export interface Topic {
  id: string;
  /** As written in the notebook: "the river". */
  title: string;
  /** What the visitor says to open the subject. */
  prompt: string;
  /** In the order an old villager would name them. */
  concepts: string[];
}
