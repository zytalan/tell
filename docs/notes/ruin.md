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

## Rules the code keeps

- Strata are numbered from the top. A stratum is a cause in the history (`event`) or in the climate; there is none without.
- A document of a year in which the town was struck later lies in the rooms that fell, not in the houses built over them.
- Pieces of one document use the same layout, the same seed and the same shared edges, so they join exactly.
- What an army might take (`worthTaking`) is looked for in the capital of whoever took it, and nowhere else.
- `legible` is an estimate at nine points of each sign from the renderer's own wear field (`wearAt`, same seed) and the scars. Against `legibility` of a rendered find it differs by 0.02 to 0.15, most where signs are only a few pixels high in the picture.
- Lines are the lines of the text (`SeenSign.line`, `nth`). When these would not fit on the object the writer runs on, and one line of the text can stand in two rows.

## Commands

`npm run cli -- site --seed a --town 29 [--row 34] [--year 4698] [--square q] [--find id] [--all]` draws section and plan to `out/site-<seed>-<town>.png`, lists strata and finds by layer, renders one find.
