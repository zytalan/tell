/**
 * Grammar: how a lect inflects its words, says things with them, and how that changes. See docs/spec/grammar.md.
 */
import type { Rng } from '../../kernel/index.ts';
import type { Speech } from '../speech.ts';
import type { Form, Grammar, GrammarChange, LexemeId, Typology } from '../types.ts';

/** A founder's grammar: an order of words and habits, and no endings yet. Endings come later, out of words. */
export function foundGrammar(_rng: Rng, base: Typology['base']): Grammar {
  return {
    typ: {
      order: 'SOV',
      gen: 'GN',
      adj: 'AN',
      num: 'NumN',
      dem: 'DN',
      rel: 'RelN',
      adp: 'post',
      align: 'neutral',
      poss: 'none',
      drop: 'no',
      copula: 'verb',
      neg: 'before',
      and: 'between',
      q: 'final',
      relMark: 'gap',
      classes: '0',
      base,
      sums: 'big-first',
    },
    slots: [],
    levellings: [],
    roleCase: {},
    affixes: {},
  };
}

export interface GrammarContext {
  /** A stream of its own for this lect and this step. */
  rng: Rng;
  speech: Speech;
  /** Years since the last step. */
  years: number;
  /** Languages it is in close contact with, and how close, 0..1. */
  contacts: readonly { grammar: Grammar; weight: number }[];
  /** 0..1, how many of its speakers learnt it as adults: after a shift, in an empire. */
  learners: number;
}

export interface GrammarStep {
  change: GrammarChange;
  /**
   * For 'fuse' and 'affix': the form in which the word became bound. Whoever records the change makes a lexeme of it
   * (pos 'affix', origin 'grammaticalised') and puts its id in place of the -1 that stands in the change.
   */
  bound?: Form;
}

/** What happens to the grammar of a lect in the course of some years. Asked about once a century. */
export function developGrammar(_context: GrammarContext): GrammarStep[] {
  return [];
}

/** The grammar after a change. Pure: shares what did not change with the old one. */
export function applyGrammarChange(grammar: Grammar, _change: GrammarChange, _year: number): Grammar {
  return grammar;
}

/**
 * A new word made now from `stem` with an affix that became bound in year `fused`: in the shape the affix has by now after
 * stems like this one.
 */
export function attach(speech: Speech, stem: Form, affix: { morph: LexemeId; side: 'prefix' | 'suffix'; fused: number }): Form {
  const a = speech.lexeme(affix.morph).form;
  return affix.side === 'prefix' ? a + stem : stem + a;
}
