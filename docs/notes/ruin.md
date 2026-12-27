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
| `schoolroom.ts` | Where a school stood in its town: one square for each level on which it taught, the room in it, its benches and its box. Texts, floors and fate all ask here, so benches and sherds lie together |
| `pieces.ts` | How things break: shapes that share their edges point for point |
| `fate.ts` | `Papers`: follows every document through use, sacks, fires, booty, reuse, rubbish and ground to the pieces that are left |
| `object.ts` | `ObjectMaker`: layout of the text on the object, chiselled names, `objectSpec`, `signs` with their legibility |
| `index.ts` | `makeRuins(planet, history, corpus, scripts)`; `Country` is the part that needs no documents |
| `assay.ts`, `notebooks.ts`, `questions.ts` | what a town kept and in which languages; the library of the visitors' word lists (340 to 560 words, the small words among them, topic `small`), of which the concession takes some along; the questions of the Institute with their evidence |
| `concession.ts` | where the Institute gets leave to dig: circles around the last speaker's house, weighed by `MARKS` |
| `footholds.ts` | words that give themselves away and still live: names of mounds, numbers beside figures, wares beside pictures, measures, dates, titles; what pupils left: how much of a script stands in rows, numbers and wares in lists; `Song`: the rows from the ground beside the one that is still said |

## Rules the code keeps

- Strata are numbered from the top. A stratum is a cause in the history (`event`) or in the climate; there is none without.
- A document of a year in which the town was struck later lies in the rooms that fell, not in the houses built over them.
- Pieces of one document use the same layout, the same seed and the same shared edges, so they join exactly.
- What an army might take (`worthTaking`) is looked for in the capital of whoever took it, and nowhere else.
- `legible` is an estimate at nine points of each sign from the renderer's own wear field (`wearAt`, same seed) and the scars. Against `legibility` of a rendered find it differs by 0.02 to 0.15, most where signs are only a few pixels high in the picture.
- Lines are the lines of the text (`SeenSign.line`, `nth`). When these would not fit on the object the writer runs on, and one line of the text can stand in two rows.
- `Find.displaced` is what moved a piece last. What an army carried off has the sack in `Fate.taken` as well: a statue that came as booty and was turned up by a pit 260 years later has both.

## Schools

What a school was is in `docs/notes/text.md`; `schoolsOf` gives the houses, `Country.schoolrooms` their squares. What the ruins do with them:

- *Where.* Beside the temple (six in ten) or in a house. On the level of the town on which its floors were laid; a school that taught over a fire has two squares, one on each level.
- *Benches and box* are things of the floor (`floors.ts`), as many times as a floor was laid. If the rain has taken the floor it has taken the benches. A school that burned with its last class has them baked red.
- *What lies there* (`swept` in `fate.ts`). Until the last floor the pieces are in the benches (`fill`, 55 %) or trodden into the floor; of the last class also in the box. Sherds and bones go to the dump with the ashes, a
  quarter of them, and a few drop in the street. Hardly anything is thrown away by chance: what was wetted and used again was never planned. Nearly half of the pieces were wiped with a thumb (`wiped`).
- *Ink on sherds* goes where wet and dry take turns (`inkLasts`), scratches stay. Raw clay turns to mud where it rains, so in a forest a school is potsherds and bones.

| seed | score | mounds, pieces | of them from schools | mounds with a class | row in the ground | numbers, wares in lists | the rhyme | its script in the ground |
|---|---|---|---|---|---|---|---|---|
| a | 0.93 | 12, 821 | 119, 14 % | 3 | 90 % of script 5 | 17, 19 | script 3, 43 of 61 signs | 252 texts, 25 rows; 43 signs have a sound |
| b | 0.81 | 8, 372 | 77, 21 % | 3 | 95 % of 1 | 20, 8 | script 1, 49 of 86 | 244 texts, 21 rows; 46 signs |
| c | 0.91 | 12, 835 | 161, 19 % | 6 | 88 % of 0 | 17, 5 | script 0, 44 of 70 | 503 texts, 38 rows; 38 signs |
| j | 0.89 | 12, 1092 | 53, 5 % | 2 | 35 % of 8 | 14, 5 | script 8, 21 of 28 letters | 362 texts, one row; 14 rows of its mother, script 4, in which 16 signs have a sound |
| l | 0.91 | 12, 2048 | 333, 16 % | 6 | 80 % of 0 | 25, 17 | script 0, 33 of 52 | 1345 texts, 90 rows; 32 signs |
| f | 0.85 | 11, 766 | 265, 35 % | 6 | 61 % of 0 | 19, 14 | script 0, 42 of 65 | 602 texts, 80 rows; 42 signs |
| k | 0.82 | 12, 683 | 94, 14 % | 4 | 55 % of 5 | 17, 15 | script 5, 18 of 71 | 313 texts, 28 rows; 19 signs |

(`npm run cli -- worlds --seeds a,b --ground`; "row in the ground" is for the script with the best footholds, which at a is not the one that is still sung.) In all seven the rhyme meets its script. At j it does so by a hair: script 8
had two schools only, both in wet country, and of the 36 pieces planned there 18 are mud again. What is left is one row of it and fourteen of script 4, its mother, whose order it took over. At f a third of all pieces
comes from schools, because in a damp country scratched sherds outlast everything else; the richest mound there still has 115 texts that are something else.

## The score of a concession

`MARKS` in `concession.ts`: what must be there, or there is no game (`must`), and what is good to have. Thousands of sets are weighed without looking into a text; the one that is
chosen is then looked into (`prove`), and only then come the marks that are `late`. Four marks are for the schools: the row in the ground (1.5, late), numbers and wares in lists (1, late), a row that the last speaker still says and that meets rows of its script in the ground (1.5), and classes on
two mounds at least (1.5; of one school no more than 30 texts count). None of them is a `must`: a world without schools is played without them. The late ones change the score and not the choice; the rhyme and the classes have a say in it. `footholds` takes
80 texts of each of the two scripts met most, what a player has after five or six summers, and counts different words whose meaning shows without reading (`docs/spec/keys.md`, section 6) and whose child is in
the mouth of the speaker or in a notebook: ten are enough, thirty are plenty. Every change in `src/ruin` makes all tables anew, half a minute to a minute for each world.

Country and notebooks are chosen together (`pack`, `read` and `makeConcession`). Until December 2026 the notebooks were those of the neighbours of the last speaker, whatever was written in the ground, and in most worlds the greater part
of the tablets had no kin in any list: at a none of the main script at all, at c 9 %, at b 35 %, at j next to nothing. Nobody could have read them, and no student. Now every language that was lost in the last 650 years lies in the library (`writtenDown`), and
a circle is weighed with the three to five notebooks that open most of its writing (a daughter counts 1, a language that had parted from that of the text up to 2000 years before 1 to 0.2). The mark "most of the greatest archive in such a language" has the
greatest weight, because a player reads one script, the one with most texts. In 9 of 11 good worlds of a to z it is 1.00 today, and the two others have 0.87 and more. Nothing in the ground or in the lists was changed for it: only the choice.

## Commands

`npm run cli -- site --seed a --town 29 [--row 34] [--year 4698] [--square q] [--find id] [--all]` draws section and plan to `out/site-<seed>-<town>.png`, lists strata and finds by layer, renders one find.
