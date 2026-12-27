# The browser app

What is built: the worker and its queries, the opening (title and prologue), the globe, the ruler of years, the river of
languages, looking up, and the sheets about the world, peoples, towns, states, persons, gods, wars, events, landmarks,
languages, words, scripts, signs and documents. Order: `docs/spec/ui.md`.

## Running it

    npm run cli -- stages --seeds a      # once: writes out/dev/a.world, so that a reload takes seconds
    npx vite --port 5199 --strictPort    # then http://localhost:5199/#/observe/a

The prepared file is fetched only by the development server. Without it (and in the built app) the world is made in the
worker, about a minute, and kept in IndexedDB. In development `window.globe` is the `GlobeView`.

    npx vite build                                   # the page for the public, in dist/
    node test/ui-built.mjs --pictures out/tmp/x      # whether that runs in a frame that allows nothing (three minutes)
    node test/ui-pictures.mjs --at observe/a/town/170 --widths 1440,390 --paper day,night     # needs the development server

While others change files, the development server may hand out a module twice (one old, one new): two copies of a signal then
do not know of each other, and a page waits for ever. Load it again before looking for a mistake.

`npm run cli -- plate` writes `src/ui/title-plate.json`, the tablet of the title page: a real document of world `a`, chosen
for few and large signs. Its caption stands under the scale, never on the object. The lamp moves by itself only where the
card draws fast enough; on slow ones the sharp still picture stays.

## Where things are

| | |
|---|---|
| `src/world.ts` | a world that comes into being stage by stage; used by the worker and by Node |
| `src/worker/world.worker.ts` | makes or fetches stages, answers questions between them |
| `src/worker/pack.ts`, `store.ts` | stages as bytes; the last three worlds in IndexedDB, thrown away when the simulation changes (`__BUILD__`) |
| `src/worker/crate.ts`, `ready.ts`, `src/ui/ready.ts` | worlds that lie ready beside the page: small, handed to the workers, brought by the page |
| `src/worker/queries/atlas.ts` | what the globe needs: `ground`, `film`, `names`, `routes` |
| `src/worker/queries/teller.ts` | what things are called in a sentence, with the reference that becomes a link |
| `src/worker/queries/events.ts` | every kind of event as a sentence and as a title; `annals` picks what to tell first |
| `src/worker/queries/sheets/` | one file for each kind of sheet; `places.ts`: where a thing is and what sort of thing it is |
| `src/worker/queries/sheets/language.ts`, `word.ts` | languages and words; `grammar.ts` beside the folder answers what takes the whole language: grammar and dictionary |
| `src/worker/queries/descent.ts` | the way of a word as strands that run together: law by law, from lender to borrower, from parts to the whole |
| `src/worker/queries/letters.ts` | which sound of a form answers which sound of the form before |
| `src/worker/queries/writing.ts`, `signs.ts` | what a sign looked like in a year, who wrote with it; the table of signs, the figures, the row |
| `src/worker/queries/papers.ts`, `library.ts` | the texts of a town in a list; every text there is, chapter by chapter, and who speaks of whom |
| `src/worker/queries/voices.ts` | what people wrote about a war, a god, a person, an event: a few sentences out of their own texts; also the door through which everything else comes that has to be read first: `stories`, `mound`, `fateOf`, `gaps` |
| `src/worker/queries/stories.ts` | "Where to begin" on the sheet of the world |
| `src/worker/queries/remains.ts` | what is left: the mound of a town, what a fire kept, what became of a text, the stones with a gap in them |
| `src/worker/queries/sheets/law.ts` | a law of sounds in one language, with the words it went over |
| `src/worker/queries/relics.ts` | the row of signs, the beginning of letters and the numbers as they went once and as they go now |
| `src/worker/queries/find.ts` | the register for looking up: names, words, meanings, titles |
| `src/worker/queries/rich.ts` | text with references, and the parts a sheet can have |
| `src/worker/queries/query.ts` | what a question is, and answers in steps (`patient`) |
| `src/ui/client.ts` | `ask`, `useAsk`: questions to the worker, the last 240 answers remembered |
| `src/ui/router.ts` | the address behind the hash; `SHEETS` lists what has a sheet, all else is plain text |
| `src/ui/title.tsx` | the first page |
| `src/ui/frame.ts` | what a page has to do by itself in a frame without an origin: workers from their text, forms |
| `src/ui/observatory/` | the page, its state (`state.ts`), ruler (`time.tsx`), key, prologue, looking up (`lookup.tsx`), and `sheet.tsx`, which draws any sheet |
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
   question when it is shown. Give it a sentence in `DOING` (`sheet.tsx`): waiting is never without a word.
