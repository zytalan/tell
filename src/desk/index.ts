/** The desk: evidence, sign list, texts, notebook, the weight of evidence, the student. The truth is in `truth.ts` and is not handed out here. */
export * from './types.ts';
export { sortSigns, type SortOptions } from './sort.ts';
export { direction, keyOf, layoutOf, readingOrder, textsOf, type Layout } from './texts.ts';
export { commonness, layOut, lexis, type Entry, type Laid, type PuzzleOptions } from './lexis.ts';
export { carry, emptyNotebook, literal, read, withValue } from './notebook.ts';
export { inWords, weighAll, weighEndings, weighLaws, weighOrder, weighSpellings, weighSums, weighWords } from './weigh.ts';
export { solve, type Puzzle, type ScriptGuess, type Solution, type SolveOptions } from './solve.ts';
export { jot, Student, type Attempt, type SignCount, type Temper } from './student.ts';
