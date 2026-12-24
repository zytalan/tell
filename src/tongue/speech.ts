/**
 * The seam inside the tongue stage. One side keeps the words of a lect and carries them through its sound laws
 * (`drive.ts`, `replay.ts`); the other knows how words are inflected and put into sentences (`grammar/`). The grammar sees
 * a lect only through this interface.
 */
import type { ConceptId, NameRef } from '../history/types.ts';
import type { Form, Grammar, Lexeme, LexemeId, LectId, NameForm, Pos, StressRule } from './types.ts';

export interface Speech {
  readonly lect: LectId;
  readonly year: number;
  readonly grammar: Grammar;
  readonly stress: StressRule;
  /** The ordinary word for a concept (function words as `f:...`), or -1. */
  word(concept: ConceptId): LexemeId | -1;
  /** Older words for it that are still understood, youngest first. */
  older(concept: ConceptId): readonly LexemeId[];
  lexeme(id: LexemeId): Lexeme;
  /** The year in which a word came up, without looking up the rest of its entry. */
  born(id: LexemeId): number;
  /** Living words of a class, commonest first. */
  living(pos: Pos): readonly LexemeId[];
  /** How often a word is used, 1 to 100: the frequency of what it means now. */
  freq(id: LexemeId): number;
  /** A word by itself, as spoken now or in an earlier year `at` of this line of descent (not before the word was born). */
  form(id: LexemeId, at?: number): Form;
  /**
   * Carries a form through the sound laws of this line of descent with `from` < year <= `to` (now, if left out). Laws see
   * the form as one word.
   */
  evolve(form: Form, from: number, to?: number): Form;
  /** The same for many forms at once, much cheaper per form. */
  evolveAll(forms: readonly Form[], from: number, to?: number): Form[];
  /** Where the stress fell in an earlier year. */
  stressAt(year: number): StressRule;
  name(ref: NameRef): NameForm;
  /**
   * Scratch space for the grammar side: whatever it wants to keep from one look at this lect to the next. Lives as long as
   * this object; a daughter lect starts with a shallow copy. Never affects results, only their cost.
   */
  readonly memo: Map<string, unknown>;
}
