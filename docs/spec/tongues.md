# Spec: living languages (words, borrowing, names)

Folder `src/tongue`, except `phon/`, `concepts/` and `grammar/`, which other people own. Contract: `src/tongue/types.ts` (`Tongues`), seam to the grammar:
`src/tongue/speech.ts` and `src/tongue/grammar/index.ts` (its author replaces the stubs while you work; the signatures stay). Tests `test/tongue*.test.ts`,
commands `tools/commands/{tongue,word,family}.ts`, notes `docs/notes/tongues.md`.

This is the centre of the whole project. History tells who lived beside whom, who ruled whom, who gave up their speech. This stage turns that into languages: about 360 lects in 15 or so
families over 6000 years and 700 000 lect-years, each word with an ancestry that really happened.

## 1. Lects

One lect for every `SpeechSpan` of every community. `own`: daughter of what the parent community spoke in that year (a founder when there is no parent). `shift`: daughter of what `of` spoke then,
with the abandoned lect as `substrate`. A lect lives until its community dies, shifts, or (after the end of the literate world) is named in `history.silence`; the lect of `history.last` lives on to
`options.presentYear`.

Founders start in year -1500, so that the languages of year 0 already have history in them: sound laws have run, words have worn, endings have formed. Founder phonologies: `foundPhonology`, no flavour
twice until all are used up. Founder grammar: `foundGrammar`.

## 2. The living state and the replay

One class holds a lect as it is now: word per concept, archaic words, forms, grammar, stress, the `PhonState`. One function applies one `Innovation` to it. The driver uses it going forward, and
`state(lect, year)` uses *the same function* on a copy of the snapshot taken at the lect's birth. So a state is always exactly what the driver saw. Keep states in an LRU; round nothing: a year
between two innovations shares the state of the last one.

Order within a year: sound laws, stress, forgotten words, new words and meanings, grammar. A thing born in year y is not touched by laws of year y. Invariant to be tested on whole worlds:
for every living lexeme `evolve(lexeme.form, lect, lexeme.year, y) === state(lect, y).forms.get(id)`.

Lexemes will number 100 000 to 200 000. Store them compactly (typed arrays and one array of strings; `lexemes` may be a view that builds objects on demand; if `ReadonlyArray` gets in the way, change the
contract to a small interface with `length` and `get`). `dehydrateTongues / hydrateTongues` as in `src/planet` and `src/history`.

## 3. Sound laws

About 12 to 14 laws in a thousand years and lect, of which a part comes from outside:

- **Own laws**: `proposeLaw`. It costs about 2.5 ms on 1200 words; there will be 8000 laws, and the whole stage should stay near 12 s on one core (built code; `npx tsx` is about half as fast). Judge on
  a probe of some 400 to 500 words (the basic and commonest words, so that all sounds are in it, plus a few inflected ones), then apply to everything.
- **Spreading laws** (the wave model): a law that arose in a lect passes to neighbours in close contact, likelier the closer the speeches still are (years since they parted, below about 700), a little also to
  unrelated neighbours in long intimate contact, one or two generations later, if `judge` finds it fit. Record `from`. Daughters of one mother that stay neighbours should share about half of their first
  laws; daughters that part ways should share only what they inherited. This is what makes family trees arguable, as they are in reality.
- **Substrate**: after a shift, the sounds and habits of the abandoned lect weigh on the first laws of the new one (pass its inventory as `neighbours`, prefer laws that remove sounds the substrate did not
  have, stress pattern may be taken over).
- Rate per lect varies (0.5 to 1.8), higher for a few centuries after migrations, shifts and conquest, lower for big settled peoples.

## 4. Words

Which concepts a community has words for follows from its techniques (`history.techs`), institutions (first town, first state, temple, army, market, law: read them off the history) and country (from planet
and snapshots): `available(...)`. Function words `f:...` always exist.

**Founder vocabulary.** Roots for the basic and durable concepts, the rest built from them with the tables `build`, `derive`, `drift` (one word for two meanings), so that a founder has 650 to 850 roots
and the word for *orphan* can be taken apart. Common words short, rare ones longer. Function words one or two syllables, unstressed ones shorter. Numbers: only up to the base are roots; how the rest is composed is up to the grammar
(the concept table lists the numerals that can be single words; keep only those a language of this `base` would have).

**New things** come with their words: when a technique arrives from another people, its words are borrowed with it more often than not (`TRAVELLING` first, then other concepts that need the technique), otherwise named in the
language's own means (*shining stone*). Invented at home: own means. When an institution is lost for generations its words are forgotten, or slide (*king* > *chief*) along `drift`.

