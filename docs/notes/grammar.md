# Notes: grammar

How the grammar of the languages is made (`src/tongue/grammar`), what state it is in, what the numbers say. The order is `docs/spec/grammar.md`; the contract is `src/tongue/types.ts`; a language is seen only through `Speech` (`src/tongue/speech.ts`).

## How it works

| file | what it does |
|---|---|
| `join.ts` | how two pieces meet (`join`), what a small word becomes when it is bound (`wornDown`) |
| `inflect.ts` | `inflect`: which markers a word takes (`chain`), replay of stem and markers through the years (`derive`), cutting the result into morphs (`seams`); `attach` for word formation |
| `analogy.ts` | "dog : dogs = x : ?": the change between two forms of a model word done to another word |
| `labels.ts` | Leipzig labels |
| `found.ts` | `foundGrammar`: orders and habits of a founder, with the correlations known from the languages of the world |
| `develop.ts` | `developGrammar`: what happens to the grammar in a century |
| `change.ts` | `applyGrammarChange`, and which case does which work (`WORK`) |
| `traits.ts` | the bent of a family: numbers hashed from the old forms of ten durable words, so they are inherited and drift slowly |
| `classes.ts` | which noun belongs to which class |
| `toy.ts` | the toy line: a language without a world, for tests and for `phrase --toy` |

**Inflection is replay.** `chain` picks the markers for the features, in the order in which they were bound. A word has the date from which it has had its present inflection: the end of the century of its birth, or the last levelling
that caught it. Markers bound after that date: the stem wears alone until the year of fusion, the marker is joined in the form it had then, both go on through the laws as one word. Markers bound before that date: the word got them by analogy
with old common words, in the shape they had at that date (`Pattern`: the edits that lead from the bare to the inflected form of each model, weighted by how much the model is like the new word). `seams` compares the forms with one, two, three
markers to find where the pieces meet; a marker without sounds of its own shares the gloss of the stem (`king.GEN`), one that has vanished gets no morph.

**Endings wear.** Sound laws alone almost never delete a short ending (experiment: 14 toy lines, none of the endings of the shapes V, CV, VC, CVC, CCV became inaudible in 3500 years). What is said in every sentence is said carelessly, so there is a change `wear`: the markers of a slot
lose their outermost sound where they stand at the edge of the word. It is logged like any other change (`Exponent.worn`), so the replay stays complete.

**What a century does** (`Century` in `develop.ts`): a tally of eight old words in every ending is carried from century to century. Endings that can no longer be told apart are given up: cases merge in pairs, then go altogether. New endings come from the function words that stand beside
the noun or the verb, with the sources and weights of `GRAM_PATHS`. Order drifts with its correlates following late. At most two births of endings in a century.

## Tuning

| what | value | where |
|---|---|---|
| share of prefixes among new markers | `PREFIX` | `develop.ts` |
| levelling | about once in a thousand years per word class, words commoner than 8 to 22 escape | `develop.ts` |

## State

Done: inflection, analogy, founders, grammar change, toy line. Next: `realise`, numbers, `sketch`, the command `phrase`, tests.
