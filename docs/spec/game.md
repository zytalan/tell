# Spec: the game

Folder `src/game`. Read `expedition.md` first; it says what the player does. Contracts used: `src/ruin/types.ts`, `src/desk/types.ts`, `src/speaker/types.ts`, `src/world.ts`. Tests `test/game*.test.ts`, command `tools/commands/play.ts`, notes `docs/notes/game.md`. Pure, deterministic, no interface, no wall clock.

## 1. The engine

```ts
const table = await / makeTable(world)      // corpus, ruins, assay, concession, notebooks, questions, speaker: about ten seconds, once
const game = new Expedition(table, actions) // replay; keeps snapshots so that the next action is cheap
game.do(action): Outcome                    // refuses with a plain reason, or changes the state and says what happened
game.view                                   // everything the interface may show, and nothing it may not
game.save(): Saved                          // { version, seed, actions }
```

`view` and `Outcome` never contain the truth: no document ids with meaning, no true sign, no year of a layer, no name of a people that the player has not given. What the player may know of a find is made once in one file (`src/game/seen.ts`), and a test walks through everything a view holds and looks for the forbidden. The end (`reveal()`) exists only after the last action.

## 2. The summer

Twelve weeks. Three teams at first; money is counted in team-weeks. Actions: `send {team, site, square, how}` with `how`: `sounding` (5 x 5 m, goes down fast, sees the layers, finds a tenth), `square` (the whole 20 m, every find) and `walk` (a team walks the mound for a week and draws walls that show, for the plan of the topmost layers); `stop {team}`; `down to` (a layer or the untouched ground); `week`:
a week passes for all. Moving costs half a week within a mound and one or two between mounds by the real distance and ground (`src/planet` has the terrain). Speed in metres a week by soil and by how much there is to record (floors in place and finds slow a team down; silt and blown sand go fast); in forest, clearing first. High mounds are deep: 36 m cannot be dug through in a summer, and that is a choice.

A week's outcome, per team: the layers gone through (soil, thickness, ash, floors, things in place with their notes, sherds by ware), finds as they came out (photograph and place; the text comes in autumn), and one line from the foreman, who has dug for thirty years, is usually right about layers and never about writing. The foreman is a person with six or so ways of saying things; no fake drama.

What is dug is recorded and gone. Layers are named per mound by the player's side in the order of digging (`170/IV`); the foreman links layers of two squares when soil, ash and wares agree, and can be wrong where they do not differ (give the evidence and let the player relink). Dates are never given; wares seen at two mounds put their layers side by side (`seriation.ts`: a chart of ware shares by layer, sorted by likeness: it is
the player's main clock, and it is a real computation from the counted sherds).

## 3. The autumn

`Evidence` for the desk from the finds dug so far (`src/game/evidence.ts`, from `Ruins.signs`): new pieces are added at the end, ids do not change from one year to the next, mounds have their present names, words come from notebooks and evenings with the title of the source. The sign list is kept: new specimens are put to old types (`sort.ts`), what the player merged stays merged. Actions of the desk:
values, equations, meanings, endings, laws, joins, merges, splits, relabelled layers, facts; `student {task}`: the student works on one thing at a time, some three things an autumn come free, more cost a team-week in the next summer (students eat). Pieces of one object that were found apart are separate until somebody joins them (edges that fit: `src/view/tablet/breaks.ts`; the student may see it).

## 4. The winter

Six evenings: `evening {asked}`, through `src/speaker`. The engine makes the reading aloud from the player's notebook (`read`), and the taught signs from the sign list. Before each evening `alive`. If they are not, the `passing`, the box in the next step, and the rest of the winter is one's own; nobody comes instead.

## 5. The spring

`publish {what}` before the letters: a value table with a reading of one text, an equation of languages, a sequence of layers, an answer to a question with a confidence. Then letters (`letters.ts`): the Institute with next summer's money (from what came out and what was published, a little from how sure one was; never from whether it is right), the rival, now and then somebody else (a teacher from the coast
who has a question, the family of an old visitor who found a second notebook in a drawer: a real source with real words). The rival (`rival.ts`) is a `Student` with the published values, fewer texts, other priors and more courage; their letters say what they would read and are sometimes better. Letters are short and by people.

Ten years. `finish` at any time from the third spring.

## 6. The end

`answer {question, chances}` for the seven (chances over the options, or a span of years), `read aloud` one last text. Then `reveal()`: per question the truth, the ways to it, which witnesses the player held in hand, which lay one square further, and how well calibrated the player was over all seven (logarithmic score, put into words: "You said four times that you were nearly sure, and were right three times"); the sign table beside the true one;
the ten best and the ten strangest readings; the chronicle of the player beside the true one, the fate of documents that would have settled something ("the other half went into a lime kiln in 5120"); the story of the speaker beside the events; the count: languages spoken 0; languages that can be read n (what counts as reading: a rule you state and test).

## 7. The automatic player, and balance

`auto.ts`: a sensible player who only uses `view`: walks, sounds the biggest mounds, opens burnt palaces and archives, takes the student's advice, asks for words that would help most, sits now and then. `play --seed a --auto` prints a game year by year in at most 60 lines, with the truth beside it on request (`--truth`): pieces, signs, what share of the text in the main language is read rightly, questions
that could be answered. Tune money, speed, share of finds and the free work of the student so that this player (a) sees something of a script by the second autumn, (b) has 150 to 300 inscribed pieces after ten years, (c) can answer four or five of the seven, and (d) begins to read in the fourth to seventh year, if the desk can do it at all; report what stands in the way. Numbers of the balance stand together in one file
with a sentence each.

`play --seed a --script file.json` plays a list of actions; `play --seed a --summary` shows what is on the table at the beginning.
