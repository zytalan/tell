# Notes: the desk, the evidence and the student

Working notes of the author of `src/desk`. The order is `docs/spec/desk.md`, the contract `src/desk/types.ts`.

## The wall

`Evidence` (drawings, places, told words with meanings) and `Truth` (`truth.ts`, a class with a private field) come out of `excavate` together and never meet again. Only `truth.ts` and `score.ts` may know the truth; `test/desk.test.ts` reads the imports of all other files and allows the
kernel, `tongue/phon`, `tongue/concepts` (the dictionary of meanings) and of the scripts only shapes: `compare.ts`, `draw.ts`, `pictograms.ts` (what things look like when drawn) and `tools.ts` (what a tool makes of a line). Pieces are numbered in shuffled order and lines are given as they lie on the surface, not as they are read, so that no number tells anything.

## Where things are

| File | What it does |
| --- | --- |
| `types.ts` | evidence, sign list, texts, notebook, suggestions |
| `truth.ts` | `excavate(world, dig)`: evidence straight from the corpus with damage in patches, and the truth beside it |
| `shape.ts` | two drawings stroke by stroke: `lay`, the `Manner` of a hand (`Bearing`), `undo`, `blend` |
| `sort.ts` | `sortSigns(e, { before, report })`: signs of one hand first, then whole texts against a growing standard |
| `texts.ts` | direction from the margins, words from the gaps, dividers, figures |
| `eye.ts` | `looksLike(drawings)`: what a sign is a picture of, with likelihoods; "nothing I know" is an answer |
| `pictures.ts` | which signs beside figures are pictures of what is counted; takes them off the word they are glued to; what the word beside them then means |
| `common.ts` | what is known of archives everywhere: how common a meaning is, what is counted, what it comes in |
| `rows.ts` | `rowsOf(e, texts, script)`: rows of signs out of school texts; `odd(text, texts, figures)`: what is odd about a text, in plain words |
| `pairs.ts` | `pairHands`: which signs of two scripts of the sorting are the same; `joinHands`: all hands of one script |
| `hands.ts` | `wholeOf`: a script in all its hands, texts, words, pictures and rows in the signs of one of them |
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
- *The stuff written on*: wedges in clay and ink on leaves are two ductus of one script. Stroke by stroke nothing fits, so the sorting makes
  two scripts of them, as it should; `pairs.ts` joins them again, by a coarser look and by the words (below).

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

## The eye (measured, 2026-12-25)

`looksLike` compares a sign with all drawings of things there are, each made with the tools in question, and answers with odds against
"nothing I know". 660 signs of worlds a, b, c, three hands each. The right thing comes first, by the age of the picture: up to 100 years
1.00, 100 to 300 0.88, 300 to 700 0.40, 700 to 1500 0.22, older 0.04. A gallery that also holds worn drawings gains nothing and is left out.
What it says and what is so: .05 .04, .14 .14, .25 .19, .35 .32, .44 .40, .55 .63, .65 .71, .75 .77, .86 .90, .96 .96.

## Words out of gaps, once more

Until 08:45 of 2026-12-25 `texts.ts` ran several words together in seeds b and c: it took 0.55 of a line for the space between words, where
signs of a word stand 0.10 to 0.20 apart and words 0.25 to 0.45. Every experiment with real texts of those seeds before that hour was spoilt by
it. The threshold is now the emptiest place between the two middles, without the outliers; gaps beside figures do not count, since scribes
crowd or spread them; figure signs for hundreds are found in further looks beside those already known.

## Pictures beside figures

In scripts of syllables this is easy: a goods sign stands beside figures in nine of ten uses, a sound in one of ten. In scripts with word signs
the picture *is* the old word sign, also worn as a sound, and only the company tells: it stands behind a word spelled in several signs and its
other forms (`kin`, `length`), oftener than at the same edge of words without figures (`lift`); a sign behind one single sign is the last sound
of a word sign. On which side of the word it stands is one habit per text, never both. `pictured` holds the fitted weights. Uses beside words
found / wrong / missed, each world judged by weights of the other two: a script 5 33/1/2, a script 3 20/0/0, b script 1 151/99/10 (one sign),
c script 0 223/65/229 and 376/61/128, c script 7 42/0/8.

