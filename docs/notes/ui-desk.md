# Notes: the desk in the browser

Order: `docs/spec/ui-desk.md`. Folder: `src/ui/expedition/desk/`. Tests: `test/ui-desk.test.ts`, `test/ui-row.test.ts` (what runs without a
browser).

## Working on it

    npm run cli -- stages --seeds a                                                        out/dev/a.world, a.table (27 s)
    npm run cli -- play --seed a --auto --quick --years 3 --until autumn --save out/dev/a3.json    a game on the first day of its third autumn (30 s)
    npm run cli -- play --resume out/dev/a3.json --bench out/dev/a3.bench                  only the desk of a game that is there already

`--save x.json` also writes `x.bench`, the desk of that game as the page gets it. In development:

`--resume` needs `--seed` when the world is not a: without it the steps of the game are repeated in world a, nearly all of them miss their mark
without a word, and the bench that comes out is nonsense.

- `#/dig/a/desk?bench=a3` shows it without world and engine, in about a second. The notebook can be written in, nothing is kept, and what
  needs the engine (joining, merging, the student's work) is refused. The tab remembers the bench until `?saved=` or another address asks for
  something else, so a reload or a click on a sheet keeps it.
- `#/dig/a/desk?saved=a3` opens the same game in the real engine; it takes a free place among the games of its world. When the world has
  changed since, the page says how many steps could not be repeated.

Vite allows one server for this folder. If somebody else runs one, build a snapshot and serve it statically; it also does not reload under
your hands: `NODE_ENV=development npx vite build --mode development --outDir out/tmp/desk/site`, then any file server at the root of the project.

`node tools/browser/play.mjs --years 3 --seed b` plays and in each autumn deciphers a word by clicking: picture, student's eye, word, told word,
pencil, take back, pencil again.

## How it is made

| file | what |
| --- | --- |
| `state.ts` | where one is (the address: `desk/piece/12/word/3.4.5`), what is lit, the notebook, writing and taking back |
| `corpus.ts` | the texts cut into cards: words, signs, forms, ends, concordance, company, sums, names of places. Counts only, no beliefs |
| `reading.ts` | what the notebook makes of a word; words of the lists laid under signs; reasons for a meaning; what would follow |
| `typed.ts` | typed letters to sounds. `kwa` is kʷa if kʷ was heard, else k-w-a |
| `scales.worker.ts` | what takes longer than a blink: weighing, the student's eye, look-alikes |
| `glyphs.tsx`, `register.ts` | signs drawn with one pen; where they lie on the object |
| `object.tsx`, `text.tsx` | the left and the middle: lamp, hand copy, contact sheet; the text in stacks |
| `word.tsx`, `match.tsx`, `sign.tsx`, `things.tsx` | the cards on the right; `match.tsx` is the trying of a word and the panel of what follows |
| `laying.ts`, `ear.ts` | pure: the row of a script as one course of places, what is laid along it, what follows; which words sound like known ones, fast |
| `along.ts`, `rows.tsx`, `rows.css` | the sheet "as pupils learnt them": state and keys; the row, its pieces, what lies beside it |
| `signs.tsx`, `lists.tsx`, `laws.tsx`, `order.tsx`, `student.tsx` | the other sheets |
| `keys.ts`, `index.tsx`, `desk.css` | keyboard; the page, the light, the drawer of the phone; the look |
| `sheets.tsx` | the names of the sheets and what each is for, in one sentence: the only help there is |

- **Where to begin.** The sheets are called Texts, Signs, Words, Told words, Sound laws, Layers, Student. What each is for is said in one line, over the
  pointer at its name and, as long as hardly a sign has a value, in the list "What lies where" beside the texts (`sheets.tsx`). In the first autumn
  the state of things begins with what was brought and what one can do with it (`Brought` in `index.tsx`). While the signs are being sorted the page
  says so in the place of the text, without an empty plate beside it (`Sorting`).
- **How the row is found.** The deed that gives most is to lay a verse of the last speaker under the signs that pupils had to write. Three ways lead
  there: "As pupils learnt them" in the state of things (`SchoolRow` in `things.tsx`), which names the pieces and every verse heard so far; the
  notebook in the house, which says of a verse that it is kept at the desk; and the sheet *Signs*, "as pupils learnt them". The page says that
  what is learnt in a row is often learnt with a verse, and no more: whether these two belong together nobody knows before they fit.
- **The table of told words** is wider than any page once four notebooks have come. Its first column and its head stay where they are, and
  `Sideways` says how many lists lie to the right and leads there.
- **Writing shows at once.** A line of the notebook is put into the page's own copy of the `DeskView` and sent to the engine behind it, in
  turn. Fetching the desk again would cost 70 ms and more (7.7 MB). Only what changes signs or pieces (merge, split, join) waits: 0.3 s.
- **Trying** (`trial`, `tried`) lies over the notebook: all that reads `belief` shows would-be values in the accent colour.
- **Light** is one `<style>` element with a rule for the lit sign (`.s12`) and the lit word (`[data-w]`). Nothing is drawn anew when the hand moves.
- A mouse that lies still points at nothing: after a click the page moves, and what comes to lie under the mouse must not be tried (`pointing`).
- **Pictures speak only when somebody has looked**: a picture has the meaning the player gave it, or what the student said when asked. A
  jar also stands for what is brought in jars (`standsFor`, `COMES_AS` of `src/desk`).
- **Where nearly all texts come from one mound every word is at home there.** "Found only at" and names of places are said only of words
  that stand at a mound much oftener than the mound has part in the texts (`telling`).
- **The row** (`rowsOf` in `src/desk/rows.ts`, in the worker: 0.3 to 1.2 s). All rows of a script of five signs and more lie behind each other as
  one course of places; what no piece ties to the first is a *stretch* of its own ("No piece says where this belongs"). A hairline ties two
  signs that stand side by side on a piece, a darker one if they do so on several. The pieces are drawn under it as a score.
- **Laying along it** (`Laying`): every beat has a place. What is slid is the beat in hand and all behind it, like a string of beads: in the
  simulated rhymes beats and lines were lost, so behind each loss everything lies one off, and one push mends the rest. Keys: left and right
  slide, up and down take the line before or behind, with shift the hand goes along the line or the lines change places, Enter writes.
- **What the texts make of it** (`appearing` in `ear.ts`): how many *different words of the lists* would appear, beside the same with the
  sounds dealt out at random. Counting forms of the texts instead jumps to "40 of 139" for a wrong laying, because one stem stands there in
  many forms. Even with all sounds right hardly a listed word appears in these old texts: the count then stays within chance, and the page says
  so. What shows the fit is the shape: lines of the rhyme end where lines of the tablet end. Nothing on the page points at that.
- **Pieces in no script** (`unsorted` in `object.tsx`). `src/desk/sort.ts` sorts a piece by its signs that are legible to 0.95 and more; a piece
  that has none of these belongs to no script and has no text. Nearly everything that lies on the grass in the first weeks is of that kind (16 of
  17 in world c), and the desk used to say "17 pieces" and show one. They lie on a contact sheet of their own under the scripts, "In no script",
  each with its drawings beside it (`Marks` in `text.tsx`) instead of a text.
- **Scripts of one or two texts** are folded into one line of the state of things ("Seven more, of which there are one or two texts"), unless
  there is nothing else: a first autumn has ten of them, and they hid the three that one can work on.
- **Pairs** (`DeskView.pairs`): a value holds for all signs beside each other (`fellowsOf`, `valued`), as in the engine.
- Contract: `Action` `value` and `equate` have an optional `hand` (ink if missing), so that a player can write in pencil too.
- **On a phone** (up to 760 px, `NARROW`) the three columns lie behind each other, each one press away wherever one is in a text. The sheet has
  the page. The dark hangs over it as a blind (`Lintel`, `unfolded` in `object.tsx`): pulled down it shows the object and the strip of all pieces, pulled
  up its lower edge stays, with a stamp of the piece and the two angles to the piece before and the next. Pulling the text up puts it away, and so
  does a word taken in hand. From below comes the drawer: with nothing in hand its edge says "The state of things" (`Sill`), with a card or a verse
  it has four heights (`STOPS`); its handle is pulled, or touched to go one height up. Sizes of the signs in the text are
  chosen from the width of the window (`room` in `text.tsx`), which knows the columns of `desk.css`.

## Times

Third autumn of seed a, software rendering, from the hand to the next picture: a letter typed under a sign 14–29 ms, a value written 68 ms, a told
word pointed at 1–2 ms and what follows with it, the light 20–40 ms. With 530 texts and 87,000 drawings: typing 11–21 ms, writing 48 ms,
cards 75 ms, sheets 30–55 ms, the order sheet 150 ms. The student looks at a picture in 0.1 s; the first time their gallery has to be drawn,
which takes 3 s and is said.

Rows, second autumn of seed c: 65 signs of 13 pieces, the ear built in 40 ms, each step of a sliding line weighed in 0.2 to 0.4 s in the worker while the page
goes on moving.

## What deciphering by hand taught

- The word beside a picture must lay out the told words for everything the picture may stand for, at once and without a click. One meaning
  per click hides that "oil" fits where "jar" does not.
- Words that cannot be laid under so many signs come last and faint; names of mounds that cannot are left out.
- "The same end" is as telling as "the same beginning": in seed b the word that fitted the name of its mound ended like thirty others, so
  the end was a case and the name was wrong.
- One picture gives four candidates and nothing to choose by. What decides is a second word that shares a sign, so the panel shows other
  words first, and the card of a matched word where to go on ("With its signs one can read").

## Known weaknesses

- `deal` (`src/desk/follow.ts`) gives a sign three sounds at most: long names of mounds cannot be laid under words of two or three signs.
- Figures of many strokes are broken into lines of their own in some texts (see `src/script/layout.ts`, `blocks`: the size of a heap falls
  to nothing with many rows and is negative from eleven rows on). The desk then shows words made of tally strokes.
- A law is applied only where words are compared (laws sheet), not in the panel of what follows: there the engine compares sounds as they are.
- Dragging (merge a sign, join a piece) needs a mouse; on a phone signs are merged with "the same" and pieces joined through the student.
