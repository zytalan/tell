/**
 * The worlds that the first page offers, the best to begin with first. What is said of them holds for the country in which
 * one digs, and was looked up there (`npm run cli -- worlds --ground --seeds …`, and `survey` for how much can be read). It
 * does not say how long the last speaker lives. Whoever changes what makes a world has to look again.
 */
export interface Offered {
  seed: string;
  /** What one finds there, in a sentence. */
  says: string;
}

export const OFFERED: readonly Offered[] = [
  { seed: 'f', says: 'The best to begin with: many schools, and their tablets keep the signs in their order.' },
  { seed: 'c', says: 'Writing in every mound.' },
  { seed: 'l', says: 'The most writing of all, more than half of it in two mounds.' },
  { seed: 'a', says: 'Two kinds of writing, one of them in letters.' },
  { seed: 'j', says: 'Letters beside syllables, and most of the writing in one mound.' },
  { seed: 'b', says: 'Few mounds, and little to find in most of them.' },
];
