# Notes: writing systems

What `src/script` does beyond drawing (for that see glyphs.md), and how the corpus uses it. Contract: `src/script/types.ts`.
Specs: `docs/spec/scripts.md`, `docs/spec/keys.md`.

A sign has no value because we gave it one. It has the value it has because a thing was called something in one language in one
century, and because of what neighbours heard, pupils forgot and schools set right. `Sign.origin` and `SignReading.why` keep that
story, and `script --trace` tells it.

## Where things are

| File | What it does |
| --- | --- |
| `users.ts`, `medium.ts` | who writes in a tradition, when and how much; what the country gives them to write on, and with what |
| `life.ts` | one script from its first year to its last: births, the rebus, schools, reforms, wares, tools, direction |
| `pictures.ts` | which things are drawn first; compounds and marks; class signs |
| `goods.ts` | pictures of what is counted, and how the offices use them |
| `numerals.ts` | figures, and the sign for a total |
| `rebus.ts` | sounds from the words for pictures; signs with a mark added for sounds that have none |
| `borrow.ts`, `letters.ts` | what a borrower makes of his neighbours' signs: words, syllables, or only their names |
| `draft.ts`, `sounds.ts` | the script while it is being made; what a language needs to be written |
| `values.ts` | what a sign says to people who are not those who keep the script, or who live later |
| `row.ts` | the row of signs that children learn: its order, how it is handed on, how it is written down with slips |
| `spell.ts`, `write.ts` | the cheapest path from sounds to signs; the school that knows how words are spelled; slips; entries |
| `shapes.ts`, `layout.ts` | how the signs look in a year; where they stand on the object |
| `../text/corpus.ts` | hands words to the scribe: which script, which hand, which office, what is counted |
| `../text/counted.ts` | finds the words of "two jars of oil" in a line, so that the clerk knows what to draw |
| `../text/keys.ts` | counts what a decipherer has to hold on to |

## How a script lives (`life.ts`)

1. **Birth.** Where nobody near writes: figures as strokes in the bundles by which the people count, a mark for the sum, then
   pictures of what the storehouse or the temple needs, best known things first (`proto`). Otherwise something is taken over from the
   parent, and what depends on what the parent is, on how often the borrowers' syllables are closed and on what the script is for.
   The sheet has its say too: on a leaf the vowels tend to become marks around the letters.
2. **The first sounds** (`wakeUp`). A name or an ending has to be written and somebody uses the picture of a thing for the sound of its
   word. A word of one syllable that fits as a whole is cheapest, the first syllable of a longer one costs more, and so do signs that are hard to
   draw or little known. Class signs come up now.
3. **Schools** (`grow`, `fix`). A spelling is fixed in one year for one lect, and words go on changing under it. It is set right by a decree,
   when a new people arrives with its own speech, or when it is so old (480 to 1100 years) that nobody can learn it any more. If the
   lect is the main user, the sign list is gone through as well (`renew`): readings end and begin with the cause `shifted`, signs that
   say what another says are dropped, sounds that have come up get a sign.
4. **Wares** (`restock`). Every 120 years somebody looks whether people have words for wares that have no picture yet: horses, iron, coins.
5. **Tool and direction** change with the stuff. If two stuffs are in use for centuries the script has two hands that part ways.

**Borrowing.** The lenders' signs are heard with native ears (`heard`), word signs are read in the borrowers' own language. From word
signs people take everything, or a syllabary, or only two dozen pictures which they call by their own names: the sign says what the
name begins with. When such a list is learnt by the next people the names go with it, bent to other mouths, and where a name has
lost its first consonant the letter says a vowel. Whoever only saw that writing is possible (`stimulated`) thinks up a list; it may
start from remembered shapes, but not from pictures of wares.

**What a sign says to whom** (`values.ts`). `Sign.readings` are in the sounds of the keepers. To everybody else, and to later people, a sign says what
the stretches it used to write have become in most of the common words. This is a vote over the lexicon, not a rule of sound change.

**Spelling** (`spell.ts`). Every sign covers a stretch of the word. Wrong sounds cost by their distance in the mouth, sounds left out cost
by the habits of the script (`SpellingHabits`), each sign costs a little. r, its tap and its glide are the same to the table of distances; where a
people has two of them and a letter for each, the letters are kept apart (`TWINS`). The cheapest path wins. So the peculiarities of a spelling, such as
consonants left out or vowels that are not read, follow from the habits, three prices and the sign list; there is no table of rules.

