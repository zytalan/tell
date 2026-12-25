# Notes: the desk, the evidence and the student

Working notes of the author of `src/desk`. The order is `docs/spec/desk.md`, the contract `src/desk/types.ts`.

## The wall

`Evidence` (drawings, places, told words with meanings) and `Truth` (`truth.ts`, a class with a private field) come out of `excavate` together and never meet again. Only `truth.ts` and `score.ts` may know the truth; `test/desk.test.ts` reads the imports of all other files and allows the
kernel, `tongue/phon`, `tongue/concepts` (the dictionary of meanings) and `script/compare.ts`. Pieces are numbered in shuffled order and lines are given as they lie on the surface, not as they are read, so that no number tells anything.

## Where things are

| File | What it does |
| --- | --- |
| `types.ts` | evidence, sign list, texts, notebook, suggestions |
| `truth.ts` | `excavate(world, dig)`: evidence straight from the corpus with damage in patches, and the truth beside it |
| `sort.ts` | `sortSigns`: signs of one hand in one text first, then across texts; which texts are in one script |
| `texts.ts` | direction from the margins, words from the gaps, dividers, figures |
| `lexis.ts` | the table of words; what archives talk about; the puzzle for the solver |
| `notebook.ts` | beliefs, `read`, `literal`, `carry` (sound laws) |
| `weigh.ts` | each count beside what the same values dealt out at random give |
| `solve.ts` | the search for values |
| `student.ts` | `Student`: `counts kind numbers endings grid names tryThis whereNext`; `jot` writes an attempt in pencil |
| `score.ts` | measures against the truth |

`npm run cli -- student --seed a --lect 275 --script 3 --n 60 [--notebooks 38:8100] [--true]` shows the student at work; `--experiment --plan "name/seed/lect/script/notebooks/texts;..."` prints the table.

## How the solver thinks

`solve.ts` looks for one old value per sign (consonant and vowel, vowel and consonant, or one alone) and, for every list of words, for what became of the old sounds in that language. A word of the texts is either on no list or the ancestor of a listed word, perhaps
with signs before and behind it. The odds of such a match are the product, over its signs, of *how much more often this sign says this stretch than all signs do*, summed over all ways of cutting the word up. What makes this honest, each point learnt from a wrong solution that looked good:

- A word is judged by what all *other* words say about its signs, without its own kin (words that share most of its signs). Otherwise every word proves itself.
- The odds are against signs standing there by habit: their place in the word and the sign before them count. Every language has favourite sequences.
- The value of one sign lowers the worth of the same value for all others (`den`). Otherwise frequent syllables on rare signs win.
- One known word goes back to one word of the past: claims of words that are no kin of each other share what it is worth.
- A match may be wrong (`DOUBT`), so no single match can prove or exclude a value.
- Beginnings are planted, not annealed: one equation on trust, see how far it carries (`sprout`), let it grow (`grow`), work out the best in full (`ripen`). Annealing from nothing never found even a clean toy.

## Below which nothing can be read

Fixing the values of 66 signs costs about 66 x ln(130) = 320 nats. A listed word that occurs in the texts pays about ln(66) for each sign it settles, less the log of the number of words it might have been, less what sound change and spelling blur: some 4 nats for the words of these languages. So
fewer than about 80 *different* listed words that really occur in the texts cannot carry a decipherment, whoever tries. Measured with true sign types, "truth" being the state the solver keeps when it is shown all right words and then let go, "false" the best it reaches from wrong beginnings:

| Texts | List | Listed words that occur | Truth | Best false |
| --- | --- | --- | --- | --- |
| a, language 38, 150 texts | 200 words of its own descendant | 61 | 0.92 | 0.96 |
| the same | 346 words | 85 | 1.11 | 1.02 |