**Replacement.** `keep` is the chance to survive a thousand years. Hazards are raised by taboo, by homophony with a word of the same class and a near field, by having become too short (two sounds) or very
long, by contact. Precompute hazards per concept and draw the number of events per lect and epoch; do not loop over the lexicon with a random number each. The new word comes from: a word of near meaning along `drift` (the commonest road; it may keep its old
meaning beside the new one, or leave a gap that has to be filled in turn), a compound or derivation with the language's living patterns (`attach` for the affix shape, compound order after `typ.gen`), a loan, an archaic
word revived (rare), an expressive coinage (rare: under 5 per cent of all words), for function words the `word` paths of `GRAM_PATHS`. The old word becomes archaic (it stays understood for some
centuries and is what poets and priests use), narrows to a neighbouring meaning, or is lost.
Long words are clipped, compounds that have become opaque are words like any other.

**Loans.** For every contact and epoch a number of words by kind, intensity and prestige: ruling peoples give rule, law, war, crafts, luxury, fine food; ruled ones give plants, food, farming, land and kin terms of
endearment; trade gives goods (`topics`), measures, vessels; faith gives its own. Numerals and basic verbs only under the heaviest contact. A loan enters in the donor's citation form of that year, goes through `adapt` with the phonotactics *learned from the borrower's words of
that century* (cache `learn` per lect and century, on a sample), gets a `cls`, and from then on follows the borrower's laws: early and late loans from the same source must be tellable apart by which laws they underwent. Sometimes a calque
instead. Loans of loans happen by themselves. A shift leaves a few dozen words of the substrate for the land, its plants and food, and nearly all of its place names.

Targets, seeds a to d, year 5000: two daughters that parted 1000 years ago share about 74 per cent of `CORE`, after 3000 years 35 to 45, after 5000 years 15 to 25; loans in CORE under 8 per cent, in
the vocabulary of rule, trade and craft 15 to 50; words 4 to 6.5 sounds long on average; homophones under 4 per cent; lexicon of an urban people 950 to 1350 concepts; expressive coinages under 5 per cent.

## 5. Grammar

Once a century per lect call `developGrammar` with the closest contacts and the share of adult learners (after shifts, in conquering peoples), record the steps as innovations (making the affix lexeme when `bound` is given), apply them with
`applyGrammarChange`. The `Speech` you hand over must be the living state itself in the driver and the replayed state in queries. `memo` is copied to daughters (shallow).

## 6. Names

`name(ref, lect, year)`. A name is a word that was made once, in the language of `seed.by` in `seed.year`, and has aged since.

- *Making*: `describe` and `epithet`: the words of that lect in that year, in the order its grammar puts them, fused into one word (drop repeated sounds at the joint, clip monsters over four or five syllables); `after`: the name
  plus a worn generic (*town*, *fort*); `transfer`: *new* + name; `theophoric`: god + verb or adjective, in the order of a short sentence of that language; `namesake`, `inherited`: the form the name had then for those speakers;
  `opaque`: `coin`, with a taste of its own. Cycles between names cannot occur if every reference is resolved at the year of the coinage, but guard against them.
- *Ageing at home*: for speakers of the same line of descent: `evolve` from the coinage to the year.
- *Passing on*: a town that comes to be inhabited by another people keeps its name, adapted to the new language in the year of the change, and ages with that one from then on (`Settlement.people`). Gods carried
  by a cult likewise. That is how a map gets layers.
- *Abroad*: other peoples use an exonym: the local form of the time when they first had to do with it (contact, trade route, war; else when the two peoples first became neighbours of neighbours), adapted, aged in their own language, and renewed now and
  then when contact is close (decide the renewals by hashing, not by a global stream). Peoples are often known abroad by what their neighbours called them.
- `meaning` tells whether today's speakers can still hear the words in it: compare the name with what would be built from today's words.

Names must be cheap: 12 000 things, asked for in any lect and year; cache per lect.

## 7. Questions

- `etymology(lexeme, lect, year)`: the story of a word: how it was made, each law that changed it (skip those that did not), each change of meaning, for a loan the donor's story in short, for a compound the parts as they were then.
- `laws`, `distance` (share of CORE without a common lexeme; cheap, cached), `lectOf`.
- For the interface you will want helpers: words of a lect by field; cognates of a word across the living lects; descendants of a root (doublets!); who borrowed this word from us.

## 8. Commands

- `family [--seed x] [--family n]`: the tree with years, places, number of laws and loans, fate; ten sample words across the daughters in one table.
- `tongue --lect n --year y`: name, relatives, sounds in a table, the last laws, 100 words by field with etymology in short (`cloth: ˈtamsi, "woven" < tam "weave" 3120`), names of towns and kings, stress and grammar in a few lines.
- `word <concept> [--lect --year]`: the word in every lect alive then, grouped by cognate set, with loans marked; with `--lect`: the full etymology.

## 9. Judging it

Read them as a historical linguist would: three families, five words through six thousand years, one loan and its travels, one town's name through three peoples. Things that must be true: cognates look related by rule and not by
chance; doublets exist; a family of 4000 years looks like Indo-European, one of 800 like Slavic; loans betray their age; a dictionary page is not full of absurd compounds and not free of charming ones (*butterfly* < *soul* + *leaf*). Write down the
best finds in the notes, with the commands that show them.
