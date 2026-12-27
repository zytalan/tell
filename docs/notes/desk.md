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
| `sort.ts` | `sortSigns(e, { before, report })`: signs of one hand first, then whole texts against a growing standard; what is worn last |
| `texts.ts` | direction from the margins, words from the gaps or from the stroke between them, figures, marks that sit on letters |
| `eye.ts` | `looksLike(drawings)`: what a sign is a picture of, with likelihoods; "nothing I know" is an answer |
| `pictures.ts` | which signs beside figures are pictures of what is counted; takes them off the word they are glued to; what the word beside them then means |
| `figures.ts` | what the signs of figures are worth, by their heaps, by sums and by rows that count from one |
| `rows.ts` | `rowsOf(e, texts, script)`: rows of signs out of school texts; `odd(text, texts, figures)`: what is odd about a text, in plain words |
| `lessons.ts` | the other exercises: rows of numbers, lists of wares |
| `roles.ts` | what a word does (day, year, sum, to, from, king) by what stands around it; learnt from other worlds (`roles-table.ts`) |
| `pairs.ts` | `pairHands`: which signs of two scripts of the sorting are the same; `joinHands`: all hands of one script |
| `hands.ts` | `wholeOf`: a script in all its hands, texts, words, pictures and rows in the signs of one of them |
| `rhyme.ts`, `song.ts` | whether a rhyme may once have been the row; how it lies along the row (`Walks`) |
| `echo-table.ts` | what a sound of the rhyme answers to in the words of the same language, over 196 lines of descent |
| `common.ts` | what is known of archives everywhere: how common a meaning is, what is counted, what it comes in |
| `company.ts` | what stands beside what in archives, and what each kind of text talks about; learnt from sixteen other worlds (`company-table.ts`) |
| `clues.ts` | all that is known of a word before it can be read, in one form: `{ word, means, why }` |
| `board.ts` | the desk as numbers: words, lists, chances of meanings, what the notebook says |
| `neighbours.ts` | what each word may mean, by what stands beside it and by the kind of its texts |
| `key.ts` | the reader itself: one state of affairs after the other (Gibbs sampling over words, signs, laws) |
| `reader.ts` | a night: `nightOf` (board and runs), `runsOn` (one run, anywhere), `morning` (what it has brought, with reasons) |
| `student.ts` | `Student`: `counts kind numbers endings grid names tryThis whereNext`; `sitDown` and `standUp` are the two halves of `tryThis` |
| `follow.ts` | what would follow from an equation, at once; what to ask the speaker |
| `notebook.ts` | beliefs, `read`, `literal`, `carry` (sound laws), `jot` (findings in pencil) |
| `plain.ts` | meanings in plain English |
| `weigh.ts` | each count beside what the same values dealt out at random give |
| `score.ts` | measures against the truth |

`npm run cli -- student --seed a --lect 275 --script 3 --n 60 [--notebooks 38:8100] [--true]` shows the student at work on texts straight from the corpus; `student --reading --seeds f --years 8 --ways none,right,form,wrong [--chains 3] [--dealt 2] [--words 20]` on the desk of the automatic player, beside the truth, with the rhyme laid in that way (`tools/reading.ts`). `DESKS=<folder>` takes kept desks of `out/cache/<folder>`.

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

## What opens a script here

Counted on the desks of nine worlds after eight years. No single key is enough; together they are, in some worlds.

- **The row and the rhyme.** Pupils wrote all signs in the order of a song their teachers made, and the last speaker still says that song without
  knowing what it is. Laid under the row it gives some 30 signs a sound, as that sound is *today*. What it answers to in the words of the same
  language is learnt from 196 lines of descent of other worlds (`echo-table.ts`, made by `student --echoes --write`). Laying it is left to the player:
  the automatic player does not do it, so the tables say with "laid: right" what it is worth.
