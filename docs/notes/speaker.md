# The last speaker: how it works

Working notes of the authors of `src/speaker`. Keep current. The order is in `docs/spec/speaker.md`, the contract in `src/speaker/types.ts`.

`makeSpeaker(world, seed, around?)` in `index.ts` makes a person. `around` is what only the table of the expedition knows: `sites` (the
mounds of the concession) and `visits` (years of the notebooks); without it the twelve nearest towns are taken.

| File | What it does |
| --- | --- |
| `numbers.ts` | how many spoke the language in which year: head counts of the history up to its end, then a curve down to one |
| `land.ts` | what is around the house: climate, river, sea, mounds, beasts and crops (only what the people has a word for) |
| `life.ts` | the person: family, village, trade, temper, health, end. Everybody who spoke the language when they were born has a death here, one for each step of the curve |
| `own.ts` | the language as they have it: forms, sentences, and per word what one can notice (`Facts`: loan, older word, parts, former meaning, minimal pair), folk etymologies with the truth beside them |
| `story.ts` | `lastStory` in the language and in translation |
| `sentence.ts` | the example sentences about people they know, and what a change does to them |
| `talk.ts` | the machinery: `X` (everything a line may depend on), `Shelf`, `Telling` (a scene in the making), `Memory` (what has been said) |
| `scenes.ts`, `telling.ts`, `reading.ts`, `writing.ts` | the evenings |
| `book.ts`, `pencil.ts` | the school notebook: which words come and in what order, and how somebody spells them who has never seen them written |
| `showing.ts` | drawings laid before them: what they see (`sees`: the student's eye, among the things they have a word for) and what they say about it |
| `rhymes.ts` | what has come down to the last people without their knowing what it is: `relicsOf(world)`, the same for every person of a world |
| `way.ts` | the way of it in plain English, `wayOf(world, relic)`, for the reveal and the Observatory |
| `rhyming.ts` | how it comes up in an evening, and how it is said slowly when one asks again |
| `after.ts` | the scene when somebody else opens, the box, the last pages, the sheet in the old signs |
| `lines/` | everything written by hand |

**Lines.** A line is a string; `~ ` in front makes it `room`, `> ` makes it `you`, otherwise the speaker says it. `x.w('goat')` puts the word in. A shelf holds lines, lists
of lines that belong together, or functions of `X` that return one of these or nothing when the line would not be true. `dry(...)`, `sly(...)` and so on mark what only one temper
would say. `Telling.draw(name, shelf)` takes the first that fits in this person's own order; nothing is used twice in a game, and no line is said twice.
Rewording a line is harmless, but look first whether `lines/after.ts` asks for a piece of it (`heard('...')`). **A new line on an old shelf changes what is drawn from it**, and with that the words that
were heard and their numbers, to which the actions of a kept game refer. So new lines go on a shelf of their own with a name of its own, hold no `x.w(...)`, and are drawn after the last look at
`t.lines.length`, as `AT_SCHOOL` is at the end of `write`.

**Past.** The contract hands over the evenings that were, not what was said. `Person.after` plays them again (and keeps the result), so a scene depends on `past` and `now` alone.

**The notebook.** `{ t: 'book' }` leaves it. On the first evening of every later winter it comes back: `lines/book.ts` holds some 270 strings of associations
(concept ids, one after the other), and `jot` walks from one to the next, mostly over words that have not been said, with now and then one that had not come
when it was asked for (`fresh`). `Told.book` has them as they stand there (`written`, `margin`); the same words are in `Told.words`, with a note.

**Drawings.** `{ t: 'show', signs }`. `sees` asks `looksLike` (`src/desk/eye.ts`) with the pen and the chisel only, which is as good as all tools and costs 1 ms a drawing. Pictures of
relations and figures are nothing to them (`NOT_THINGS`), and a drawing that stands for an idea is seen as what is drawn (`AS_SEEN`: somebody with the arms up, not a victory). Nobody in
the room knows whether it is right. Measured on 70 pictures of wares, late and worn, over a, b and c: seven in ten are seen as what was meant, and of those said without
hesitating (`clear` 2) nine in ten. `lines/showing.ts` holds what is said, by the thing (`OF`), by its kind and by how much is left of the drawing.

**Lists.** An evening of words goes through the topic with its remarks, some ten words, and then through the rest of it quickly (`LIST` in `scenes.ts`, 26 more; `LISTS` in
`lines/facts.ts` is what is said meanwhile), as one does with a list. `Topic.more` in `src/tongue/concepts/lists.ts` holds what belongs to a topic besides its first words; 1113 concepts
stand in the 36 topics. Of the words that fall inside a sentence or the story `Told.within` has those that can be told apart with their English beside them; the engine writes them down too.
Without these two a tenth of the running words in the ruins were words that anybody had told; with them it is a third to a half.

**The end.** `passing(past, when)` and `leavings(past, when)` take the evening on which one comes: a few days later there are boots before the door, a year later
the notebook and the chair have been moved. The lines in `lines/after.ts` ask what was heard (`heard('jar with the salt')`), how far a thread was told
(`steps('dog')`) and what has been said since the gate (`said`), so that they take up evenings there were; what one would see in any house comes last. The
sheet (`SHEET`) has four stages: what one writes first, what was left open or is new, what is for the reader, and a line after which it stops. A sentence is
only taken if the language has a word for all of it.

**Tests.** `test/speaker.test.ts` plays ten persons over a, b and c (23 s).

**Commands**

    npm run cli -- speaker --seed a                      the portrait
    npm run cli -- speaker --seed a --persons 10         ten of them
    npm run cli -- speaker --seed a --game 1             a whole game of person 1
    npm run cli -- speaker --seed a --evening words:house --person 3 [--year 2] [--truth]
    npm run cli -- speaker --seed a --evening show:0 --truth   twelve pictures of clerks of all centuries, and what they were
    npm run cli -- speaker --seed a --evening book       the notebook is left; in `--game` that is the last evening of the first winter, and signs come in the second

**Rhymes.** `relicsOf(world)` gives up to three `Legacy`, oldest first; 0.2 to 0.6 s for a world, then kept. Nothing in it is drawn where the history gives a reason:
- *The line* is the last people and its mothers (`people(year)`), and `legs` are the stretches in which one language runs through it. `carry` takes forms along: the sound laws
  within a leg (`tongues.evolve`), at a change of language `adapt`, `clip` and `settle` as the names of towns are taken over (`tongue/names.ts`).
- *The row*: from the end of the history backwards in steps of 25 years, the last school whose row the children of the line took up. Schools as `learning` in the texts has them
  (heads, seat, purpose, age of the tradition), of their own towns in full, of the peoples they live beside by three tenths of the contact; chance `n / (n + 1200)` pupils. So shepherds have the row from the
  town children they played with. In five of seven worlds it comes from neighbours. What was sung there is `scripts.row`, line by line, the same that the pupils write on their sherds;
  short lines are run together to a breath of six.
- *The numbers* of a language that was given up: a shift in the line, or an absorbed people of another language. Absorbed peoples of the same stock have the same numbers and leave nothing,
  which is the usual case. Of their own older numbers only those that were replaced differ; for these there is still the thread `count-out`.
- *The phrase at the door*: `Formulary.greet` of the last town of the line in which letters were written.
- Loss by century (`handed`): the last line with 0.007 for each line there is, a middle one 0.02 (until December 2026 it was 0.018 and 0.035, and of 52 to 87 signs 33 to 49 were left after 21 to 27 centuries; now 38 to 74 are, about four of five. Every sign with a sound opens words, and with too few of them no reader got anywhere), two lines swapped 0.05, two beats swapped or one lost 0.05 each. Below eight signs nobody says it any more.
  Every 300 years a stretch of one to three beats that sounds like a word a child knows (`similarity` 0.9) may become the word, and ages with it.

| seed | row: last school, signs then > now | numbers | phrase |
|---|---|---|---|
| j | 5600, script 8 of the neighbours, 28 > 21 letters | 4725, own language given up, 10 > 7 | - |
| a | 6000, script 3 of the neighbours, 61 > 45 | - | 5975, rulers' language, 9 > 6 words |
| c | 5875, script 0 of the neighbours, 70 > 45 | - | 5825, rulers' language, 6 > 5 |
| l | 5775, script 0, own school, 52 > 33 (bare consonants, said with a helping vowel) | - | 5775, own, 7 > 4 |
| f | 5975, script 0, own school, 65 > 42 | 4475, own language given up, 10 > 8 | - |
| k | 5025, script 5 of the neighbours, 71 > 19 | - | - |
| b | 5500, script 1 of the neighbours, 86 > 49 | 5125, of a people that was absorbed, 5 > 5 | 5300, own, 7 > 6 |

In the evenings: on one of `sit` one comes up with 0.55, then 0.8, then surely; on evenings about what it belongs to (`NEAR` in `rhyming.ts`) with 0.3 to 0.6; the phrase at the door
only when one goes. At first two lines and an excuse. `again` says all of it, line by line; the first time one line may be missing (six persons in ten), which has come back the next time.
`Told.rhymes` has what was heard and `says`; `Scene.truth` what it was. `npm run cli -- speaker --seed a --rhymes --truth` prints them.
