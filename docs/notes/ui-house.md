# Notes: house, letters, answers, the end

Order: `docs/spec/ui-house.md`. This file says what stands where, why, and what is missing.

## Working with it

- Prepared games: `npm run cli -- stages --seeds a` (world and table), then `npm run cli -- play --resume <game.json> --stops out/dev/a`
  writes one file for every season: `out/dev/a-<year>-<season>.json`, `a-answers.json`, `a-over.json`. `a-4-last.json` stands
  before the last evening somebody opens. In the browser (development only): `#/dig/a/house?from=a-2-winter`. The game is then kept
  like any other, and the address loses `from`.
- The dev server reloads the page whenever anybody saves a file. For long scenes build a copy:
  `NODE_ENV=development npx vite build --mode development --outDir <somewhere in out/tmp>` and serve that with `/out/dev` beside it.
- Whoever changes the engine changes what the stored steps do. A prepared game that says "steps could not be repeated" must be
  played again.

## The house (`src/ui/expedition/house/`)

| File | What |
| --- | --- |
| `scene.ts` | a scene as rows and breaths, and the clock: how long one reads a line and how long it is quiet before the next. Pure |
| `asking.ts` | what can be asked and how the sentence goes; the list of winters; what was told. Pure |
| `read.ts` | what has been read (browser storage). The engine knows an evening at once, the reader needs a minute |
| `telling.tsx` | the lines as they come; keys, clicks, the voice |
| `choosing.tsx` | the sentence that is completed. `TextsWith` is also the picker for print and for the last text |
| `voice.ts` | the switch, and the voice of the old person made from the portrait (sex, age, slow, some breath) |
| `signs.tsx` | drawn signs, a sheet with lines of them |
| `book.tsx` | the notebook, page by page |
| `aloud.tsx` | a text as it sounds with the values of the notebook |

- **Three voices are told apart by place, not by a name.** The old person on the axis of the column, upright, largest. You: smaller, a
  dash hanging outside. What one sees: indented, italic, dimmer. Screen readers get "You:" and the name, unseen.
- **The clock.** 50 ms a letter and 430 ms a word of the language, at least 420; before a line of the room 1.3 s, after it 1.5 s;
  after a question 0.85 s. An evening takes 60 to 100 s untouched. A press completes the line or brings the next, two presses bring
  all, as Escape does. Without motion (system setting) nothing comes by itself.
- **What is said by heart** (`Row.kind` `rhyme`): a sentence of the scene that is one of the lines in `told.rhymes`. A line for a line,
  upright and largest of all, its beats at equal distances across the column (`--beats` is the longest line of the evening), so that they stand
  under each other like the strokes of a drum. As it is said the beats come one after the other, 415 ms each, which is the pace at which the
  old voice chants them (`onTheBeat`, `chant` in `voice.ts`; `BEAT`, `BREATH`, `beatsOf` in `scene.ts`). Nothing that follows is set
  under it as its meaning: it has none. At the edge of the page it is found again whole (`ByHeart` in `src/ui/expedition/heart.tsx`, also on the desk
  under *Told words* and at the end), and once it has come up "to hear once more ..." stands among the choices. Its name is what they call it
  themselves (`says`), never "the rhyme".
- The rules of `.choosing` and of the dark of the evening stand in `expedition.css`: the last text and the printing use them as well.
- What the choices are called: "what a sign may show" (the old person is shown a drawing and says what they see in it, which is no translation),
  "to hear once more", and wide drawings get the room they need.
- **Nobody says beforehand that nobody will open.** The engine sets `speaker.here` right after the evening before. `learnt(v)` in
  `read.ts` is when the player knows it; everything that shows it (the line above, the page between two seasons) asks that and not
  `here`. The door is the same page with only lines of the room; what is in the box stands where otherwise somebody would talk,
  after 2.6 s of nothing. Nothing sounds there, and the switch of the voice is gone.
- The paper goes dark in 0.9 s when one enters and back when one leaves (`data-dusk` on the root element, `evening` in `settings.ts`).

- On a phone the sentence has one column, its ends under its beginning, also in print (`.or-not`). A sentence that was completed at the end of a long
  list is brought into sight, with "Go in" under it.

## Letters (`letters/`)

- `letters.ts` (pure): head of a letter, the pile, how sure in words. Number and date of the Institute are counted from its letters;
  nothing on a sheet is invented.
- `print.tsx`: the same pattern as the question of an evening. Four kinds of paper as in `Publication`. How sure must be said, there
  is no value to begin with. The order of layers is that of one mound as its pits show it; orders over several mounds are in the
  contract but have no page yet.
- `onTop` and `unread` (`letters.ts`): of what came last the Institute's letter lies on top, then the newest; the rest that has not been read is
  marked. What was read is known only as long as the page lives.
- Over the kinds of paper stands what printing is for: money, more of it with more conviction, and that nobody there can tell yet whether it
  is true.
