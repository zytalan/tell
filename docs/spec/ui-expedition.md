# Spec: the interface of the expedition

Folder `src/ui/expedition/`, the engine in the worker. Read first: `docs/spec/ui.md` (visual system; everything there holds), `docs/spec/expedition.md`, `docs/spec/game.md`, `docs/notes/{game,ui}.md`, `src/game/types.ts` (the contract: `View`, `DeskView`, `Action`, `Outcome`).

The Observatory knows everything; the expedition knows nothing. Same paper, same lettering, but here nothing is labelled that the player's side has not found out. No panels, no badges, no counters that tick, no progress bars. A drawing table on which four or five kinds of sheets lie: a map, a section, a tablet, a page of a notebook, a letter. The drawings are the interface: one digs by pointing into the plan and watches the section grow.

## 1. Machinery

- `src/worker/play.ts`: the engine (`makeTable`, `Expedition`) in its own worker beside the world (it shares the stages through the store). Messages: `open(seed, saved?)` with progress, `do(action)`, `view`, `desk` (only what changed since a stamp, if that is much smaller), `photograph(piece)`, `study(script)` and `errand(e)` with progress and a way to stop, `prepare()` in idle time, `save`.
- `src/ui/expedition/play.ts`: signals `view`, `desk`, `news`; `act(action)` answers at once with the outcome; refusals are shown where the hand was, as one quiet sentence. Saves by itself after each action (IndexedDB, three games per world), can be put into a file and taken from one.
- Address: `#/dig/<seed>/<place>` with places `country`, `mound/<no>`, `desk`, `desk/<piece>`, `desk/sign/<type>`, `desk/word/<...>`, `house`, `letters`, `questions`, `end`. Back works.
- Opening: the world is made or fetched (prologue), then the first morning: one page. Who sends you, what is known, the name of the person in the house, *Languages spoken: 1*, the seven questions as a letter of the Institute. Then the map.

## 2. The frame

One line at the top: *Third summer, week 4 of 12*, places that exist now, money as a sentence ("9 team-weeks left"), the step forward at the right ("Let a week pass", "Pack up for the autumn", "Go to the house", "Open the post"). The season turns with one full page and one or two sentences taken from what happened, no more ("Autumn. 73 pieces are on the desk, 31 of them from the burnt rooms at Shirozhewe."). A place that has something new is marked by a small dot of cinnabar.

## 3. The country

The concession drawn like the globe's near view (the globe itself, brought close, bare land; no peoples, no states): mounds as small hachured hills in true proportion with their numbers and the speaker's names, the house, roads in weeks, teams as pins. A mound's card: what a day of walking showed. Sending a team starts here or on the mound.

## 4. The mound

The main drawing of the summer. Left the **plan** (squares of 20 m over contour hachures; sketched walls in grey after walking; dug squares inked; the building that goes on under the next square hinted at by its cut walls), right the **section** through the row one points at: the true profile of the mound, dug parts drawn layer by layer in the conventions of archaeology (brick earth stippled in courses, ash as solid black lenses, silt as fine
lines, rubble, slope wash, floors as double lines, pits cutting through, untouched ground hatched), Roman numerals for layers, small triangles where pieces were found, a metre scale; undug ground is left as white paper with a dashed outline. Layers are drawn from the contexts of the view and nowhere guessed. This drawing should be so good that one digs one more week to see it grow.

Sending: point at a square: *sounding* or *whole square*, *down to* the ground, a layer, or so many metres (drag in the section). A week: the section grows downward by what was dug, in under a second and a half, with the foreman's line beside it and the pieces that came out as small photographs (`photograph`, drawn in the background at 160 px and kept); click for the lamp. Things in place are listed under the layer with their notes ("a loom,
its weights still in a row"). Layers of two squares linked by the foreman can be taken apart and put together.

**Pottery**: the seriation as a chart of the kind archaeologists call battleship curves: layers as rows, wares as columns, widths as shares, small drawings of the vessels on top.

## 5. The desk

See part two (another order): object, copy, signs with values, words, the notebook, the student.

## 6. The house

Night paper. Text only, large, with much room; what one sees and hears in italics; words of the language in their own size, each can be heard (voice of an old person: `src/voice`). Lines come one after the other at reading speed, or at once on a click. Choosing an evening is a sentence with a few alternatives, not a form. When they are not there any more, the page is the same page.

## 7. Letters, answers, the end

Part three (another order).

## Checks

Screenshots at 1440 x 900, 1100 x 700 and 390 x 844. A whole summer played by hand with mouse only and with keyboard only. Reload in the middle of a week. An action answered in under 100 ms on this machine. No word on any page that the view does not carry.
