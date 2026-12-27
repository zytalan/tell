# Notes on src/game

The game made out of the world: a table laid once per seed (`makeTable`), and an `Expedition` over it that plays a list of actions.

    npm run cli -- play --seed a --summary          what lies on the table on the first morning
    npm run cli -- play --seed a --script acts.json  a list of actions, with everything that happens
    npm run cli -- play --seed a --auto --truth      a whole game by the automatic player, year by year, the truth beside it
        --years 4   --quick (no long searches)   --log all (every week)   --save file

## Files

| file | what |
|---|---|
| `types.ts` | the contract: `Action`, `Saved`, `Outcome`, `View`, `DeskView`, `Reveal` |
| `rules.ts` | every number of the balance with its reason |
| `table.ts` | mounds, roads, ruins, questions, speaker: what follows from the seed alone. Truth lives here |
| `state.ts` | the state of a game: plain data, holds references to the truth (finds, strata), never shown as it is |
| `rain.ts` | what a winter opens on the mounds: gullies, where the foreman saw a cloudburst, which pieces lie bare since |
| `dig.ts`, `layers.ts`, `foreman.ts` | summer: a week of the teams, what they see, how the foreman links layers, what he says |
| `evidence.ts`, `cabinet.ts` | from pieces to drawings, from drawings to the sign list; the player's merges, splits and joins on top |
| `autumn.ts`, `winter.ts`, `spring.ts` | the desk and the student; the evenings; print and money |
| `letters.ts` | every letter: the Institute with the foreman's telegram, the family, the teacher, the postmaster, the rival |
| `seriation.ts` | layers in order by their pottery |
| `seen.ts`, `deskview.ts` | the only places where views are made |
| `end.ts` | the only place where the truth is told |
| `auto.ts`, `digger.ts` | the automatic player, and its summers: decides from views alone |

## How it hangs together

- `Expedition.do(action)` copies the state, applies the action, and either refuses with a sentence or keeps the copy. The same
  actions give the same game. A snapshot is kept every 25 actions, for `undo` (desk work only: what is dug is dug).
- The desk's state is the list of operations (`arrive`, `merge`, `split`, `join`, `part`); `Cabinet` works out evidence and sign list
  from it step by step. Sorting runs once per autumn with last year's list as `before`, so type numbers stay.
- Seasons: `summer` (12 × `week`, or `next`), `autumn` (the pieces of the summer are on the desk), `winter` (`evening`), `spring`
  (`publish`, then `next` brings letters and money), … `answers` (`answer`, `aloud`, `close`), `over` (`reveal()`).

## What the interface has to know

- Long work is separate and changes nothing: `study(script)` → `{t:'student', task:'try', script, found}`; `errand(e)` for each of
  `view.errands` → `{t:'post', found}`. Both take seconds.
- `prepare()` draws one piece ahead and says whether there was one: call it in idle time. The first pieces in a script take up to 2 s.
- The first look at `desk` after an autumn has begun sorts the signs (1–3 s).
- `photograph(piece)` is the spec for the tablet renderer.

## Added to the contract after the interface was begun

- `AskedFor` has `{ t: 'book' }`: the school notebook is left, once in a game. In every later winter's first scene `told.book` has what stands in it, as it is
  written there; the words come onto the speaker's cards by themselves, with a note. `leavings.book` has the last pages, and their words come onto cards when the winter is over.
- `AskedFor` has `{ t: 'show', types }`: drawings of up to `MOST_SHOWN` (12, in `src/speaker/types.ts`) signs are laid before the speaker, of each the clearest there is. In the
  scene every line that belongs to a drawing has `sign`, the player's name for it, so that the page can lay the drawing beside it. `told.saw` has one entry for each drawing in the order
  shown: `{ sign, concept?, form? }`, without a concept where they could make nothing of it. The words come onto the speaker's cards with the note "what she took A 17 for".
- `ScriptView.pictures`: the signs that stand beside figures and are pictures of wares, those that do so most first, with what the student's eye takes them for (`sight`).
- `send` takes `then`: up to twelve further squares of the mound that come one after the other, in the same way and as deep. `TeamView.then` has those still to come,
  `TeamReport.squares` all squares of a week in which there were several.
