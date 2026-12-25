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
| `shape.ts` | two drawings stroke by stroke: `lay`, the `Manner` of a hand (`Bearing`), `undo`, `blend` |
| `sort.ts` | `sortSigns(e, { before, report })`: signs of one hand first, then whole texts against a growing standard |
| `texts.ts` | direction from the margins, words from the gaps, dividers, figures |
| `lexis.ts` | the table of words; what archives talk about; the puzzle for the solver |
| `notebook.ts` | beliefs, `read`, `literal`, `carry` (sound laws) |
| `weigh.ts` | each count beside what the same values dealt out at random give |
| `solve.ts` | the search for values |
| `student.ts` | `Student`: `counts kind numbers endings grid names tryThis whereNext`; `jot` writes an attempt in pencil |
| `score.ts` | measures against the truth |

`npm run cli -- student --seed a --lect 275 --script 3 --n 60 [--notebooks 38:8100] [--true]` shows the student at work; `--experiment --plan "name/seed/lect/script/notebooks/texts;..."` prints the table.

## Sorting (measured, 2026-12-25)

Drawings of one sign differ for three reasons, and each needs its own remedy:

- *The hand* leans, is broad, climbs, in all signs alike. `Bearing` measures this on the signs that match surely (six numbers per text,
  least squares) and `undo` takes it off. In nats per stroke (a point strays 0.055 of a line): one hand in one text 0.24 (99 % below 1.4),
  the nearest *other* sign in the same text 4 (99 % above 1.8). Between hands, after `undo`: 0.8 to 1.1, nearest other sign 2 to 4.
- *Time*: up to 250 years 85 to 100 % of the signs keep their number of strokes; a chain of texts bridges the rest (variants of a kind).
- *The stuff written on*: wedges in clay and ink on leaves are two ductus of one script and have nothing to do with each other to the
  eye (0.6 on the scale of `compare.ts`, as far apart as unrelated signs). No shape can bridge that. The sorting makes two scripts
  of them, as it should; that they are one only words can show.

A text is compared as a whole, no two of its signs with one sign of the standard: this one-to-one rule is worth more than any threshold.
Old sorting on `a`, language 275, 46 pieces: 378 types, 47 % of the drawings in the main type of their sign. New: 99 % pure and, within one
ductus, 95 to 97 % together. 7000 signs take 2 to 6 s.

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