**Writing** (`write.ts`). A trained scribe writes the word as it was when the spelling was fixed (`soundsOf`). A word younger than the
spelling is written with the signs as they were said when it came up. The less training, the more words are written as they sound
today, and what differs from the school is marked `by-ear`: that is the pupil who gives the dead spelling away. Slips of the hand come after that
and are marked as well (`SignToken.slip`). A sign that is not there cannot be marked, so its neighbour in the word says `left-out`.
Figures, marks and pictures of wares are spared, so that an account can be checked.

## The row of signs (`row.ts`)

`Script.order` is the order in which the signs are learnt. At first that is the order in which they came into use, best known things first.

- **The song.** 35 to 130 years after a script writes its first sounds its teachers may think of a better one (`Chronicle.schools` in `life.ts`,
  `teach` in `row.ts`): lines of one consonant with the vowels always in the same order, ka ki ku ke. The order of the vowels and of the lines
  is that in which the signs stood in the old list, so it looks arbitrary and is not. Second signs for one syllable come last. Seven traditions in ten do
  that (`SINGS`), the others go on in the old order; letters without vowels have nothing to sing.
- `Script.schools` keeps `from`, the lines (`rows`) and the list as it was `before`. From `from` on `order` is: the lines, then word signs by subject, then
  the rest. Whoever needs the order of a year asks `orderIn(script, year)`.
- **Inherited.** A daughter script takes over its mother's order sign for sign, a syllabary the lines as well; what is new stands at the end. So the order of
  the consonants in an alphabet is a fossil of the first list or of the song, and two scripts whose rows run alike are relatives. Where letters count as figures they
  count in this order.
- **It grows old.** The lines are fixed in the year `from`. When t before i becomes č the row says ta či tu te and nobody rearranges it: that is evidence for the sound
  change, and the player can read it off the row.

Three questions for everybody else, all in `Scripts`: `row(script, lect, year)` gives the signs of that year line by line, with what each is written for (`reads`) and what
is said for it (`says`: its name, where signs have names, as time has worn it); a vowel mark is shown on the first letter (`on`). `words(script, lect, year)` gives word signs
by subject. `recite(script, lect, year, scribe, what)` writes a stretch of the row as this hand would write it: `Recited` with the signs, what is said, and what
went wrong (`missed`, `again`, slips `left-out`, `swapped`, `doubled`, `lookalike`). After a slip a child begins again one time in three.

`WriteOptions.lesson` is for lists in school: a number is written in words and as a figure, a ware as word, picture, picture of the measure and figure, and a word sign always
with its sounds behind it.

## Pictures of wares (`goods.ts`)

This is what made Linear B readable: a cow between the word and the two strokes tells the word.

- **What it is.** Reading `{ t: 'goods', concept }`, not read aloud. In syllabaries, consonant scripts, alphabets and abugidas it is a list of
  its own of 21 to 40 signs. Where words have signs (`proto`, `logosyllabic`) the sign for the word does the same work. The token
  still says `goods` when it stands beside a figure and `word` when it stands for the word in a line.
- **Which wares.** `WARES` and `MEASURES` hold what stands before figures in the accounts of this world and how often. Weights go up for
  what passes through the town and for the bread corn of the country (`stapleAt`, shared with the text stage). No word, no picture.
  Accounts give 34 to 45 pictures, letters 30 to 42, temples 20 to 30. Things that cannot be drawn (a piece, a load) are spelled.
- **How they travel.** With the figures. Who takes over the lenders' figures takes their pictures of wares; who has figures of his own
  invention draws his own, having seen that others do. In a word script a sign that came along for its sound or for another word
  shows its thing as well, and what it was known for stays its first meaning.
- **Wares that share a drawing.** Corn is corn, and one ear may do for wheat and barley. Copper, tin and gold are all ingots, so they get
  different marks: a stroke, a dot, doubled, turned. A jar as a measure and a jar of oil are never the same sign.
- **They stay pictures.** Everybody who draws one knows what it shows. They wear at a quarter of the pace of other signs, and a form that
  no longer shows the thing is refused (`PICTURED` in `wear.ts`, see glyphs.md). When a tool is changed and the old
  drawing does not come out, the thing itself is looked at. They have a list of their own even where the word sign exists, so in
  word scripts the same sign has a quick form in the line and a careful one beside the figure.
- **On clay** words are pressed with the reed and pictures drawn with its point (`picturesWith`). A cow does not come out in wedges.