5. What still takes long then is a `patient` question. It is a generator that yields what it has so far and what it is doing
   now (`{ value, doing }`), or nothing when there is nothing new to show; no step should take longer than a tenth of a
   second. In Node and in tests it runs through at once.

## Who answers

The world lives in two workers. The first makes it (or takes it from the shelf) and answers for the map, the history and the
languages; the second takes up the same world a little later, when the names are on the map (`followSoon`) or somebody asks for
a text, and reads the texts, which takes longer. `READING` in `client.ts` lists the questions that go to the second. Signs,
documents and scripts go there too once it is ready. Without storage the first lends the second its stages.

A worker does patient questions for 24 ms at a time, the newest first, and lets every short question pass between two turns.
Thus a sheet never waits for the voices of the sheet before it. Names of the neighbouring centuries are worked out when
there is nothing else to do.

One thing cannot be divided from here: `plansOf(town)` (`src/text`) plans everything that was ever written in a town in one
piece, 2 to 5 seconds for the three greatest towns of world `a` when it is asked for the first time. The voices of the war
114 wait for it. If it came century by century, they would come one after the other.

## Waiting

Nobody waits without a word. The prologue says what is being made, in the numbers of this world; a page whose code is on its way
says so (`lazy.tsx`), and so do the globe until its plate is cut, the key until the names are there, the sheet, each later part
of it, and the black plate until the object lies on it (`Dark` in `plate.tsx`). What is usually there at once has the class
`soon`: the words come only after a third of a second. `test/ui-pictures.mjs` waits until none of `.prologue`, `.wait`,
`.waiting`, `.coming`, `.late` is left on the page.

## The first page

A game that was begun comes first, then the two ways, then the worlds in one list: those that are offered, up to three opened
before, and a word of one's own, which counts as soon as something is written there. The mark in the margin is that of the list
of layers. The worlds are those of `src/game/offered.ts`. Beginning a game always asks the engine for a new one
(`openGame(seed, undefined, { begin: true })`), which finds the free place; a game from a file goes the same way. Where the
browser keeps nothing the list has only the game that lies on the table, from the signal `game` of the expedition.

## Keys, and narrow pages

- Everything can be reached with the tab key, in the order of reading, and what has the hand has a ring. Whoever opens a sheet
  with the keys has the hand on its title, so that the arrows scroll it; on closing it goes back to the globe or the river.
  With the mouse the hand is not moved, and no ring is shown.
- `/` looks something up, Escape closes, arrows turn the globe, move the river and the year.
- Up to 760 px the page is a column: words, globe, key, links, ruler. The globe lies between the words above and below it
  (`between` in `observatory.tsx` measures them); the key is there where the page is at least twice as high as broad. A sheet is
  a drawer over the lower half.
- On wide pages the globe takes the whole height, unless the links would lie on it; then it begins below them.
- Between 760 and 1300 px the links wrap beside a sheet, and the globe begins below them. On a page that is one column the link
  "About this world" says "Where to begin" until a first sheet has been opened, since the words under the globe have no room there.
- The class of a sheet is `of-<kind>`. The bare names of kinds mean other things in the drawings (`.word`, `.event`).

