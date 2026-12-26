/**
 * Contract of the desk: what lies on it, what the player believes, and what the student hands back.
 *
 * Three kinds of things that must never be mixed up:
 *  - `Evidence`: what came out of the ground or was told, and nothing else. Drawings, places, words with their meanings.
 *    No sign numbers of the simulation, no readings, no names of languages, no dates.
 *  - `Notebook`: what somebody believes about it.
 *  - the truth, which is not in this file. It lives in `truth.ts` behind a class that cannot be taken for anything else;
 *    only `score.ts`, the command line and tests open it (`test/desk.test.ts` checks who imports it).
 *
 * All numbers that name things (pieces, specimens, mounds, words) count in the order in which they came to the desk.
 */
import type { Glyph } from '../script/types.ts';
import type { Rhyme } from '../speaker/types.ts';
import type { Support } from '../text/types.ts';
import type { Form } from '../tongue/types.ts';

// ---------------------------------------------------------------------------------------------------------------
// Evidence
// ---------------------------------------------------------------------------------------------------------------

export type PieceId = number;
export type SpecimenId = number;
/** Number on the survey map. */
export type MoundId = number;
export type KnownId = number;

/** One sign on one object, as drawn from it. */
export interface Specimen {
  id: SpecimenId;
  piece: PieceId;
  /** Which of the texts on the piece, which line of it (rows from the top, columns from the left), which place in the line (from the left, from the top). */
  block: number;
  line: number;
  place: number;
  /** What can be seen of it. Empty when nothing is left but the place where it stood. */
  glyph: Glyph;
  /** 1 clear, below 0.4 a guess, 0 gone. */
  legibility: number;
  /** Where its ink lies on the surface, in heights of a line. */
  box: { x0: number; y0: number; x1: number; y1: number };
}

export interface Block {
  /** The lines are columns. */
  upright: boolean;
  /** Lines as they lie on the surface: rows from top to bottom, columns from left to right. */
  lines: SpecimenId[][];
}

export interface Piece {
  id: PieceId;
  mound: MoundId;
  /** Layer it was found in, 0 = topmost. */
  layer: number;
  support: Support;
  /** Usually one; two where the same thing is written twice, or where two texts stand on one stone. */
  blocks: Block[];
}

export interface Mound {
  id: MoundId;
  /** What the speaker's people call it, as the speaker says it. */
  name?: Form;
  /** Kilometres from here to the other mounds, by number. */
  far?: number[];
}

/** Somebody who told us words. */
export interface Source {
  id: number;
  kind: 'speaker' | 'notebook';
  /** "The speaker", "Notebook of the second expedition". */
  title: string;
}

/** A word somebody told us, with what it means. */
export interface KnownWord {
  id: KnownId;
  source: number;
  form: Form;
  /** Meaning, as a key of the dictionary of meanings (which is in plain English): "sheep", "f:neg". */
  means: string;
}

/** A name somebody told: of a month, a god, a river. What bears it is said in words only. */
export interface KnownName {
  source: number;
  form: Form;
  of: 'mounds' | 'land' | 'stars' | 'months' | 'gods' | 'people';
  /** "third month", "for war". */
  is: string;
}

export interface Evidence {
  readonly pieces: readonly Piece[];
  readonly specimens: readonly Specimen[];
  readonly mounds: readonly Mound[];
  readonly sources: readonly Source[];
  readonly words: readonly KnownWord[];
  /** Names the speaker told, if they were asked for. */
  readonly names?: readonly KnownName[];
  /** What the speaker says by heart and does not understand, as fully as it was heard. */
  readonly rhymes?: readonly Rhyme[];
}

// ---------------------------------------------------------------------------------------------------------------
// The sign list
// ---------------------------------------------------------------------------------------------------------------

/** A sign type of somebody's sign list: "A 17". Not a sign of the simulation: one of these may hold two of those, or half of one. */
export type TypeId = number;

export interface SignType {
  id: TypeId;
  /** Letter of the script and number in the order of discovery. */
  name: string;
  script: number;
  members: SpecimenId[];
  /** The clearest specimen: the one to show in a sign list. */
  best: SpecimenId;
}

