/** The letters of the drawings: held in the hand they are larger than on a table. `--drawn` in `expedition.css` is the same number. */
const held = matchMedia('(max-width: 760px)');

export const LETTERS = 13;
export const letters = (): number => (held.matches ? 15 : LETTERS);