## Four sheets for all pages

`style.css`, `tongues.css`, `signs.css` and `documents.css` lie under the pages of the expedition too. A rule in them that would also
meet something there has to be about a thing both have in common and that looks alike in both (`ALIKE` in
`test/ui-styles.test.ts`: the plate, the voice, words of a language, small type). Everything else is tied to its place or its
element: `.observatory .under`, `span.heard`, `table.beside`. The test names every rule that strays, in either direction.

## The build for the public

`dist/` is one page, one classic script, one stylesheet and six workers, 7 MB, and asks nobody else for anything. It runs from any
folder and in `<iframe sandbox="allow-scripts">`. There the origin is `null`, and this is refused:

- Modules, fonts and data from files (they are asked for with CORS). So the script is classic (`format: 'iife'`, no
  chunks), the fonts lie in the stylesheet, `import()` is only a way of writing. Everything lies in one folder, since such a
  script finds its workers from the address of the page.
- Workers from files. Each worker's file is wrapped so that a page can load it as a script, where it only leaves its text; a
  worker is then made from a blob (`either` in `vite.config.ts`, `Stand` in `frame.ts`). Whoever writes `new Worker(new URL(...),
  { type: 'module' })` need not know.
- Storage: it throws. Worlds are then made anew in every page, and by the expedition once more, because its worker cannot see
  what the Observatory's has made; games live as long as the page.
- Sending forms, without so much as an event. `frame.ts` tells the form itself.
- Changing the address, perhaps. The page keeps its address in memory (`travel`, `hereNow` in `router.ts`) and only repeats it
  behind the hash; links with `#/` are followed by the page and not by the browser. So never write `location.hash`.
- Printing: the button is missing in any frame.

The names of files carry a fingerprint, the workers' too. `demo/` is served in development only.

### Worlds that travel with the page

    npm run cli -- ready --seeds f,c,l      # stages and table into out/ready/, from out/cache where they are kept there
    READY=f,c,l npx vite build              # and beside the page
    npm run site                            # both for the worlds that the first page offers, into out/site/

A world follows from its word to the byte. So one that was made here is the same as one that would be made there, and nothing
is shown that was not simulated: `test/ready.test.ts` makes a stage and compares every byte. The page opens such a world in
seconds instead of a minute, puts it into the store like one it has made itself, and says on the title which worlds have grown
already.

- `crate.ts` takes a packed stage apart so that it deflates to half of what it would otherwise: whatever stands at the same
  place in things of the same kind lies together, numbers are written as differences, first all their lowest bytes, then all
  the next; which way is best is tried out for every column. The grid is the same in all worlds and is worked out again. `crate`
  opens what it has closed before it hands it out, and what does not come back the same travels as it is.
- The files in `out/ready/` are named after the code that made them (`cratesOf` in `tools/build.ts`: the stages; `text`, `ruin` and
  `speaker/rhymes.ts` for the table, because the country is chosen with an eye to what is still known by heart; `pack.ts` and
  `crate.ts`). A build that finds others stops and says which command to run. When the simulation has changed, the first line
  above makes them again, twenty seconds for a world that is in `out/cache`; it is all there is to do.
- A page may load scripts wherever it lies, but perhaps nothing else. So a crate is cut into scripts of a million letters of
  base64 (`beside` in `vite.config.ts`), which leave their text under their name. `src/ui/ready.ts` loads them by script tags,
  three at a time, and removes tag and text. `__READY__` lists the files; without `READY` it is empty and everything is as before.
- A worker that misses a stage in the store asks the page for it and all later ones (`wants`), and takes them up as they come
  (`brought`), so that the globe need not wait for the languages. Either worker has its own order, which the other does not
  disturb; if both lack the same world they wait for the same pieces. In a closed frame the second worker of the Observatory
  still borrows from the first.
