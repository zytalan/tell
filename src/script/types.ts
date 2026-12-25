/**
 * Contract of the script stage: `makeScripts(history, tongues, options, report) -> Scripts`.
 *
 * Signs are drawings with a pedigree. A script starts as pictures and tallies or is borrowed from a neighbour; its signs
 * are worn down by the tool and the hand; its values fit the language it was made for and pinch every other.
 */
import type { CommId, ConceptId, SettlementId } from '../history/types.ts';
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
  /**
   * Not read aloud: a picture of what is counted, between the word for it and the figure, in accounts and in the lists of
   * contracts, treaties and merchants' letters. Where it stands alone the word was thought and not written.
   */
  | { t: 'goods'; concept: ConceptId }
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

/** Why a sign is read as it is, so that its pedigree can be told step by step. */
export type ReadingCause =
  /** It shows the thing itself, or something that goes with it. */
  | { t: 'picture' }
  /** From the sound of the word for what it shows: all of it, its first syllable, or its first sound. */
  | { t: 'rebus'; concept: ConceptId; word: Form; part: 'whole' | 'syllable' | 'sound' }
  /** Taken over with the sign: how the lenders said it, or called it. The reading is what the borrowers made of that. */
  | { t: 'heard'; as: Form }
  /** Given to a sound that had no sign, by people who had this one to spare or built it out of its neighbour. */
  | { t: 'near'; to: Form }
  /** What the older reading had become in people's mouths when the spelling was set right. */
  | { t: 'shifted'; was: Form }
  /** Laid down by whoever thought the script out. */
  | { t: 'set' };

export interface SignReading {
  reading: Reading;
  from: number;
  to: number;
  /** Share of its uses, 0..1. */
  weight: number;
  why?: ReadingCause;
}

export interface Sign {
  id: SignId;
  script: ScriptId;
  born: number;
  /** -1 while in use when the script ends. */
  died: number;
  origin: SignOrigin;
  /** In the sounds of the people who keep the script (`Script.keepers`). What others who write with it make of them follows. */
  readings: SignReading[];
  /** How much it is written when it comes into the script, 0..1: what is written often is worn down first. */
  use: number;
  /** What it is called by those who learn it, as it was said when it came into the script: "ox", "house", "alpha". */
  name?: Form;
  /** Cannot stand alone: where it is put on the sign before it. */
  mark?: 'above' | 'below' | 'after';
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

/** What a script leaves unsaid, and how it gets by where it has no sign. The path from sounds to signs is priced by these. */
export interface SpellingHabits {
  /**
   * A consonant without a vowel after it: has signs of its own (at, k), is written with the sign for the same consonant and
   * some vowel that is not read, or is left out.
   */
  coda: 'signs' | 'borrowed-vowel' | 'left-out';
  /** The vowel that is not read: the one before, the one after, or always the same (a segment). */
  dummy: 'before' | 'after' | number;
  /** Which vowels are written at all: every one; only long ones and those at the edges of a word; none. */
  vowels: 'all' | 'some' | 'none';
  /** A long vowel, a long consonant: written twice, or not marked. */
  length: 'twice' | 'unmarked';
  doubled: 'twice' | 'unmarked';
  /** Signs for classes of things stand before or after the word; null in scripts that have none. */
  classes: 'before' | 'after' | null;
}

export interface SpellingStandard {
  from: number;
  lect: LectId;
  soundsOf: number;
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
  /** Another hand, for another stuff: ink on skin beside clay. Its signs go their own way from this year on. */
  second?: { from: number; tool: Tool };
  numerals: NumeralSystem;
  /** Spelling standards: from this year on, trained scribes spell words as they sounded in `soundsOf`. */
  standards: SpellingStandard[];
  /** Those of the people who keep the script in good order, in turn: `Sign.readings` are in their sounds. */
  keepers: SpellingStandard[];
  habits: SpellingHabits;
  /** The signs as children learn them, in the order that came down from the mother script; new ones stand at the end. */
  order: SignId[];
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

/** Something with a number: "two cows", "three jars of wine". Everything is told by the index of its word. */
export interface Counted {
  /** What is counted, as it was meant. */
  concept: ConceptId;
  noun: number;
  unit?: { concept: ConceptId; word: number };
  /** The words of the number, from the first to the one after the last. */
  figure: [number, number];
  n: number;
}

/** A room with clerks who all write entries in the same way. */
export interface Office {
  town: SettlementId;
  place: string;
}

export interface WriteOptions {
  /** How gladly word signs are used where the script has them: 1 in an account, 0.5 in a letter, 0 in a hymn sounded out in full. */
  terse?: number;
  /** What is counted in the text, for texts in which clerks draw what they count, and where they sit. */
  counted?: readonly Counted[];
  office?: Office;
  /** The text binds somebody, who may want to alter its figures one day. Where there are law courts the numbers are said in words too. */
  deed?: boolean;
}

export interface Scripts {
  readonly scripts: Script[];
  readonly sign: (id: SignId) => Sign;
  /** Script and spelling standard used for writing `lect` at `year` within a tradition, or undefined. */
  current(tradition: number, year: number): Script | undefined;
  write(words: readonly WordToken[], script: ScriptId, lect: LectId, year: number, scribe: Scribe, how?: WriteOptions): SignToken[];
  /**
   * The drawing of a sign as made in `year` with `tool`, by a given hand. Without a hand: the ideal form of the period.
   */
  glyph(sign: SignId, year: number, tool?: Tool, scribe?: Scribe): Glyph;
  /** The same sign as clerks draw it beside a figure, to show a ware: slowly, and worn much less than what is written every day. */
  picture(sign: SignId, year: number, tool?: Tool, scribe?: Scribe): Glyph;
}