- The page works off `v.errands` (a colleague who reads the printed text): it must stay mounted for that, or be opened again.

## The seven answers (`end/answers.tsx`, `line.tsx`, `chances.ts`, `last.tsx`)

- `pull(chances, i, to)`: the drawn line gets its length, the others share the rest as they did before (equally if none had anything).
  `hundred()` rounds so that the numbers at the lines always add up to 100. `verdict()` gives the words: no idea, a leaning, one of
  two, rather this than that, hardly a doubt, as good as certain.
- What was drawn is kept in the page and sent when the hand is lifted: the engine may be sorting signs for half a minute (an old game
  opened cold: 41 s for the desk after eight years) and answers after that. Going on without drawing counts as "any of them".
- At the edge: the player's facts that name one of the mounds of the question (by `4/` or by name), others on request; layers, much
  ash, inscribed pieces. Mounds are those named in the question, then those in its answers where somebody dug, three at most.
- The first sheet says how it is done and what counts: how much of the hundred lay on what was so. The answers can be handed in from the line
  above only when all seven are given; from the last text one may hand in with some open, and it says how many and what that means.
- The last text is chosen like a text for the house, longer ones first (`readable(d, 24)`: one word is no farewell), then the paper goes dark
  and there is only the text: a word comes when the one before has been said, a gap lasts half a second, the page goes along with the lines. A
  click, or Escape, brings all of it. The switch of the house does not matter here.

## The end (`end/openings.tsx`, `truth.ts`, `curve.tsx`, `where.tsx`)

- One opening is two pages. Order: all seven in one look, the seven questions, signs, country, story, papers, house, what is left.
  `turns()` leaves out what there is nothing of. The page is in the address (`#/dig/a/end/3`), arrows and page keys turn.
- The line of the answers comes back: grey where it was not so, in the accent where it was, with a mark in the margin. A filled ring
  is what one had, an empty one what one missed; a photograph stands instead if it is a piece, the plan of the mound with the dug
  squares and a ring if it lay where somebody dug.
- The country shows layers in the player's order with the true years. Marked are only layers that cannot have lain there: `misplaced`
  takes out, one after another, the layer that contradicts most others, until none does. Layers that overlap in time never count.
- What is said by heart (`heart.tsx`), one opening for each: at the left today's lines and the old ones, beat under beat, a thread between
  a line and the one it comes from; what was lost or never heard stands in grey. "Hear both" says a line of today in the speaker's
  voice and then its old line in a child's. At the right the way from there to here as a chronicle: `wayDown` in `truth.ts` takes the
  sentences of `RhymeReveal.way` apart by their years. Which place of the old row a beat comes from is worked out by likeness
  (`linesBack`): the contract does not say it, though `src/speaker/rhymes.ts` knows it.
- The papers: at the right what became of texts that would have settled a question, at the left what the writers of the notebooks did not
  hear (`Reveal.recorders`).
- Both sides of a verse stay within their page: the size of the letters comes from how wide the lines are (`--wide` in `heart.tsx`).
- The house: the curve twice, once over all the years, once over one life in steps, where every step is a person. No number stands where the line
  goes: beneath the ground where the line rises from it, and above the highest step it lies over, with a hair down to its own. Under the life the
  sheet in the old signs, now with what it says.
- Years are those of the whole history. The country says so, and in which year the expedition came: before the end nobody has met them.
- Last the two numbers and a link into the Observatory: the town most was dug at, in the middle of the layer that was dug in most
  squares, grass and wind left out; and the way back to the first page, where other worlds are.

## Changed in the engine for these pages

Small, all in `Reveal` or before it; whoever owns the engine may do it better.

- `View.speaker.leavings` is there as soon as nobody is (it came only after the winter): the box is opened on that evening.
- `Reveal.house {born, died?, spoke}` and for it `Speaker.years`, `Numbers.curve`; `languages.spoken` is 1 while they live.
- Witnesses have `piece` (the one in hand) and `lies {square, depth}`; `ChronicleReveal.town` is the settlement, for the link;
  phrases in `ChronicleReveal.layers[].what` are said once.

## Missing in the contract

- `leavings.letter.en` and `.words` are in the view before the end. No page shows them before; they should come with `Reveal`.
- The story does not say whether there is more of it, so "how the story goes on" is always offered.
- An order of layers over several mounds can be printed by the contract, but nothing says which layers of two mounds belong together
  except the player's facts; the page offers one mound at a time.
- `lies.depth` is not drawn yet: a section with the trench beside it would say "0.6 m deeper than you went" better than the plan.
- The answers to letters by `reader` have no writer of their own yet: the engine never sends one.

## Tests

`test/ui-house.test.ts`: rhythm (nothing lost, verses, silences, pressing on), sentences and pronouns, notebook pages, letters, chances,
misplaced layers, plan, curve, address. In the browser: `node tools/browser/play.mjs --years 3` plays to the last page and checks
that the lines of every question are 100 together.
