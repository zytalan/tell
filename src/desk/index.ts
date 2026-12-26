/** The desk: evidence, sign list, texts, notebook, the weight of evidence, the student. The truth is in `truth.ts` and is not handed out here. */
export * from './types.ts';
export { sortSigns, type SortOptions } from './sort.ts';
export { direction, keyOf, layoutOf, readingOrder, textsOf, type Layout } from './texts.ts';
export { commonness, layOut, lexis, type Entry, type Laid, type PuzzleOptions } from './lexis.ts';
export { carry, emptyNotebook, literal, read, withValue } from './notebook.ts';
export { odd, rowsOf, type FullRow, type Oddity } from './rows.ts';
export { joinHands, pairHands, type Hand, type Pairing, type Union } from './pairs.ts';
export { wholeOf, type Whole } from './hands.ts';
export { inWords, weighAll, weighEndings, weighLaws, weighOrder, weighSpellings, weighSums, weighWords } from './weigh.ts';
export { askFor, whatFollows, type Echo, type Following, type Ground, type Question, type Trial } from './follow.ts';
export { looksLike, meaningsOf, type Likeness, type Sight } from './eye.ts';
export { meaningOfPicture, wordsShown, type PictureSign, type Shown } from './pictures.ts';
export { solve, type Puzzle, type ScriptGuess, type Solution, type SolveOptions } from './solve.ts';
export { jot, Student, type Attempt, type SignCount, type Temper } from './student.ts';
