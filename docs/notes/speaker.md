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
| `after.ts` | the scene when somebody else opens, the box, the last pages, the sheet in the old signs |
| `lines/` | everything written by hand |

**Lines.** A line is a string; `~ ` in front makes it `room`, `> ` makes it `you`, otherwise the speaker says it. `x.w('goat')` puts the word in. A shelf holds lines, lists
of lines that belong together, or functions of `X` that return one of these or nothing when the line would not be true. `dry(...)`, `sly(...)` and so on mark what only one temper
would say. `Telling.draw(name, shelf)` takes the first that fits in this person's own order; nothing is used twice in a game, and no line is said twice.

**Past.** The contract hands over the evenings that were, not what was said. `Person.after` plays them again (and keeps the result), so a scene depends on `past` and `now` alone.

**The notebook.** `{ t: 'book' }` leaves it. On the first evening of every later winter it comes back: `lines/book.ts` holds some 270 strings of associations
(concept ids, one after the other), and `jot` walks from one to the next, mostly over words that have not been said, with now and then one that had not come
when it was asked for (`fresh`). `Told.book` has them as they stand there (`written`, `margin`); the same words are in `Told.words`, with a note.

**Drawings.** `{ t: 'show', signs }`. `sees` asks `looksLike` (`src/desk/eye.ts`) with the pen and the chisel only, which is as good as all tools and costs 1 ms a drawing. Pictures of
relations and figures are nothing to them (`NOT_THINGS`), and a drawing that stands for an idea is seen as what is drawn (`AS_SEEN`: somebody with the arms up, not a victory). Nobody in
the room knows whether it is right. Measured on 70 pictures of wares, late and worn, over a, b and c: seven in ten are seen as what was meant, and of those said without
hesitating (`clear` 2) nine in ten. `lines/showing.ts` holds what is said, by the thing (`OF`), by its kind and by how much is left of the drawing.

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