- `TeamView.left`: what is left of a team's week when it was done early. It goes into the next order if that comes before the next week, otherwise it is lost.
- Moving within a mound: half a week for a square, a day for a sounding or a walk, nothing to the square beside the last one (`WITHIN_MOUND`).

- `MoundView.walkedIn`: the year in which somebody last walked it. A mound can be walked again after every winter, so `walked` goes beyond three. What to say in the order: when it was
  walked last, and that the rains of the winters since then may have opened something.
- `ChronicleReveal.plain`: the town in plain English ("Black-Harbour"). Letters have a third voice, `from: 'reader'`; `finish` now brings the last letters as well.

### With the school and the rhymes

- `pair` lays signs of two scripts beside each other. From then on a value written beside one stands beside the other, by whichever hand; of two values that are there already the one in ink
  holds, else that of the first sign. All pairs of one action hold together (a sign may have two fellows where the sorting has parted it); a later action for the same sign and script takes
  their place. `unpair` leaves what is written with both. Two signs of one script are refused: they are put together with `merge`. `DeskView.pairs` has them all.
  Scripts that share five pairs or more are one thing for the Institute: the second hand in print is the same paper again (`sameSheet`).
- `{ t: 'evening', asked: { t: 'again', which } }` is refused until the rhyme has come up. `SpeakerView.rhymes` and `DeskView.evidence.rhymes` have each as fully as it was ever heard, and are
  missing until something was. `says` is what the speaker thinks it is; the numbers may belong to a herd, to stitches or to sacks, so do not call them "the sheep" everywhere.
- `Reveal.rhymes`: every relic there was, heard or not (`heard` is missing then): `now` all that is left of it, `was` the same in the first mouth, `way` the sentences from there to here.
- Benches and the box are ordinary things of a layer (`ContextView.things`, `seat` and `box`, with a note). The foreman says once of each room that there are benches, and nothing about what for.
- `ContextView.things` has equal things of a layer put together, and by the state they are in (`TELLING` in `dig.ts`): what still stands in its place, benches and a chest, comes first, lamps and beads
  that somebody lost come last. A page that shows only the first few therefore shows the ones that tell what the room was.

## Worlds

`npm run cli -- worlds --from a --to h` (half a minute to three minutes for a world that was never made). The score is that of the concession
(`src/ruin/concession.ts`): what must be there for the texts to be readable counts most, and since today also `footholds.ts`: how many different words
give themselves away in 80 texts of the best script and still live, that is, numbers beside figures, wares beside pictures, measures, words of the date, titles, names of
mounds. From 0.55 on a world is worth playing.

| seed | score | footholds | mounds, pieces in the ground | winters with a speaker | worth knowing |
|---|---|---|---|---|---|
| j | 0.93 | 19 | 12, 1101 | 5 | letters beside syllables, numbers said beside figures, titles; one mound holds 629 pieces |
| a | 0.90 | 15 | 12, 753 | 4 | two scripts, one of letters |
| c | 0.89 | 31 | 13, 873 | 3 | the easiest to read: 12 names of mounds and 12 wares; writing in every mound |
| l | 0.88 | 22 | 12, 1552 | 4 | the most writing of all |
| f | 0.81 | 16 | 11, 697 | 6 | a long ride, and the speaker lives longest |
| k | 0.79 | 17 | 12, 670 | 3 | a long ride |
| b | 0.76 | 16 | 8, 350 | 5 | nearly all the writing lies in one mound of 135 hectares |
| e, g, d | 0.31, 0.27, 0.23 | 15, 19, 7 | 1, 1, 2 | | the last people live alone: hardly a mound within a thousand kilometres. Not to be offered |
| i, m | 0.10, 0.00 | 0 | | | i has no goods drawn and nothing that is akin, m has nothing to dig |
| h | | | | | the history stage fails (`src/history/peoples.ts`, `count`: a people without an entry) |

What the title page offers stands in `src/game/offered.ts`: f, c, l, a, j, b. k is one of the worlds from which the company table was learnt, and stays out.

### A summer as a player sees it

