# Notes on the interface of the expedition

`src/ui/expedition/`, the engine in `src/worker/play.worker.ts`, the drawing of sections and hills in `src/view/section/`.

    npm run cli -- stages            once, writes out/dev/<seed>.world and .table: the browser then opens a game in some ten seconds
    npx vite --port 5199             http://localhost:5199/#/dig/a/mound/10
    node tools/browser/play.mjs --years 3 --shots out/tmp/play     plays by clicking, prints times and every complaint of the page

While others change texts, ruins or the engine, prepared worlds and saved games go stale within the hour. Then copy the whole tree
(`src tools demo` and the files at the top, `node_modules` as a link) to `out/tmp/<yours>/tree`, make stages, a whole game and its stops
there, lay only `src/ui src/view src/worker src/voice` over it when they change, build with `--mode development --outDir out/site`, and
serve the copy statically. A second build goes to another `outDir` while a browser still plays in the first.

## Files

| file | what |
|---|---|
| `src/worker/play/protocol.ts` | every message between page and engine |
| `src/worker/play.worker.ts` | makes or fetches world and table, replays the saved game, answers wishes, saves after every action, prepares pieces when idle |
| `src/worker/play/{games,changes,sight,standing}.ts` | games in IndexedDB (three to a world); the view as differences; what a view lacks (holes in the trench walls, places on the globe); "Third summer, week 4 of 12" |
| `play.ts` | the page's end: signals `view`, `news`, `lastWeek`, `cuts`, `places`; `act(action)`, `wish(what)`, `lookAtDesk()`, `overnight(on)` |
| `frame.tsx`, `turning.ts` | the line above, the step forward, the page between two seasons and its sentences |
| `opening.tsx`, `morning.tsx`, `questions.tsx` | prologue, the first morning, the seven questions |
| `teams.tsx`, `photograph.tsx`, `words.tsx` | the notes of the week; small photographs and the lamp; names, numbers and sentences |
| `country/{index,map,card}.tsx` | the globe brought close with hills, names, flags and roads over it; the list; a mound with its plan and the order |
| `mound/index.tsx` | the sheet of a mound: which square, which line |
| `mound/plan.tsx`, `mound/order.tsx` | plan: hachured hill, net, sketched walls, dug squares, teams, line of the section; the order to a team |
| `mound/section.tsx` | the section: canvas for the ink, SVG for everything written or pointed at |
| `mound/layers.tsx` | list of layers, one layer with its contexts, relinking |
| `mound/{line,marks,strata,state,hand}.ts` | from the view to a scene; where numerals go; layers from the top down; what the hand is on; wheel and two fingers |
| `mound/start.ts` | what an order says before anybody has changed it: square, how, how deep |
| `voice.tsx` | the hearing mark for names: the old voice as long as there is one |
| `src/view/section/geometry.ts` | layers as curves. Pure, tested |
| `src/view/section/{pen,fills,draw,hill}.ts` | the pen; the conventions of the earths, walls, floors, ash; the sheet; hachures |
| `expedition.css` | the line above, the page between the seasons, and every class that more than one page uses |
| `desk/`, `house/`, `letters/`, `end/` | the other pages: see `ui-desk.md` and `ui-house.md` |

## Decisions

- **An order proposes what somebody would do who has dug for some years**, and says nothing about it. On a mound nobody has walked: a
  walk. While somebody walks there: a sounding at the top. Then whole squares, the one that promises most writing first (`promises` of the
  automatic player, which knows only the view), high ground five metres at a time. Before that the hand lay on the summit with a
  sounding, and whoever pressed Send three times and let the summer pass had one legible piece in autumn; now it is more than a hundred.
- In the list of mounds stand their profiles, all to one scale, and as small raised numbers the questions that name them: that is all
  the advice there is where to begin. A mound where something scratched lay about has a scratched mark.
- **The section adds nothing.** Every line comes from a context of the view, a cut in the wall of a trench (`sight.ts`, only as deep as
  dug) or the relief. Between two squares only linked layers run through; one that is missing wedges out; what nobody linked ends at a
  joint. Walls within a layer are conventional signs for the kind of building (`shows`), at the same place in every layer of a square;
  they are not measured and say so by their regularity.
