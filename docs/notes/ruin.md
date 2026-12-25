# Ruins: notes

How the towns of the history became mounds, what lies in them, and where every find came from. The order is `docs/spec/ruin.md`.
Everything is made on demand from the seed; nothing is stored.

## Where things are

| File | What |
| --- | --- |
| `types.ts` | The contract: `Site`, `Stratum`, `SitePlan`, `Trench`, `Find`, `Fate`, `Concession`, `Question`, `FieldNotebook` |
| `country.ts` | What the land does to a ruin: damp, sourness, mud, salt, sand, river, wind |
| `wares.ts` | `Potters`: ware types of each people on bell curves, fashions borrowed along contacts with a delay, imports along routes |
| `plan.ts` | The town plan in one period: roads to the real partners, walls, holy ground, quarters, cemetery, dump |
| `mound.ts` | `makeMound`: grows the layers forward in time, then lets two thousand years of weather at them |
| `floors.ts` | Soil and things on the floor, per square and layer |
| `pieces.ts` | How things break: shapes that share their edges point for point |
| `fate.ts` | `Papers`: follows every document through use, sacks, fires, booty, reuse, rubbish and ground to the pieces that are left |
| `object.ts` | `ObjectMaker`: layout of the text on the object, chiselled names, `objectSpec`, `signs` with their legibility |
| `index.ts` | `makeRuins(planet, history, corpus, scripts)`; `Country` is the part that needs no documents |
| `assay.ts`, `notebooks.ts`, `questions.ts` | what a town kept and in which languages; the visitors' word lists; the questions of the Institute with their evidence |
| `concession.ts` | where the Institute gets leave to dig: circles around the last speaker's house, weighed by `MARKS` |
| `footholds.ts` | words that give themselves away and still live: names of mounds, numbers beside figures, wares beside pictures, measures, dates, titles |

## Rules the code keeps

- Strata are numbered from the top. A stratum is a cause in the history (`event`) or in the climate; there is none without.
- A document of a year in which the town was struck later lies in the rooms that fell, not in the houses built over them.
- Pieces of one document use the same layout, the same seed and the same shared edges, so they join exactly.
- What an army might take (`worthTaking`) is looked for in the capital of whoever took it, and nowhere else.
- `legible` is an estimate at nine points of each sign from the renderer's own wear field (`wearAt`, same seed) and the scars. Against `legibility` of a rendered find it differs by 0.02 to 0.15, most where signs are only a few pixels high in the picture.
- Lines are the lines of the text (`SeenSign.line`, `nth`). When these would not fit on the object the writer runs on, and one line of the text can stand in two rows.

## The score of a concession

`MARKS` in `concession.ts`: what must be there, or there is no game (`must`), and what is good to have. Thousands of sets are weighed without looking into a text; the one that is
chosen is then looked into (`prove`), and only then come the marks that are `late`. They change the score and not the choice, so a and b have the mounds they always had. `footholds` takes
80 texts of each of the two scripts met most, what a player has after five or six summers, and counts different words whose meaning shows without reading (`docs/spec/keys.md`, section 6) and whose child is in
the mouth of the speaker or in a notebook: ten are enough, thirty are plenty. Every change in `src/ruin` makes all tables anew, half a minute to a minute for each world.

## Commands

`npm run cli -- site --seed a --town 29 [--row 34] [--year 4698] [--square q] [--find id] [--all]` draws section and plan to `out/site-<seed>-<town>.png`, lists strata and finds by layer, renders one find.