Year 6 at a, three teams, 28 team-weeks for 36 weeks of work. One team follows a building with thick walls from square to square because the foreman says that it goes on to the north and west: two stones,
nothing, four stelae, a mason's block, clean ground. The second walks the same mound once more, finds nothing on the grass, and goes into that building from the other side: four sherds, then four
pieces of statues, a stela and a strip of lead in one square. The third walks the mound that the telegram named and two that nobody has seen, five weeks for four inscriptions on the rock, and then
helps the others. 25 pieces, nine orders. What one weighs every time: a square that is
nearly sure for three weeks, a walk for one or two that may bring nothing and tells where to dig next year, a sounding for the order of the layers, and the money, which lasts three teams for
nine of the twelve weeks. The numbers in `rules.ts` were left as they are; what was missing was something new to know in later years, and that is the rain.

## The letters

One rule: every number and every name in a letter is so. The Institute says what was entered, by kind, and one thing about it that has not been said before (`REMARKS`: the first strip of
lead, the smallest piece, how many lay on the grass), what the committee made of the papers or of the silence (`SILENT` gets worse year by year), why there is so much money, and
passes on the foreman's telegram with a word about the bill. When the speaker has died the item for tea in the winter account stops. The last letter closes the account and asks for the
answers; it comes after ten years and also after `finish`. The teacher writes once and once more at the end, when the children have grown. Whoever prints a text hears from a postmaster who
cannot read it but has counted its signs and seen which row of them stands in it twice (`twice`): that is true of the text and worth looking at.

## The end

`ChronicleReveal.plain` is the town in plain English, as the questions, the layers and the story call it: mound 6 was Black-Harbour. A layer is told in one sentence (`past` in `end.ts`):
who lived there, one lord after the other, then what befell it and when. Raiders are called by their people; until today the number of their people was looked up among the states, and the reveal named
the wrong ones. `fates` looks for a lost document over the whole concession: one about the same event, or one in which the same person speaks; at a four of seven questions have one now, before it was none.

## The rains

Every winter opens the ground: gullies where a mound is steep, the plough where it is flat, little under trees (`GULLIES` and what follows it in `rules.ts`). A piece whose spot is open down
to its depth lies bare from that summer on, and a walk finds it like one that had always lain on the grass. Nothing is added to what lies in the ground: over nine winters it is 44 pieces at a,
15 at b, 65 at c, against 49, 23 and 59 that lay there at first. One mound in five has a cloudburst, six times the water of the others; the foreman sees that and wires it in spring, inside the
letter of the Institute (`telegram` in `spring.ts`): the names in it are true and are the reason to walk a mound again. Without the rains everything on the grass was found by the second year,
nothing told a player afterwards where to dig, and the last five summers brought two pieces a year.

## The automatic player

One evening of each winter it asks for nothing, and what came up then it asks for again on the next. Where the desk finds that two scripts are one in two hands (`wholeOf`, from 0.8 on) it pairs
their signs that are sure (0.6): 63 at a in the first autumn, 60 of them rightly. A square in which benches have been seen is worth `BY_THE_BENCHES` more until that floor is dug out.

It walks (what lies on the grass shows where to dig: under a scratched stone there are three pieces on average, nine under great walls), makes one sounding on a mound the questions ask about,
opens the squares that promise most for the weeks they take, puts the ones beside them on the same order, goes to another mound when that is worth the road, and walks a mound again when some
winters have gone by or the foreman has named it. What it expects of a square (`USUALLY` in `digger.ts`) is the average over all squares of three worlds, by what shows there, by what lay on the
grass there or next door, and by what came out of the squares beside it that have been dug: beside a square of the same building that had six pieces there are six more, beside an empty one
hardly any. `play(t, { desk: false })` digs only: ten years in ten to fifteen seconds.

Whole games with the desk (`play --seed a --auto --quick --end`, two minutes each):

| world | pieces | year by year | off the grass | from mounds | squares, soundings |
|---|---|---|---|---|---|
| a | 263 | 67 34 20 39 18 25 28 16 11 5 | 72 | 9 of 12 | 102, 4 |
| b | 178 | 37 62 13 11 7 16 11 15 4 2 | 35 | 5 of 8, three of them hold nothing | 156, 9 |
| c | 309 | 37 28 31 68 35 22 32 27 21 8 | 97 | 11 of 13 | 108, 5 |