- What cannot be loaded or does not open is made as ever, and the stages after it are taken again if they are there. A piece that
  fails is asked for once more. If nothing at all has come for half a minute (`PATIENCE`) the line is given up.
- The store remembers a world with the first of its stages. A page that is closed on the way has kept what was there, and the
  next visit fetches the rest.

Where the time goes, on four cores that others were using as well: to the first morning 8 to 11 seconds on a first visit and 6 to
11 on a later one (64 if the world is made), to the globe 2 to 4 (71). Fetching and unpacking are one or two of them. The rest is
`makeTable` (`src/game/table.ts`), and of that five or six are the first `ruins.finds(site)`: who carried off what (`loot` in
`src/ruin/fate.ts`) needs the plans of every town. The first morning needs none of it. If the towns fell while the letter is being
read, it would be there in three or four.

What the waiting pages say while a world is only taken up: that it is looked for on the shelf; that it was made beforehand and
how much of it is here, as long as anything is on its way; then `Unpacking the world`, one line for all stages, since each is
over in a tenth of a second or two. The year of the expedition's page runs from the dawn as soon as the languages are here, at
most 2600 years in a second, and never backwards.

## Looking up

One field at the top of the page; `/` opens it from everywhere. The register (`find.ts`) does not exist beforehand: it is
written while somebody looks, and every answer says what is not in it yet. The page asks again until it is complete. Letters
count as one types them, without accents (`fold`); a meaning gives the word in every language that is spoken.

## Gods, wars, voices, rhymes

- A god is one through all peoples that took it over; its names are words, and its sheet shows how they grew apart.
- A war lists how the two sides stood when it began, side by side, what happened, and what led to it as the history has it.
- `voices` reads the texts of the towns that had a part in it, town by town, and quotes the sentences that name it. No quote is
  made for the purpose: each is a link to its document. It says how many towns were looked through, and when nobody wrote.
- The rhyme (`parts/rhyme.tsx`): above, each piece as it was when somebody last knew what it was; below the line, what is said
  in the present; where a piece is lost, the year by which nobody said it any more. Pieces that grew into a word of the last
  language hang on one bracket, with the word beneath. The facts are those of `src/speaker/rhymes.ts`.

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

## Where to begin, laws, and what is left

- `stories.ts` puts the same questions to every world (what do children still say, which word went through most hands, which law left
  most traces, who has most names, what came of one mountain, whose name was cut out, what was written last, which fire kept
  most) and tells the answer in two or three sentences. A world without an answer has one story less. The title leads to the
  sheet where it is told in full; `Ref.part` names a heading on it, and the sheet opens there (`part` in the address, `partOf`).
- A law has an address of its own in every language it reached: the number of the language and its place among the laws of
  that language (`turnsOf`). `through` replays all words over the year of the law and keeps those that came out different.
- `mound` bores at the square in which most lies over the untouched ground, layer by layer, with the thicknesses that `src/ruin`
  has there. So the depth is the height that the sentence above it gives. Floors of one people that lie on each other are one
  row; rows have a weight, and only the weightiest are written out at first, while the column always shows all of them.
- The name by which the last people call a mound is told within 640 km of their home, where an expedition may dig: it is the
  one the speaker says.
- `boring.tsx` draws it: the column is as high as the words beside it need, a layer is never thinner than a line.
- What a story says has to stand on the sheet to which it leads. So the mountain story and the sheet of any event count what
  came of it in the same way (`consequences` in `events.ts`): direct effects at any distance of years, further ones over at most six steps
  and `REACH` years. The sheet shows the ten weightiest, with an open bead for what did not follow directly.
- `gaps` looks for the inscriptions in which one can still see that a name was cut out. A find knows that the name on its stone
  was struck out even if that part of the stone is gone, so the signs of the name have to be on the piece itself. Often there
  is none, and then the sheet says so.
- All of this follows documents through `src/ruin/fate.ts` town by town, up to a second for the greatest, and so always comes
  as a part of kind `later`.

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