## What the pictures are worth to the solver

Two things had to change before any anchor held.

- *The speaker must be asked.* Of the counted things of the archives, wheat, barley, rice, donkey, ram, ox, bull, cow, jar, basket, copper, timber,
  pig and pound are in **no** topic of the winter evenings. With evenings by topic one or two pictured words per seed have an answer; when the player
  shows the pictures and asks for their names (eleven an evening), 8 of 9 kinds in b, 16 in c.
- *Nobody else may speak yet.* `solve` lets the words of known meaning settle among themselves (`grow` with no other word), then `spread`: another word
  speaks about its signs only when the others make it nearly certain. Letting all words speak at once (`ripen`) drowned right anchors in guesses that
  proved each other: said 0.93, right 0.15.

## The table first: what a sensible player really has (2026-12-25, afternoon)

`npx tsx tools/cli.ts student --clues --years 1,3,8 --seeds a,b,c [--all]` prints what the desk claims and what is so; the truth lives only in
`tools/clues.ts` and `tools/evidence.ts` (the desk of the auto-player at the end of each winter, kept in `out/cache/desks`). Main script of each world,
after three and eight years; "living" are words whose child is alive in the language of the speaker, in brackets those that are on the list already.

| | texts | running words | different words | living (on the list) | words said beside figures | dates, pictures, measures, total, titles with a living child |
| --- | --- | --- | --- | --- | --- | --- |
| a, 3 y | 23 | 1013 | 248 | 46 (13) | 0 | 1 to 3 |
| a, 8 y | 25 | 1064 | 252 | 49 (18) | 0 | 1 to 3 |
| b, 3 y | 28 | 1127 | 185 | 46 (12) | 0 | 1 to 3 |
| b, 8 y | 42 | 1892 | 369 | 75 (46) | 0 | 1 to 3 |
| c, 3 y | 34 | 1283 | 163 | 33 (12) | 0 | 1 to 3 |
| c, 8 y | 61 | 2683 | 253 | 44 (15) | 0 | 1 to 3 |

- **Numbers said beside figures do not exist in the player's evidence**: only contracts write them, and no contract is among his finds (whole
  concession: a 20 pieces, b 13 pieces, c only in a tongue that no list is kin to). The best clue of the spec is not there to be used.
- **The best clues that are there are names of mounds**: long, regular, on the map, behind a class sign for towns. In the texts of the main script stand 2
  names of the map in a, 4 in b (8 y), 7 in c; examples b isiyeɾɾūnčī → hiyɛɾūŋčā, ecītuɾūnčī → ciɛ̄ṯoɾūŋčā; c ɾemibaɾuno → ɾimibaɾula.

## Rows of signs (`rows.ts`)

A school text is a text in which (nearly) no sign stands twice, and that others follow in the same order. Texts are cut into runs without a
repeated sign (a slip costs 3 nats, beginning again 3), the runs are chained into one order, small sherds are let in when they follow it. What
makes a run worth something: each sign in it that is common elsewhere (`-ln p`), and nothing for signs met nowhere else, for then no order can be
checked. On the real desks a, b, c after 3 and 8 years, where no school text of this kind was yet, nothing is taken for a row. On made-up ones
(`tools/school.ts`, 6 pieces with slips): a 118 signs of 116 with 107 neighbours right, b 87 of 89 with 84, c 76 of 74 with 68; 13 to 80 ms.
`FullRow.same` names signs that the sorting has parted and the row shows to be one (17 of 17 right).

## Hands of one script (`pairs.ts`, `hands.ts`)