- **Layers never cross** because every edge is the surface less a sum of thicknesses that are never negative.
- The pen wavers by one bend of the whole sheet, so that lines which touch still touch. It depends on the place on the paper only.
- Ink is drawn once and moved as a picture while the hand drags or zooms; 130 ms after the hand rests it is drawn again.
- The week goes down as an animation of a white cover over the finished drawing: 1.3 s, not with `prefers-reduced-motion`.
- The address holds mound, line and square (`?line=r34&square=2311`); changing them does not add to the history.
- Numerals stand in the layer, else in the margin from the grass down. Between two squares side by side they stand only where the earth
  between them is wide enough; a layer without a numeral still answers to the pointer and stands in the list.
- Hills on the map are some seventy times too large, in true proportion to each other, moved apart where they would cover each other, with
  a thin line back to the true place.

## What somebody who knows nothing stumbles over

Two years were played with that question. What came of it, so that it is not undone by accident:

- **The step forward says what it costs.** In winter the step reads "Let the winter pass" and is quiet as long as there are evenings
  left; it is "Wait for the spring" when there are none, or when somebody has learnt that nobody opens. "Hand in the answers" is there only when every
  question has been answered: before, the button that had been "go on" for ten years ended the game on the first question. In autumn the line
  above shows team-weeks only while some are left, for the student is paid from them.
- **Letters are noticed.** The page before the summer has two ways on, "Read the letters" first and "Unfold the map" beside it. The mark at
  *Letters* stays until the page was opened (`visit` asks for the page when the effect runs, not when it was drawn), and in the pile unread
  letters are marked. The Institute's lies on top, because it says what the money is for.
- **What a thing is for stands where it is done**, in one sentence: the sheets of the desk beside the texts of the first autumn, printing over the kinds of
  paper, the drawn lines on the first of the seven sheets.
- **One word for one thing.** "Untouched ground" and not "the ground"; the height of a mound is its top from the relief (`peak` in `mound/start.ts`),
  everywhere; "beside the house" and not "0 km"; wares with one title are put together (`commonest` in `country/card.tsx`).
- In the card of a mound the plan and the order come first, what a day of walking showed after them: the order is what one came for.
- "To the mound" leads to the square that was dug last, or to the one that was pointed at.
- The first week of the first two summers says that the way takes no time then: otherwise nobody notices that it does later.

## For whoever writes the other pages

- `view.contexts` and `view.pieces` are indexed by id. `view.layers` is not: struck-off layers are missing. Use `layerOf(v, id)`.
- `lastWeek` holds the reports of the last week while new orders are given; after a reload it is empty (reports are news, not view).
- **Style sheets are global, and in the built page all of them are there at once**; the development server has only those of the pages
  visited so far, so a clash never shows in its pictures. Therefore the sheet of a page (`expedition/<page>/*.css`) may only have selectors with
  at least one class that no component of another folder uses. What several pages share stands in `expedition.css`. `test/ui-styles.test.ts`
  reads sheets and components and names whatever breaks this. The order is fixed in `expedition/index.tsx`: the four sheets of `src/ui` first,
  then `expedition.css`, then the pages. (`src/ui/main.tsx` imports its sheets after `app.tsx`; moved to its top, the order would be right by itself.)
- The student's `try` and what the rival works out are nights of five runs (`src/desk/reader.ts`). `overnight()` in `play.ts` starts up to five workers
  (`src/worker/night.worker.ts`), gives each a line to the engine and lets them go in the morning: 10 to 25 s, and the engine answers meanwhile. The night is about
  the desk as it lay when it was asked for. If another game is opened before it is over, nothing comes of it.
- The contract lacks holes in the trench walls (cuts) and places on the globe; `src/worker/play/sight.ts` works them out from the world for
  what has been dug. If `types.ts` gets them, `sight.ts` can go.

## Found on the way, not mine to mend

- `src/text/say.ts` exports a function called `then`. A module namespace with `then` is a thenable: `await import()` of it never
  settles, and vitest hangs on every test that reaches `src/text` (`test/game.test.ts`, `test/ui-sheets.test.ts`). Renaming it cures both.
- `src/game/layers.ts`, `linkUp`: `order` is taken before the loop, but `sweep` puts a new array into `s.order[mound]`. From the second
  new layer on, places are looked up in the old one: `mound.layers` comes out of order, and a layer can be linked above one that lies
  below it in the same square. The page orders layers by itself (`mound/strata.ts`), but the foreman's links and `relink` suffer.