**Who writes what** (`entryOf`). A new state begins with word, picture and figure, as it was taught. Sooner or later an office saves itself one of the two and
stays with that: big towns first, and in old traditions many schools teach the short way at once. Which of the two goes is a matter of the tradition and
of the room. Careful hands keep both. In word scripts the picture is the word, and the longer sounds have been written the more offices spell the word
beside it (32 % at first, up to 62 %, more in small towns). 65 % of traditions write measures by the sign alone.
The sum has a sign, a word, or both (`totalOf`), by tradition and a little by office.

**Deeds.** Where there are law courts, that is in every state that is more than a chiefdom, the numbers of contracts and treaties are said in words, with the
figure after them. This is because somebody may want to alter a figure, not because we need it. It gives the numerals away.

**Place beside the date.** A king with one town need not say where a text was written. If he has more, deeds name the place always and
accounts by custom (first, last, or not at all). Before this a contract named its own town in 2 % of cases, now in 90 %.

## Finds

One sign from a picture to a letter, through four scripts of seed a: `script --seed a --trace 1327`

| Year | Script | Sign | Says |
| --- | --- | --- | --- |
| 3475 | 2 | 711 | picture of a fish; from 3756 či, because the word for fish begins čiɾ |
| 3850 | 3, a syllabary | 836 | či, from 4490 ši: the sounds had moved and the school set it right |
| 3925 | 4, consonants | 958 | č |
| 4350 | 7 | 1327 | ǰ, a sound that had no letter and stood next to č |

In the same way 1328 is water: te, then t, then dz. 1326 is a hand: ḳu, ḳ, g. 1313 is the moon: si, then š.

A word spelled as it was said six hundred years before: the contract by which Hand-of-Kesopo adopts Spotted (year 4459, spelling of 3850),
`doc --seed a --town 52 --genre contract --year 4459`. (The number of a document changes whenever a chapter writes more or fewer of them. Town, genre and year stay.)

| | was said | is said | the school writes | the pupil writes |
| --- | --- | --- | --- | --- |
| father | teč | teš | te-či | te-iš |
| oil | tičic | tišis | ṫi-či-ič | ti-ši-iš |

č had become š there around 4270, two hundred years before. Whoever has both spellings knows that the sign či is pronounced ši, and that it was
not always so.

Others:

- `script --seed a --id 3`: the pictures of wares at three dates, and how far each is from its first drawing.
- `doc --seed a --town 29 --genre receipt --year 5000 --key`: the receipt for cows, now with its cow.
- `doc --seed a --town 47 --genre receipt --year 4013`: "In Mouth-Well, year 1414, day 4 of Ten-Month", rice by the measure, and the sign for the total.
- `doc --seed a --town 13 --genre contract --year 3953`: a deed in a consonant script that says "seven" and writes 7.
- `doc --seed c --town 12 --genre receipt --year 5500`: seed lent to farmers, pen on skin, letters as figures by 18.
- `doc --seed a --town 26 --genre school --year 3984`: among the exercises the letters of one script, each beside its fellow in the other, like the tablet of Ugarit.
- `doc --seed a --town 107 --genre school --year 3561`: a school before anybody wrote sounds; its row is a row of pictures.

## What a decipherer has (`keys`)

`keys --seed a [--town 29] [--km 600] [--most 1500]` counts it over the texts of a town, of a country or of the world. `countKeys` in
`src/text/keys.ts` is pure code over documents. **It knows the truth**: it is for commands and for the choice of a good place to dig, never for the desk.
Measured on 1200 texts of the whole world for each seed:

| | a | b | c |
| --- | --- | --- | --- |
| **A ware is drawn**: receipts | 87 % | 86 % | 95 % |
| labels | 93 % | 85 % | 96 % |
| contracts | 77 % | 86 % | 81 % |
| ration lists | 64 % | 67 % | 77 % |
| inventories | 63 % | 77 % | 95 % |
| merchants' letters | 57 % | 64 % | 63 % |
| **The text names its own town**: contracts | 92 % | 93 % | 90 % |
| receipts | 53 % | 60 % | 65 % |
| ration lists | 41 % | 49 % | 57 % |
| letters of kings | 29 % | 46 % | 43 % |
| all texts of the script most used | 29 % | 34 % | 38 % |
| its name has a class sign, in scripts with word signs | 100 % | 84 to 100 % | 63 to 100 %, in one script never |
| its name stands beside "king", in scripts with more than 20 texts | 0 to 21 % | 17 to 43 % | 0 to 43 % |
| **Numbers of deeds said in words**, where there are courts | 95 to 100 % | 96 to 100 % | 100 % |
| **Two spellings**: words in copies of one text, main script | 8 % | 11 % | 13 % |
| words met more than once, main script | 39 % | 39 % | 43 % |
| **Bilinguals and copies**, whole world | 1097 and 1666 of 57610 | 1407 and 3266 of 87426 | 843 and 2290 of 75631 |

