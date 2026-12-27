/** The desk: evidence, sign list, texts, notebook, the weight of evidence, the student. The truth is in `truth.ts` and is not handed out here. */
export * from './types.ts';
export { sortSigns, type SortOptions } from './sort.ts';
export { direction, keyOf, layoutOf, readingOrder, textsOf, type Layout } from './texts.ts';
export { commonness } from './common.ts';
export { lexis, type Entry } from './lexis.ts';
export { carry, emptyNotebook, jot, literal, read, withValue, WORTH_A_PENCIL, type Findings } from './notebook.ts';
export { odd, rowsOf, type FullRow, type Oddity } from './rows.ts';
export { joinHands, pairHands, type Hand, type Pairing, type Union } from './pairs.ts';
export { wholeOf, type Whole } from './hands.ts';
export { inWords, weighAll, weighEndings, weighLaws, weighOrder, weighSpellings, weighSums, weighWords } from './weigh.ts';
export { askFor, whatFollows, type Echo, type Following, type Ground, type Question, type Trial } from './follow.ts';
export { looksLike, meaningsOf, type Likeness, type Sight } from './eye.ts';
export { meaningOfPicture, wordsShown, type PictureSign, type Shown } from './pictures.ts';
export { runsOn, type Equation, type Night, type Outcome, type Reading, type Run } from './reader.ts';
export type { KeyBoard } from './key.ts';
export { fitInWords, Student, whatWasRead, type SignCount, type Temper } from './student.ts';
