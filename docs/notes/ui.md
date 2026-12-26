# The browser app

What is built: the worker and its queries, the opening (title and prologue), the globe, the ruler of years, the river of
languages, and the sheets about the world, peoples, towns, states, persons, events, landmarks, languages, words, scripts,
signs and documents. Order: `docs/spec/ui.md`. Not built yet: sheets for gods and wars of their own; search.

## Running it

    npm run cli -- stages --seeds a      # once: writes out/dev/a.world, so that a reload takes seconds
    npx vite --port 5199 --strictPort    # then http://localhost:5199/#/observe/a

The prepared file is fetched only by the development server. Without it (and in the built app) the world is made in the
worker, about a minute, and kept in IndexedDB. In development `window.globe` is the `GlobeView`.

`npm run cli -- plate` writes `src/ui/title-plate.json`, the tablet of the title page: a real document of world `a`, chosen
for few and large signs. Its caption stands under the scale, never on the object. The lamp moves by itself only where the
card draws fast enough; on slow ones the sharp still picture stays.

## Where things are

| | |
|---|---|
| `src/world.ts` | a world that comes into being stage by stage; used by the worker and by Node |
| `src/worker/world.worker.ts` | makes or fetches stages, answers questions between them |
| `src/worker/pack.ts`, `store.ts` | stages as bytes; the last three worlds in IndexedDB, thrown away when the simulation changes (`__BUILD__`) |
| `src/worker/queries/atlas.ts` | what the globe needs: `ground`, `film`, `names`, `routes` |
| `src/worker/queries/teller.ts` | what things are called in a sentence, with the reference that becomes a link |
| `src/worker/queries/events.ts` | every kind of event as a sentence and as a title; `annals` picks what to tell first |
| `src/worker/queries/sheets/` | one file for each kind of sheet; `places.ts`: where a thing is and what sort of thing it is |
| `src/worker/queries/sheets/language.ts`, `word.ts` | languages and words; `grammar.ts` beside the folder answers what takes the whole language: grammar and dictionary |
| `src/worker/queries/descent.ts` | the way of a word as strands that run together: law by law, from lender to borrower, from parts to the whole |
| `src/worker/queries/letters.ts` | which sound of a form answers which sound of the form before |
| `src/worker/queries/rich.ts` | text with references, and the parts a sheet can have |
| `src/ui/client.ts` | `ask`, `useAsk`: questions to the worker, the last 240 answers remembered |
| `src/ui/router.ts` | the address behind the hash; `SHEETS` lists what has a sheet, all else is plain text |
| `src/ui/observatory/` | the page, its state (`state.ts`), ruler (`time.tsx`), key, prologue, and `sheet.tsx`, which draws any sheet |
| `src/ui/parts/` | `Thing`, `Word` and `Words` (links), `Hear` (the voice), `Plate` (an object to turn), `drawings.tsx` (curve, spans, kin, chain), `language.tsx`, `path.tsx` with `weave.ts` (the threads of a word; pure geometry) |
| `src/ui/fonts/` | "Sounds": Gentium Plus 6.2 cut down to phonetic letters and all accents, under another name as its licence asks |
| `src/view/globe/` | the globe; knows nothing of Preact |
| `src/view/tree/` | the river of languages; knows nothing of Preact either. See below |
| `src/worker/queries/tree.ts` | `tree`: every language with its speakers, its script, what it borrowed; `said`: one word in all of them |
| `test/ui-pictures.mjs` | pictures of pages side by side on one sheet: see its head |

## How to add a sheet

1. Write `src/worker/queries/sheets/<kind>.ts`: a function `(t: Teller, id) => SheetModel`. The first sentence says what the
   thing was. Use `rich` with `t.town(id)`, `t.person(id)` and so on, so that everything named becomes a link; never put a
   name into a string by hand.
2. Name it in `sheets/index.ts` and in `SHEETS` of `src/ui/router.ts`. From then on every reference to that kind is a link.
3. A new kind of drawing is a new `Part` in `rich.ts` and a case in `Inside` (`src/ui/observatory/sheet.tsx`).

A question of another shape goes into `src/worker/queries/index.ts` and is asked with `useAsk('name', args)`.

4. What costs more than a tenth of a second is a part of kind `later`: the sheet comes at once, and the part asks its own
   question when it is shown.

## Languages and words

- A language is called after its people. The one a people took up after giving up its own is its "later" one.
- A word is asked about as part of a language (`wordId(lexeme, lect)`): the same word leads another life in the sister tongue.
- Words of the languages are set in the transcription of handbooks (`scholar`) and in italics; phonetic notation (`ipa`) only
  where sounds are the subject: in laws, in the drawing, in the table of relatives.
- `path`: every sound is a thread. The ruler is stretched where much happened. A sound is written only where it changes, the
  whole word where it begins, ends or enters another language. Threads come from aligning the word before and after each law.
- `reflexes` lays relatives under the sounds of the word they go back to by following the same threads backwards.
- Nothing sounds without a click. The voice (`src/voice`) is loaded when the pointer first comes near a mark.
- A word that was borrowed is drawn on the globe as arrows from people to people (`Place.ways`).

## The river of languages

`#/observe/a/river` puts it in the place of the globe; a sheet can lie beside it (`#/observe/a/river/language/44`). `toSheet` in
the router decides which sheets stay there and which lead back to the globe, where their thing can be seen.

- `layout.ts` finds the place of every language in years and units: always the same order from top to bottom, so that nothing
  crosses. Each line would like to be straight (springs), all of them have to fit (isotonic regression), in turns. A line keeps
  the room of its best years for some time, so that one bad count does not shake all the others. Where a family died out early
  its bed stays free for the words that say so.
- `stream.ts` makes curves of it: a daughter comes out of the bank of her mother, an end is a point. `lie(stream, year)` is the
  one truth about where a language lies, for the painter, the hand and the lettering.
- `painter.ts` draws on a canvas. What it draws is in the key at the lower left; before the years 0 and after the last count
  nobody knows how many spoke, so there every language is a hair. Words that were borrowed run from the year by which a quarter
  of them had gone over to the year by which three quarters had. The closer one comes, the lesser currents show.
- `names.ts` and `margin.ts` find places for names; no two of them touch. `view.ts` holds all of it, listens to the hand and
  draws only when something has changed. A second canvas lies above the first for what the hand shows.
- Under the hand: the languages it came from and all that came of it stand out, its word is written along the line wherever it
  changed, and the same word stands at the streams of the others in that year, nearest relatives first.
- The ruler shows the same years in the same places: `stretch` in `state.ts`. `back` is there while only a part is in sight.
- `window.river` is the `RiverView` in development.

## Decisions

- Names are those of the century one looks at, each moved into the lifetime of its thing, and the same within one sheet. Rulers
  of one state with the same name are numbered, as historians do.
- A sheet follows the year of the address, not of the ruler: while the ruler moves, nothing on the paper changes.
- A link to an event sets the map to its year; back brings the old year back.
- Everything told is taken from the history. `causes` come from the event itself; `What came of it` lists the events that
  name it as their cause.
- The globe draws only when something has changed. The engraving (coast, water lines, hachures, rivers) is geometry, cut once
  for the whole globe and again, finer, for the part in view when one comes closer.
- `--ink-3` is darker than in the spec: the value there had a contrast of 3.9 on paper.
