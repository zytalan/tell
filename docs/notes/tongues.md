# Notes: the tongue stage

How the living languages are made, in which state the code is, and what the numbers say. The order is `docs/spec/tongues.md`, the contract `src/tongue/types.ts`; the grammar has notes of its own (`grammar.md`), so have the sound laws
(`phon.md`).

## How it works

`makeTongues(planet, history)` in `src/tongue/index.ts` runs `drive.ts`, which leaves an `Archive` (`store.ts`): every word that was ever made (`Words`, columns of numbers and one list of forms), every sound law, accent rule and grammar
change, and for each lect a log of innovations `[year, code, a, b, c]`. Everything else is worked out from the archive when somebody asks.

| file | what it does |
|---|---|
| `lects.ts` | one lect per `SpeechSpan`; who is whose daughter, when it was born and when it fell silent |
| `circumstances.ts` | what the history means for speech: techniques and institutions that need words, country, who meets whom, who taught what |
| `drive.ts` | the run: steps of 25 years, one moment per lect and step; laws first, then words, once a century grammar and repairs |
| `words.ts` | `Smith`: founders' vocabulary, new words for old, compounds, derivations, clippings, pronouns, what becomes of words whose thing is gone |
| `contact.ts` | `Contact`: loans, calques, laws that spread, what a substrate leaves |
| `living.ts` | `Living`: a lect at one moment, and `apply`, the one function that carries out an innovation; it is also the `Speech` the grammar sees |
| `replay.ts`, `run.ts` | any lect in any year: a copy of the mother at the birth, then the log again; laws over many words and over one |
| `babel.ts` | `Babel implements Tongues`: the questions |
| `lexicon.ts` | questions about words: etymology, origin, doublets, cognates, what became of a word elsewhere |
| `names.ts`, `annals.ts`, `builds.ts` | names of towns, people, gods, months, mountains; the words of any year without running the lect; what words are built like, for adapting a foreign name |
| `tables.ts`, `shape.ts` | the dictionary by number; joining, clipping and accenting forms |
| `concepts/` | the dictionary: 1 500 meanings with their neighbours, and in `lists.ts` what is made from what (`BUILDS`), what turns into what (`SHIFTS`), what is left of what is gone (`RELICS`) |

**Time.** Founders speak from the year -1500 (`DAWN`). A lect has one moment in each step of 25 years, at a year of its own. In one year all laws come before all words, so a word borrowed in a year has the donor's form after that year's law.
A daughter inherits everything up to and including the year of its birth.

**The invariant.** The forms change by sound laws only (accent shifts are laws too): `advance` recomputes the accent *rule* of a lect from its words but never moves the accent of a word. So `evolve(form, lect, birth, year)` equals what
the replay holds, for every living word. `test/tongues.test.ts` checks all of them.

**Laws.** 15 chances in a thousand years per lect, a little more for small and mixed ones (`LAWS_PER_YEAR`). `phon/choose.ts` proposes what the inventory and the words invite and tries four candidates out on a sample of 300 words; what
would merge too much or leave monsters is refused. A lect that meets neighbours daily often takes over one of their recent laws (15 to 160 years old) instead of making its own (`contact.ts`, `lawFor`, `SPREAD`), sisters above all: near
sisters share half of their laws in the first five centuries, distant ones a tenth.

**Words.** Every meaning has a yearly hazard of getting a new word (`HAZARD`): 0.4 in a thousand years for the core, several times that for tools and feelings. The new word comes by shift of a near meaning, compound, derivation, clipping,
loan or coinage, weighted by the tables and by the habits of the lect. Techniques and institutions that a people comes to have need words within a generation (`NEED`), and get them mostly from whoever taught the thing.

**Forgetting.** When a people no longer has a thing (writing, kings, bronze), nobody uses the word; it dies out within centuries, or it comes to mean something that is still there (`RELICS`: *tablet* > *flat stone*, *king* > *giant*, *gate* > *pass*,
*soldier* > *robber*). That is a shift like any other, in the log with its year, and found by `etymology`.

**Pronouns.** Persons that come to sound alike get renewed, mostly out of the singular with a plural ending or with *people*, *all*; where nouns do not tell number either, one word may do for *he* and *they*.

**Loans.** Who gives what follows from the history: rulers give words for rule and war, markets goods and measures, villages plants and food, faiths their own. A loan enters with the donor's sounds of that year, is fitted to the borrower's
sounds of that year (`adapt`) and follows the borrower's laws from then on, so early and late loans from one source can be told apart.

**Names.** `name(ref, lect, year)`: a name is made once from words of the language and year of its `NameSeed`, ages at home by the laws, is handed on when another people comes to live in the town, and is known abroad in the form in which the
neighbours first heard it. `nameStory` tells all of this.

## Numbers

`npm run cli -- tongues --seed a` prints them beside the targets (`tools/census.ts` says how each is counted).

| year 5000 | target | a | b | c |
|---|---|---|---|---|
| laws in 1000 years | 12 to 14 | 12.0 | 12.4 | 12.1 |
| laws shared with the mother's other daughters for 500 years, near / far | half / few | 53 / 8 % | 49 / 11 % | 48 / 9 % |
| core shared 1000 / 3000 / 5000 years after parting | 74 / 35-45 / 15-25 % | 66 / 42 / 27 | 74 / 43 / 27 | 77 / 42 / 29 |
| core borrowed | below 8 % | 5.6 | 6.0 | 6.3 |
| rule, trade, craft borrowed | 15 to 50 % | 34 | 31 | 32 |
| sounds in a word | 4 to 6.5 | 6.1 | 6.1 | 6.1 |
| homophones | below 4 % | 2.4 | 3.0 | 2.6 |
| coined | below 5 % | 3.8 | 4.1 | 4.0 |
| meanings with a word, richest quarter | 950 to 1350 | 1349 | 1343 | 1347 |

## Cost

Measured in built code (esbuild), seed a: 27 to 30 s for 363 lects and 6 000 000 word-steps (b 33 to 39, c 21 to 26); it was 38. The order hopes for 12.
