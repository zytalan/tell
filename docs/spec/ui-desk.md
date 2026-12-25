# Spec: the desk in the browser (expedition interface, part two)

Folder `src/ui/expedition/desk/`. Read `ui.md`, `ui-expedition.md`, `keys.md`, `docs/notes/{ui-expedition,desk,game}.md` first. Engine: `src/worker/play/*`, contract `DeskView` in `src/game/types.ts`, thinking: `src/desk/index.ts` (`read`, `whatFollows`, `askFor`, `weighAll`, `looksLike`).

This is where the player turns drawings into language, for hours. It must feel like the best crossword there is: every guess shows at once what it does everywhere else, a wrong one makes nonsense in ten places, a right one makes a clerk speak. Nothing says "correct".

## 1. What lies there

Three things side by side at 1440 px (one under the other on a phone):

- **The object** (night, left): the piece under the lamp, or its hand copy; below it a contact sheet of all pieces, small, in rows by mound and layer, those of the script at hand first. Pieces whose edges fit can be laid together.
- **The text** (paper, middle): the piece line by line. Each word stands as a small stack: the signs as this scribe drew them; under every sign its value (pencil: grey italic; ink: black; none: a point); under the word its sound as it would be said, and its meaning if there is one. Pictures of goods and figures are set as what they are (a cow, 2). Upright scripts are laid down for reading; a small arrow says how they run on the object.
  Under the text the literal line in English with dashes for what is not known. Sign and word under the pointer light up in the text, on the object and in the contact sheet, wherever else they stand.
- **The card** (sheet, right) of what is chosen: a sign, a word, or nothing (then: the state of things).

**Sign card**: its drawing large, all drawings of it in small, by mound; how often, and where in the word (a small bar of three: first, middle, last); what stands beside it most; the value: type a sound (`ka`, `ɾi`; plain letters are understood), or a word, a class, a number, a divider, a picture of goods ("a picture of": free choice from the things, with what the student's eye thinks when asked). *Same sign as …*: drop another on it (merge); take drawings out (split). Pencil or ink.

**Word card**: the word, its other forms (same beginning, other end) lined up so that the ends stand under each other; every place where it stands as a line of context (concordance); its company in one sentence made from counts ("Before figures in 9 of 11 places, 6 times beside this picture."). Then the question the whole game turns on: **what is it?** One types a meaning or picks from the lists. For a meaning, the words of the speaker and the notebooks for it stand under each other, each cut into sounds under
the signs. Pointing at one shows what would follow, before anything is written: the values each sign would get, the signs that already have another value (cinnabar), the other words that would then sound like something known, first the best five with their words, and one sentence of sums. *Pencil it in* / *Ink*. Names of mounds are offered in the same way where the word is frequent at one mound.

**The state of things** (nothing chosen): scripts by name with number of texts and signs; for the script at hand the sentences of the scale ("23 of 207 words sound like words you know; dealt out at random, 4 to 12"), drawn as a small line on which chance is a grey span and the finding a black tick; what the student could do now.

## 2. Other sheets of the desk

- **Signs**: all sign types of a script in the order of discovery or by frequency, value under each; and as a **chart**: rows consonants, columns vowels, each valued sign in its place, the rest in a margin. An empty chart in the first autumn, a full one in the eighth year; nothing else needs to say how far one is.
- **Words**: by frequency, by mound, by ending; those with a meaning; those beside figures.
- **Told words**: the lists of the speaker and the visitors side by side by meaning, so that one sees what is alike; each can be heard.
- **Laws**: from a set of equations, the sounds that answer each other between the texts and one list ("z : ɾ in 5 of 6"), written as a rule if the player wants it. A rule that is written is applied.
- **Order**: layers and pottery, dates and kings as far as known, facts one has noted.
- **The student**: a person with a notebook, not a robot: what they offer to do, what it costs, what they found, with reasons, each result a sheet one can take over whole or line by line.

## 3. Hands

Everything by pointer, everything by keyboard (arrows walk through signs and words, Enter opens, type to give a value, `i` ink, `u` takes back). Undo of desk work without limit within the season. 300 texts, a change shows everywhere within 100 ms (compute `read` on the page side from `DeskView` if the way through the worker is too slow; draw signs once into an atlas or symbols, not as thousands of paths).

## 4. How to judge it

Play the desk of a real game (seed a or c, third autumn; `play --auto --years 3 --save` gives a saved game that can be loaded) and find a goods word yourself with nothing but the page. Where you hesitate, the page is wrong. Then screenshots at three sizes, as in `ui.md`.