Clay and ink *can* be laid beside each other by shape: the median distance of `compare.ts` between the two forms of one sign is 0.23 to 0.43,
to other signs 0.6, and the nearest is the right one for 87 of 99 (a), 92 of 101 (b), 32 of 81 (c). What the eye leaves open the words settle: a
word of one hand asks for its like in the other. Rows, if there are any, are laid beside each other first. Real desks, main script, 8 years:

| | joined | not joined, rightly | types laid together, right | running words |
| --- | --- | --- | --- | --- |
| a | A I | C K J R | 110, 104 | 1064 to 1742 |
| b | B D | J F (one script with them, but a handful of texts) | 106, 100 | 1892 to 2645 |
| c | A B | H; wrongly C G K L (stone, lead: few signs) | 70, 64 | 2683 to 3026 |

Takes 0.5 to 1.8 s with all scripts of a desk. Nothing foreign was ever joined. The student works on the whole and tells what it finds for each hand
in its own signs. By that alone (nothing else changed) c after 8 years went from 25 to 31 running words, all right, b 15 of 15.

## The joint solver (`joint.ts`): which way round

Each equation has one side in the texts (a word as sign types) and one side today (a listed word, a name on the map). Two directions are possible.

- *Every word of the texts chooses a word of today.* Degenerate: a reading in which all similar words are the same name beats the truth by a hundred
  nats (b 37 against 130, c −41 against 119), and penalties for doubles do not cure it.
- *Every word of today chooses a word of the texts, or none.* This is what `joint.ts` does. A form of today is explained once; the texts are given.

Given the right equations the alignments come out nearly perfect (sign by sign 0-0-hi-yɛ-ɾū-ŋ-čā), so alignment is not what is in the way.

## The names of the mounds open the script (`places.ts`, `read.ts`)

The way of Ventris (Knossos, Amnisos, Tylissos) is there in all three worlds, and it is made by the world and not by us:

- One class sign stands before the towns. Its words are the longest of all groups (5.4 to 6.3 signs, others 2 to 5), few (5 to 25), and hardly ever
  twice in one text. By that alone the right group comes first in b B, c A, c B, second in a A.
- *Of these words the one met most often on a mound is the name of the mound itself or a form of it*: 19 of 22 cases (c mound 4 ɾbeeloa x12 =
  biyiiɾoa, mound 10 wrəpɛuyerə x7 = ɾebauyɾu, b mound 6 isiyeɾɾūnčī and siyelulūsī x11 = hiyɛɾūŋčā). `namesAmong` turns that into chances.
- A word with all its forms names one town, never two (`families`): without that rule two names that end alike share one word and win.

Evidence of the truth beside the best solution found, in nats over "no names here" (main script, group of the towns):

| | right names on the desk | truth | found | of the found right |
| --- | --- | --- | --- | --- |
| all class-signed words as candidates, b 8 y / c 8 y | 4 / 6 | −18 / −10 | 12 / 10 | 0 of 3 / 0 of 5 |
| only the group of towns, own names likelier, hand-made K | 4 / 6 | −13 / 0 | 6 / 12 | 2 of 3 / 3 of 5 |
| the same with K learnt from worlds d, e, f, forms taken together | 4 / 6 | 11 / 16 | 12 / 19 | 3 of 4 / 3 of 6 |
| a 8 y | 2 | −1 | 5 | 1 of 3 |

So the model is now nearly right (truth and best solution within 1 to 5 nats), and it is the number of equations that is too small to decide.

What becomes of sounds is learnt: `npm run cli -- drift --write` counts 184 lines of descent of 2000 and 3000 years in worlds d, e, f (160 000 words,
every line one voice) into `drift-table.ts`. First consonants stay in 0.74, others in 0.63 (lost 0.14), vowels in 0.65 (lost 0.10); 0.07 sounds grow
per old sound; two cases of one sound in one line went the same way in 0.85.

Certainty: solutions are weighed with half their evidence (`HEAT`) and shaken (`Joint.shake`). `student --reading` prints the table below.
