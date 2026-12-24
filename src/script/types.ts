/**
 * Contract of the script stage: `makeScripts(history, tongues, options, report) -> Scripts`.
 *
 * Signs are drawings with a pedigree. A script starts as pictures and tallies or is borrowed from a neighbour; its signs
 * are worn down by the tool and the hand; its values fit the language it was made for and pinch every other.
 */
import type { CommId, ConceptId } from '../history/types.ts';
import type { Form, LectId, WordToken } from '../tongue/types.ts';

// ---------------------------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------------------------

/** One movement of the tool. Coordinates are in a box 1 high and `Glyph.width` wide, y pointing down. */
export interface Stroke {
  /** x0, y0, x1, y1, ... In writing order. */
  pts: number[];
  /** Smooth curve through the points (centripetal Catmull-Rom) instead of straight segments. */
  curve: boolean;
  closed?: boolean;
  /** Set for a dot or a round impression: radius; `pts` then holds the centre only. */
  dot?: number;
  /** Relative thickness, 1 = normal. */
  weight?: number;
}

export interface Glyph {
  width: number;
  strokes: Stroke[];
}

/** What the signs are made with; decides what shapes survive. */
export type Tool =
  | 'reed-clay' // wedges pressed into clay: short straight strokes with heads, few directions
  | 'point-clay' // lines scratched or drawn in clay
  | 'chisel' // stone: straight lines, plain circles, monumental
  | 'knife-wood' // cut across the grain: no strokes along it, no curves
  | 'pen' // reed pen and ink on papyrus or skin: curves, joins, slant
  | 'brush' // brush and ink: modulated thickness, order matters
  | 'leaf-stylus'; // scratched on palm leaf: loops, no long straight lines along the vein

// ---------------------------------------------------------------------------------------------------------------
// Signs
// ---------------------------------------------------------------------------------------------------------------

/** Unique across all scripts of the world. */
export type SignId = number;
export type ScriptId = number;

export type Reading =
  /** Stands for a word (or its meaning) whatever it sounds like. */
  | { t: 'word'; concept: ConceptId }
  /** Stands for sounds: one segment, a syllable, or a longer stretch. '' means a consonant sign's missing vowel. */
  | { t: 'sound'; form: Form }
  /** Not read aloud: tells what kind of thing the neighbouring word means. */
  | { t: 'class'; field: string }
  | { t: 'num'; n: number }
  | { t: 'mark'; what: 'word' | 'phrase' | 'section' | 'ditto' | 'total' };

export type SignOrigin =
  | { t: 'picture'; concept: ConceptId }
  | { t: 'borrowed'; of: SignId }
  | { t: 'compound'; parts: SignId[] }
  /** An existing sign with a stroke added, removed or turned to tell two values apart. */
  | { t: 'modified'; of: SignId; how: 'stroke' | 'dot' | 'turned' | 'doubled' | 'cut' }
  | { t: 'tally' }
  | { t: 'invented' };

export interface Sign {
  id: SignId;
  script: ScriptId;
  born: number;
  /** -1 while in use when the script ends. */
  died: number;
  origin: SignOrigin;
  readings: { reading: Reading; from: number; to: number; /** Share of its uses, 0..1. */ weight: number }[];
}

export type ScriptKind = 'proto' | 'logosyllabic' | 'syllabary' | 'abjad' | 'abugida' | 'alphabet';

export interface NumeralSystem {
  base: number;
  /** 'additive': repeat signs for units, tens ...; 'positional': digits by place; 'multiplicative': digit + power sign. */
  kind: 'additive' | 'positional' | 'multiplicative';
  /** Values that have their own sign, ascending. */
  units: { n: number; sign: SignId }[];
  /** Larger units first, as in most of the world, or last. */
  order: 'big-first' | 'small-first';
}

export interface Script {
  id: ScriptId;
  /** WritingTradition of the history stage. */
  tradition: number;
  parent: ScriptId | -1;
  /** Language it was first made to write. */
  lect: LectId;
  comm: CommId;
  born: number;
  died: number;
  kind: { from: number; kind: ScriptKind }[];
  signs: Sign[];
  direction: { from: number; dir: 'ltr' | 'rtl' | 'boustrophedon' | 'ttb-rtl' | 'ttb-ltr' }[];
  divider: { from: number; mark: 'none' | 'dot' | 'stroke' | 'space' }[];
  tool: { from: number; tool: Tool }[];
  numerals: NumeralSystem;
  /** Spelling standards: from this year on, trained scribes spell words as they sounded in `soundsOf`. */
  standards: { from: number; lect: LectId; soundsOf: number }[];
}

// ---------------------------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------------------------

export interface Scribe {
  /** 0 = writes by ear and forgets signs, 1 = knows the standard perfectly. */
  training: number;
  /** 0 = scrawl, 1 = calligraphy. */
  care: number;
  /** Identity of the hand: the same hand always deforms signs in the same way. */
  hand: string;
}

export interface SignToken {
  sign: SignId;
  /** What the scribe meant by it. */
  reading: Reading;
  /** Index of the word it helps to write, or -1 for marks between words. */
  word: number;
  /** Segments [from, to) of the word's spoken form that it covers, if it is a sound sign. */
  span?: [number, number];
  slip?: 'by-ear' | 'lookalike' | 'left-out' | 'doubled';
}

export interface Scripts {
  readonly scripts: Script[];
  readonly sign: (id: SignId) => Sign;
  /** Script and spelling standard used for writing `lect` at `year` within a tradition, or undefined. */
  current(tradition: number, year: number): Script | undefined;
  write(words: WordToken[], script: ScriptId, lect: LectId, year: number, scribe: Scribe): SignToken[];
  /**
   * The drawing of a sign as made in `year` with `tool`, by a given hand. Without a hand: the ideal form of the period.
   */
  glyph(sign: SignId, year: number, tool?: Tool, scribe?: Scribe): Glyph;
}