export interface SignList {
  types: SignType[];
  /** Type of each specimen, -1 for what could not be sorted. */
  typeOf: Int32Array;
  /** Which pieces are in one script, as far as shapes tell: per piece and block the number of the script. */
  scripts: { id: number; name: string; blocks: { piece: PieceId; block: number }[] }[];
}

export type Direction = 'ltr' | 'rtl' | 'columns-rtl' | 'columns-ltr';

/** Signs in an order on which several texts agree, each once: what pupils had to know by heart. Made by `rowsOf` in `rows.ts`. */
export interface Row {
  script: number;
  /** -1 where the order shows that something is missing. */
  signs: TypeId[];
  /** Places in `signs` where a line begins, as far as the texts agree on it. */
  breaks: number[];
  /** The texts it was put together from, with the place in the row where each begins. */
  from: { piece: PieceId; block: number; at: number }[];
}

// ---------------------------------------------------------------------------------------------------------------
// Texts as sequences of sign types
// ---------------------------------------------------------------------------------------------------------------

/** A run of signs between two gaps or dividers. */
export interface TextWord {
  /** Specimens in reading order; figures are taken together elsewhere. */
  signs: SpecimenId[];
  /** Their types; -1 for lost or unsorted ones. */
  types: TypeId[];
  line: number;
  /** Is a figure: a heap of strokes. */
  figure: boolean;
  /** Is a picture of what is counted, beside a figure. It is not read. */
  picture?: true;
  /** The picture that was drawn beside this word. */
  shown?: TypeId;
}

export interface Text {
  piece: PieceId;
  block: number;
  mound: MoundId;
  words: TextWord[];
}

// ---------------------------------------------------------------------------------------------------------------
// The notebook
// ---------------------------------------------------------------------------------------------------------------

export type Value =
  | { t: 'sound'; form: Form }
  | { t: 'word'; means: string }
  | { t: 'class'; field: string }
  | { t: 'num'; n: number }
  | { t: 'divider' };

/** Pencil can be rubbed out by the student, ink cannot. */
export type Hand = 'pencil' | 'ink';

export interface Notebook {
  values: Map<TypeId, { value: Value; hand: Hand }>;
  /** Words of the texts, written as their types joined by '-', and what they mean. */
  meanings: Map<string, { means: string; hand: Hand }>;
  /** Endings and beginnings, in types joined by '-', with what they seem to do. */
  endings: Map<string, string>;
  /** This word of the texts is that word of the speaker or of a notebook, or the name of that mound. */
  equations: { word: string; known?: KnownId; mound?: MoundId; hand: Hand }[];
  /** From a language to another, in the notation of `phon/sca.ts`. */
  laws: { from: number; to: number; rule: string }[];
  /** This sign of one script is that sign of another (clay and ink, mother and daughter): what is known of one holds for both. */
  pairs?: [TypeId, TypeId][];
  /** Pieces that belong together. */
  joins: [PieceId, PieceId][];
  /** For the chronicle. */
  facts: Fact[];
}

export type Fact =
  | { t: 'before'; a: string; b: string; why: string }
  | { t: 'year'; what: string; year: number; why: string }
  | { t: 'note'; text: string };

/** One word of a text with everything filled in that the notebook knows. */
export interface ReadWord {
  signs: SpecimenId[];
  /** What each sign says according to the notebook, null where it is silent. */
  values: (Value | null)[];
  /** The sounds, if every sound sign has a value; unread signs are missing from it. */
  sound: Form;
  complete: boolean;
  /** Meaning by way of an equation, a meaning, a word sign, or a number. */
  gloss?: string;
  number?: number;
}

export interface ReadLine {
  words: ReadWord[];
}

/** What kind of script it may be, by the number of its signs and the length of its words. */
export type ScriptGuess = 'syllabary' | 'consonants' | 'letters' | 'marked' | 'words-and-syllables';

/** One piece of the student's work: what it says, why, and how sure it is (0..1, meant as a chance of being right). */
export interface Suggestion<T = unknown> {
  what: string;
  why: string[];
  sure: number;
  data: T;
}

/** A count and what chance alone would give: "31, shuffled 9 to 15". */
export interface Weight {
  found: number;
  of: number;
  /** Nine out of ten shuffles lie in between. */
  chance: [low: number, high: number];
  /** Share of shuffles that did as well. */
  luck: number;
  what: string;
}