Before this work receipts of seed a never named their town, contracts did in 2 % of cases and all texts of its main script in 5 %. No number was said
in words. In seed b, where most is written in word signs, only 36 % of the contracts had a picture: those scripts lacked signs for common wares and measures.

Letters beside older signs, as at Ugarit, are common enough: the same names stand in the texts of both scripts of a country, and some signs are of one origin and still begin with the
same sound. Counted in the samples (names in both, signs of one origin, those that begin alike):

| Seed | Scripts | Names | Of one origin | Begin alike |
| --- | --- | --- | --- | --- |
| a | 3 syllabary, 4 consonants | 11 | 19 | 16 |
| a | 3 syllabary, 5 word signs | 41 | 54 | 33 |
| a | 3 syllabary, 9 abugida | 18 | 3 | 0 |
| b | 5 word signs, 6 syllabary | 41 | 44 | 35 |
| b | 1 word signs, 2 consonants | 9 | 8 | 0 |
| c | 0 word signs, 8 consonants | 40 | 10 | 1 |

## Pictures that stay pictures

Compared by the eye that the student has (`looksLike` in `src/desk/eye.ts`), over all scripts of the three seeds, the right thing comes first for 74 to 97 % of the wares drawn with the
point on clay, 82 to 89 % with pen and brush, 65 to 83 % with the chisel and 57 to 79 % with the leaf stylus. The `distance` to the first drawing has a
median of 0.03 to 0.22: 0.19 in script 3 of seed a after 2260 years. The worst jar is at 0.49.

Sizes of the sign lists over three seeds: proto 114 to 183, logosyllabic 187 to 349, syllabary 44 to 69, abugida 29, consonants 14 to 21.

## Checks

    npx vitest run test/script.test.ts           sizes, pedigrees, the row, there and back, old spelling, slips, wares, sums, locality
    npm run cli -- script --seed a               all scripts of a world, and who took what from whom
    npm run cli -- script --seed a --id 3        one script: signs, wares at three dates, figures
    npm run cli -- script --seed a --trace 1327  the pedigree of one sign
    npm run cli -- doc --seed a --town 52 --genre contract --year 4459
                                                 a document in signs, with transcription, school and pupil
    npm run cli -- keys --seed a --town 29       what can be held on to in one town

The first run after a change in `src/script` rebuilds the caches of three seeds and takes 40 s, later ones about 12.

## To know when changing something

- A new `Reading` must be handled in `src/game/end.ts` (`truthOf`), `src/worker/queries/writing.ts`, `tools/scripts.ts` and `keys.ts`.
- `setLines` needs `pictures: picturesWith(tool)` from whoever shows clay, and each `Placed` sign says with which tool it was made. Without it
  wares are pressed as wedges and nobody can know them. The commands do it.
- `Script.order` changes its meaning in the year in which the schools begin: before that take `orderIn`.
- `lookalike` slips need the drawn signs of a script and century (`Shapes.alike`), which takes one or two seconds the first time.
- Draw from `draft.rng.fork(...)` by name. A new draw in the middle of a stream would change all scripts after it.
- `Draft.close` drops readings that began and ended in one year; they come up when a sign list is made and set right at once.
- Scripts are drawn only when somebody asks (`Shapes`), up to the year he asks for.

Numbers to turn: `WARES`, `MANY`, `entryOf`, `measuresBySign` in `goods.ts`; `WRONG`, `SIGN`, `TOO_WRONG` in `spell.ts`; the patience of schools in `life.ts` (`grow`);
`PICTURED` in `wear.ts`; `SINGS`, `BREATH` and the rate of slips in `row.ts`.

## Weak points

- Pictures made with the leaf stylus are the hardest to know: all its lines are curved, and it has room for the fewest of them.
- A word that is met more than once is met in more than one spelling in some 40 % of cases. That is much; I have not taken apart how much of it is
  pupils, how much older and newer schools side by side, and how much word signs beside spelled words.
- Bilinguals are 1 to 2 % of all texts. A country may have none.
- Words for pieces and loads, and wares beyond the quota of a tradition, are only spelled.
- Signs that a script took from a neighbour for its wares are not dropped again when nobody trades in them any more.
