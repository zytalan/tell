/**
 * Grammar: how a lect inflects its words, says things with them, and how that changes. See docs/spec/grammar.md and
 * docs/notes/grammar.md.
 */
export { foundGrammar } from './found.ts';
export { developGrammar, pluralWord, type GrammarContext, type GrammarStep } from './develop.ts';
export { applyGrammarChange } from './change.ts';
export { attach, inflect, inflectForm, several, type Inflected } from './inflect.ts';
export { realise } from './realise.ts';
export { sketch, originLine, type Sketch, type SketchExample, type SketchOrigin, type SketchSection, type SketchTable } from './sketch.ts';
export { owners, paradigm, surprises, unfinished, type Paradigm, type Surprise } from './paradigm.ts';
