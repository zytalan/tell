# The browser app

What is built: the worker and its queries, the opening (title and prologue), the globe, the ruler of years, and the sheets
about the world, peoples, towns, states, persons, events and landmarks. Order: `docs/spec/ui.md`. Not built yet: sheets for
languages, words, scripts, signs, documents, gods and wars of their own; the tree, the desk; search.

## Running it

    npm run cli -- stages --seeds a      # once: writes out/dev/a.world, so that a reload takes seconds
    npx vite --port 5199 --strictPort    # then http://localhost:5199/#/observe/a

The prepared file is fetched only by the development server. Without it (and in the built app) the world is made in the
worker, about a minute, and kept in IndexedDB. In development `window.globe` is the `GlobeView`.

`npm run cli -- plate` writes `src/ui/title-plate.json`, the tablet of the title page: a real document of world `a`.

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
| `src/worker/queries/rich.ts` | text with references, and the parts a sheet can have |
| `src/ui/client.ts` | `ask`, `useAsk`: questions to the worker, the last 240 answers remembered |
| `src/ui/router.ts` | the address behind the hash; `SHEETS` lists what has a sheet, all else is plain text |
| `src/ui/observatory/` | the page, its state (`state.ts`), ruler (`time.tsx`), key, prologue, and `sheet.tsx`, which draws any sheet |
| `src/ui/parts/` | `Thing` and `Words` (links), `Plate` (an object to turn), `drawings.tsx` (curve, spans, kin, chain) |
| `src/view/globe/` | the globe; knows nothing of Preact |

## How to add a sheet

1. Write `src/worker/queries/sheets/<kind>.ts`: a function `(t: Teller, id) => SheetModel`. The first sentence says what the
   thing was. Use `rich` with `t.town(id)`, `t.person(id)` and so on, so that everything named becomes a link; never put a
   name into a string by hand.
2. Name it in `sheets/index.ts` and in `SHEETS` of `src/ui/router.ts`. From then on every reference to that kind is a link.
3. A new kind of drawing is a new `Part` in `rich.ts` and a case in `Inside` (`src/ui/observatory/sheet.tsx`).

A question of another shape goes into `src/worker/queries/index.ts` and is asked with `useAsk('name', args)`.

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
