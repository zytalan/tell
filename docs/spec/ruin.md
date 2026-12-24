# Spec: ruins

Folder `src/ruin`. Contract `src/ruin/types.ts`. Read `expedition.md` first. Tests `test/ruin*.test.ts`, commands `tools/commands/{site,concession}.ts`, notes `docs/notes/ruin.md`.

What two thousand years, and everything before them, did to towns and papers. Like the corpus it works on demand: `makeRuins(planet, history, corpus)` returns something that makes `site(settlement)` when asked, deterministic and independent of the order of asking. (Change the contract accordingly: `Ruins { site(id): Site; finds(id): Find[]; ... }`.)

## 1. Strata

From the life of the town: founding, growth and shrinking (population), rebuilding of its works, sacks and fires, floods, quakes, abandonment and return, change of people. Mud brick towns grow a mound (about a metre in a century of dense life, more when burnt and levelled), stone towns less, towns of wood almost none. The strata differ from square to square: the edge of the town was only inhabited in good centuries, the palace was levelled
twice, a river took one side. So a site is a *plan* of squares with a stack of layers in each; the site-wide strata are what an excavator correlates them to. After the end: wind and rain (by climate), rivers (silt over it, or a bank torn open), sea level, forest, dunes, shepherds, robbers of brick and stone, visitors.

Every layer has its true years, its cause (event), pottery (`wares`), and *things on the floor*: a short list of facts made from what was there (`{ thing: ConceptId, count, state }`): loom weights in a row in a burnt house, arrowheads in a gate, nothing at all where people had time to pack. A layer of a sack looks different from a kitchen fire and from an earthquake, and one can tell which if one looks at all
the squares.

Pottery: ware types belong to peoples and centuries; styles come, spread along trade and go, in the bell curves that seriation lives on. Imports are where trade was. A mixture of a few sherds from above and below is normal.

## 2. Plan

A town plan on squares of 20 m that makes sense of the history: `works` where they were built, streets, quarters (foreign merchants by the harbour or the gate), workshops downwind, cemetery outside, dump at the wall. Towns grow; the palace moves; an old temple keeps its place for two thousand years because holy ground stays holy.

## 3. What is left of the writing

For each document of the town (`corpus.writers.plansOf`) decide its fate from causes, in this order: was it thrown away, reused (tablets were wetted and remade; stelae became doorsteps; papyri went into the fire), carried off as booty (then it lies in another town!), kept in an archive until the archive ended; then what the ground did to it: unburnt clay in a wet climate dissolves, burnt clay lives for ever, papyrus and wood survive only in deserts or
airless mud, bronze was melted down, stone was burnt for lime or built into walls, lead lives, bone fades in acid soil. So writing survives in clumps: a palace that burned in a good year is a library, and four centuries of peace are a blank. Aim: a large literate town keeps 60 to 200 pieces, a small one 2 to 15, some none.

Pieces: break patterns by material (tablets in two to twelve pieces that lie within a few metres, sherds, stelae in big blocks, one of which is in the wall of the next temple); outlines that fit exactly (`src/view/tablet/breaks.ts` has the geometry of joins); scars by cause: chisels on an erased name (`erasure` events: the name is hacked out exactly where it stood), lime, roots, salt, fire on one side.
Displacement: pits, foundations, heirlooms, robbers' heaps, always with a reason that can be read from the layers.

Everything a find shows must be available to the renderer: `objectSpec(find): ObjectSpec` for `src/view/tablet` (signs with positions from the document's layout, outline, wear, scars), and to the desk: which signs are visible, doubtful, lost (use `legibility` of the hand copy or a cheap estimate of the same).

## 4. The concession

`chooseConcession(...)`: a region around the home of the last people that gives a game: 8 to 14 sites; at least one site with a rich archive in a script that has under 100 signs; at least one text corpus in an ancestor or close relative of the speaker's language or of a language in the notebooks; a bilingual or two if there are any; different peoples, periods and fates; at least three sites whose present names go back to
names that occur in their own texts. Measure these things for all candidate regions and take the best; if a world has none that is good enough, say so (`score`, with reasons), and the game will ask for another seed. No planting.

`chooseQuestions(...)` as `expedition.md` describes. Verify each: walk through the witnesses, check that they survive and lie in the concession, and record them.

Also here: `notebooks(...)`: which lost languages were recorded, by whom, when, which words (topics), with the recorder's habits applied to the true forms of that year.

## 5. Commands and judging

`site --seed a --town 170`: a section through the middle as a PNG drawn like an archaeologist's section (layers, ash, floors, walls, pits, scale), the plan, layers with dates, finds by layer. `concession --seed a`: the map as a PNG, sites with numbers, what they hold, the score, the seven questions with answers and witnesses, the notebooks.
Read critically: could you write the excavation report of this mound? Do the layers of a sacked town in the ground agree with the letters written the week before?