- **Exercises**: rows of numbers with their figures, wares with their pictures. A word that stands there means what its figure says.
- **Pictures beside figures**, and what the speaker calls the thing that is drawn.
- **Names of mounds**, worn down by the same mouths. The word met most often on a mound with the class sign of towns is its name in 19 of 22 cases.
- **Company**: archives are alike everywhere. Behind the number stands the measure, behind "king" a name, behind "in" a month.
- **Kinds of texts**: a receipt is one before a sound of it is read, by its shape, its figures and what it is written on.

## How it is read (`board.ts`, `key.ts`, `neighbours.ts`)

One state of affairs after the other. A word of the texts (in all its spellings, its "clan") is rubbed out with all that it has said of its signs, looked at in
the light of all others, and written in again as one of the things it may be, by their chances. What it is in most states is what it is. The state holds

- per sign what it says in three parts, a consonant, a vowel, a second consonant, in the sounds of the rhyme; each part may say nothing or leave it open. How
  many signs leave the vowel open is learnt on the way: that is the kind of script (`shares`), so that a syllabary and a script of consonants need no two readers;
- per list the laws: which sound of the rhyme answers to which in its words, at five kinds of places. They begin as general knowledge (worth 1.5 signs), and every
  *sign* has one voice in them, however many words it stands in;
- per word what it may mean, whether somebody has told a word for it or not. By all of that, and not by the one thing it is taken for, it speaks to its neighbours.

What keeps it honest, each point learnt from a wrong solution that looked good:

- Signs that claim the same sound share it (`SIGNS_FOR_A_SOUND` in `reader.ts`). In a run every sign says something, and without this rule nine signs came out as a likely *i*. Those that stand in
  the notebook with a sound keep it, the others divide what is left. Of sounds told with 0.5 and more 11 in 15 are right since then, before it was 46 in 125. With fewer than six signs given no sounds are told at all.
- The odds of a pair are against *any word of that language*, by how its sounds follow each other. Otherwise short words with common sounds fit everything.
- A told word is one witness, however many words of the texts are taken for it, and so are all spellings of one word.
- What a neighbour has only from the word that is asked for is taken off before it is told back. Two words that only hold up each other fall out again.
- The chances of all that may stand behind a word sum to one. So a neighbour of which nothing is known says nothing.
- A name is a name by how rare a word is and how much is written, not by default; otherwise everything unknown becomes a person.
- The notebook is only evidence where somebody has gone over it in ink, or has pencilled it in themselves. What the student has found on an earlier night is left out
  (`withoutGuesses` in `src/game/autumn.ts`): with it in, every year was surer than the last and no better.

## A night (`reader.ts`)

Three runs from nothing, eleven rounds until things have found their places and six that count, and two runs of eleven and three rounds with the same sounds dealt
out among the same signs. A run is plain data in and plain data out and comes to the same wherever it is made, so the page has them made side by side
(`src/worker/night.worker.ts`): 10 s for the desk of the fourth year, 25 s for that of the eighth on four cores, 70 s in one thread.

- *Three runs and not one*: each gets caught in its first guesses. What comes out of all three is right oftener than what comes out of one ever so surely.
- *Whether the notebook is right* shows in how well everything goes together (`fits`), against the same sounds dealt out (`dealt`). From one run to the next that
  scatters by a tenth without anything having changed (f, rightly laid, 395 ± 46 against 311 ± 27; b 206 ± 12 against 218 ± 11), so the sentence goes by the
  difference of the means over a tenth of them times sqrt(1/m + 1/k): from 2 on "much better", from 1 "a little better" (`fitInWords`).

## What it reads (world and desk after eight years, main script, rhyme rightly laid; 2026-12-27)

