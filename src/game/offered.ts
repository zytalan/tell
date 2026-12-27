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
  { seed: 'osier', says: 'The best to begin with: a thousand texts, almost all in one language, and schools in most of the mounds.' },
  { seed: 'curlew', says: 'The most writing of all, in every mound and in many languages.' },
  { seed: 'f', says: 'Two in five of its texts were written by pupils at school.' },
  { seed: 'larch', says: 'Six of its nine mounds hold no writing, the other three a great deal.' },
  { seed: 'quartz', says: 'Something in every mound, in a script of forty-nine signs.' },
  { seed: 'garnet', says: 'Most of what was written here is in letters, and there are only twenty-six of them.' },
];
