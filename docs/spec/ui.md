# Spec: the browser app

Folders `src/ui` (Preact, signals), `src/view` (renderers without game rules), `src/worker` (the world off the main thread). Entry `index.html` + `src/ui/main.tsx`. Notes `docs/notes/ui.md`. Tests `test/ui*.test.ts(x)` (happy-dom) for logic, screenshots for looks.

## 1. Machinery

- **The world lives in a worker** (`src/worker/world.worker.ts`): makes planet, history, tongues, scripts, writers and corpus in stages with progress, keeps the dehydrated stages in IndexedDB (key: seed + fingerprint of the build, put in by vite), so that a world is made once. About 45 MB per world; keep the last three.
- **Queries**: `src/worker/queries/*.ts`, pure functions `(world, args) => view model` (plain data, only what a view needs), registered in one typed table. Client: `ask('town', { id, year })`, a promise with a small cache; hook `useAsk`. Queries can be called from Node without a worker (tests, commands). Views never touch stages.
- **State**: signals. Address in the hash (`#/observe/a/town/170?year=4816`), back button works, every sheet can be linked.
- Speed: first paint under a second; a query answers within 50 ms, a year step of the globe within one frame plus one message.
- Keyboard everywhere, focus visible, contrast at least 4.5:1 for text, `prefers-reduced-motion`, usable at 360 px width (the sheet becomes a drawer), pointer and touch.

## 2. What it looks like

Two surfaces and never both in one: **paper** and **photograph**.

Paper is the ledger of an expedition: cool, faintly green grey, ruled in places, never cream, never textured by an image. Drawings are ink lines. Photographs are black plates with a thin margin, small ivory captions, a scale bar.

```
--paper   #E2E7E0   --sheet  #ECEFE9   --rule   #C2CDC3   --shade  #D3DBD2
--ink     #1C2220   --ink-2  #4C5852   --ink-3  #7A867F
--plate   #0A0B0B   --ivory  #DAD7CC   --ivory-2 #8E8C84
--accent  set by the world: a pigment that can be mined in the concession: malachite #1B7A5B, lapis #2A4A9A, cinnabar #B0382A, orpiment #A97412, ochre #9A5B25, azurite #1F6C93, haematite #7C3A33
```
A night version swaps paper for `#161B19` and ink for `#D3DBD3` (setting, default by `prefers-color-scheme`); plates stay as they are.

- **Type.** Gentium Book Plus for everything that is read, 17/26 px; Gentium Plus for phonetic text (same family, so that IPA sits in a sentence); headings are the same face, larger and lighter in tone, not bolder. Lettering on drawings (maps, sections, plans, scales, sign numbers) and nowhere else: National Park, as if engraved with a lettering guide, 11 to 13 px, never spaced-out capitals. Numbers in tables: tabular figures.
- **Lines**, not boxes. Hairlines, brackets, tick marks, leaders from label to thing as on a site plan. No cards with shadows, no pills, no gradients, no rounded rectangles, no icons where a word will do. The only shadow is that of the sheet lying on the map.
- **Accent** is used for one thing at a time: what is selected, or what the player marked in red pencil (in that colour).
- **Motion**: things are laid down, turned over, or drawn along their line; 150 to 250 ms; nothing bounces.
- **Words** of the interface: plain and short. "Languages spoken in 4816: 117". No exclamation marks, no praise, no tips.
- It must not look like a dashboard, a wiki or a website for a museum. Closer to an atlas of 1910 that answers.

## 3. The opening

Title: a black plate with a real inscribed object under a lamp that follows the pointer (prepared by `tools/commands/plate.ts` from a real document of seed `tell`, stored as JSON), the word *Tell* and its two definitions, below: *Begin an expedition*, *Open the Observatory*, a seed (any word), saved expeditions.

Making a world takes up to a minute and is the prologue: the year runs, and a single line says **Languages spoken: n**, from the real counts of that world as soon as the history is known: it climbs past a hundred and falls to *1*. Below it, now and then, one quiet line of what the stage is doing in numbers ("40 962 fields of land and sea", "168 114 words so far"). For the Observatory the globe may appear as soon as it is known; for an expedition nothing is given away but the count.

## 4. The Observatory

The truth, open to those who have finished or do not mind.

**Globe** (`src/view/globe`, WebGL2, no library): orthographic, turned by drag, zoomed by wheel and pinch to about 300 km across. Drawn like an engraved map on paper: relief by fine hachures or line shading, coast with two or three water lines, rivers as ink lines that swell downstream, mountains, deserts stippled, ice blank; no satellite look. Over it, by year: **languages** as thin colour washes by family, stronger where a language is selected, with fine borders; **states** by dashed
borders and capital marks; towns by size; names of peoples and towns in lettering, in the form of that century in the local language, placed without overlaps, more as one comes closer. Switches: languages, families, states, writing, faiths, population, trade routes, nothing. Click picks people, town, landmark.
The mesh is the planet's own (40 962 cells; snapshots every 50 years are per land cell); interpolate shading, keep borders crisp in the shader.

**Time**: a ruler along the lower edge from -1500 to the present, divided like a scale rule, with a thin curve of the number of living languages above it; drag, arrow keys (25 years, shift: 1), play at three speeds. Marks for the first writing, the great events near what is selected, the end.

**The sheet** at the right (about 520 px) shows one thing at a time and remembers the way back: world, people, language, word, town, state, person, war, god, event with its causes and consequences, script, sign, document. Every name is a link and is written in its language's transliteration, with its meaning when it has one. Each sheet begins with one sentence that says what the thing was ("A river town of the Uqtsiqbou, founded 2210, burned twice, left in 6047 when the harbour had silted up."), then what matters most, then the rest; never a list of fields.
First batch: world, people, town, state, person, event. Second batch: language (sounds, laws with examples, dictionary, grammar sketch, sentences with gloss and voice), word (its form through the centuries, cognates on the map), script and sign (pedigree, shapes through time), document (plate under the lamp, hand copy, signs, words, gloss, English, what is true of it).

## 5. The expedition

Later, on the same machinery: map of the concession, site plan and section, desk, speaker's room, letters. See `expedition.md`.