`survey --seeds …` plays eight years with the automatic player, lays the rhyme as it really belongs (as far as pupils' tablets have come to light) and counts.
Told words are those for which somebody has given a word; "right of said" by how sure the student was. The last two columns are running words of the main script.

| world | signs laid | from 0.7 | 0.5 to 0.7 | 0.3 to 0.5 | 0.1 to 0.3 | understood | wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- |
| osier | 34 | 36 of 42 | 27 of 37 | 54 of 124 | 119 of 1002 | 9.7 % | 3.8 % |
| f | 37 | 17 of 21 | 9 of 11 | 18 of 36 | 25 of 176 | 10.1 % | 1.9 % |
| curlew | 49 | 10 of 13 | 16 of 28 | 45 of 109 | 151 of 1426 | 6.6 % | 0.6 % |
| l | 31 | 2 of 3 | 0 of 3 | 1 of 10 | 14 of 95 | 4.1 % | 2.4 % |
| quartz | 7 | 9 of 11 | 16 of 27 | 29 of 87 | 98 of 1010 | 3.9 % | 4.2 % |
| birch | none | 10 of 12 | 7 of 12 | 19 of 67 | 49 of 578 | 3.9 % | 3.6 % |
| larch | 11 | 6 of 9 | 5 of 11 | 16 of 80 | 94 of 729 | 3.6 % | 2.4 % |
| cairn | 34 | 15 of 16 | 4 of 11 | 30 of 75 | 126 of 1240 | 3.5 % | 2.2 % |
| basalt | 66 | 19 of 25 | 2 of 9 | 24 of 76 | 131 of 1112 | 2.3 % | 5.4 % |
| amber | none | 1 of 1 | 1 of 5 | 5 of 48 | 87 of 754 | 1.9 % | 0.9 % |
| madder | 45 | 14 of 17 | 2 of 9 | 7 of 43 | 64 of 722 | 1.3 % | 0.7 % |
| slate | 0 | 11 of 16 | 4 of 33 | 11 of 104 | 158 of 1279 | 1.0 % | 6.9 % |
| garnet | 6 | 2 of 4 | 2 of 9 | 14 of 50 | 71 of 760 | 0.6 % | 1.0 % |
| b | 28 | none | 2 of 3 | 1 of 10 | 10 of 119 | 0.6 % | 0.0 % |
| anvil, moss, wren, heron | none | 0 of 3 | 3 of 11 | 7 of 83 | 248 of 2664 | 0 to 0.5 % | 0 to 3.7 % |

Without a row and a rhyme hardly anything is read, and with them not every world is: what counts besides is how much of the greatest archive is in a language whose child still lives,
and how many of its words give themselves away. Half of the words that are read are names of places, wares and numbers.

## What the numbers are worth

- Words that somebody has told: of those said with 0.7 and more 4 in 5 are right, in every world. With 0.5 to 0.7 it is 6 in 10 where much can be read (osier, f, curlew, quartz, larch), and 1 in 4 where little can
  (23 of 90 in ten worlds that nobody is offered); with 0.3 to 0.5 4 in 10 and 2 in 10. The student cannot know in which kind of world it sits, except by its sentence on whether everything goes together.
- Meanings by company alone: with 0.7 and more 3 in 4, with 0.5 to 0.7 half, with 0.3 to 0.5 a third, with 0.1 to 0.3 a tenth. The mistakes are near misses: jar for oil,
  pound for wool, donkey for sheep. That is why nothing of this kind is said with more than 0.85, and why it is taken at nine tenths of its value (`NEARLY`).
- Kinds of texts: with 0.7 and more 3 in 4, with 0.5 to 0.7 half, with 0.3 to 0.5 two in five. Receipts, labels, school texts and epitaphs are told best.

## Tried and taken out again

- *Annealing over values* and a search for the one best reading (4900 lines until 2026-12-26). The best reading by any measure was wrong as often as right; what
  comes out again and again is right as often as it says.
- *Every word of the texts chooses one word of today and that is all*: a reading in which all similar words are the same name beats the truth by a hundred nats.
- *Habits of languages* (whether "to" stands before or behind its noun, the verb at the beginning or at the end), learnt by the way: right on paper and on made-up desks, no
  gain on real ones, because too few words are known at all when it would help.
- *Pairs of two unknown words as evidence*: they agree with each other and with nothing else.
- *A second gallery of worn pictures* for the eye; *a prior for every sign to say something else than all others*: a syllabary has homophones.
- *A shorter dark age* (1000 years instead of 2300): helps a little, far less than two more pupils' tablets.
