# Spec: the school, and what children still say

For the texts, the ruins, the speaker, the desk and the game. Read `docs/spec/keys.md` and `docs/notes/desk.md` first: the solver is nearly right and starves. In eight summers it finds one to three words whose
meaning shows by itself. Nobody ever got more out of the ground than from rooms where children learnt to write: they write the same things in the same order for centuries, everything they write is there
to teach somebody how writing works, and nobody keeps it, so it lies everywhere. And there is one thing that can outlive a script by two thousand years: the rhyme by which it was learnt.

Nothing in here is a gift of the game. Each key exists because of a school, a dump, a grandmother; in a world without them it does not exist, and the score of the concession says so.

## 1. What pupils write (`src/text/school.ts`)

In the order in which they learn it. Every piece is one of these; the share falls from the first to the last, as pupils drop out.

1. **The row of signs.** All signs of the script that are alive, each once, in the order of the school (`Script.order`), or the stretch of it that fits, beginning at the beginning more often than not. Small sherds: the first line over and
   over. Slips are those of children: one left out, two swapped, one twice, and then the pupil begins again.
   - *The order.* It comes down from the mother script, new signs at the end; that is there. When a syllabary gets its schools, teachers put the sound signs in rows that can be sung: one consonant, the vowels always in the same order (*tu ta ti, nu na
     ni*; the real Babylonian primer), the consonants in the order in which their first signs came. Some traditions never do it. Whichever it is, it holds from then on and goes to the daughter scripts.
   - Letters have names (`Sign.name`), and the row is said with the names. Syllables are said as they are.
   - Scripts with word signs: after the sound signs the word signs by kind, each with the way it is said beside it in sound signs.
   - Where two scripts are in use in one town, somebody has to learn both: the row of one with the other beside it, sign by sign (a tablet of thirty letters with their syllables was found at Ugarit).
2. **The row of numbers.** One to ten, the tens, hundred, each as a word and as a figure beside it.
3. **Wares.** The word, its picture (the goods sign), its measure, a figure: what every clerk has to draw one day. By kinds: beasts, what is drunk, metals, cloth. Pictures that are hard to draw come out badly.
4. **Lists of words** by field, **gods**, **roads** (all there), with the class signs and in the order of the school.
5. **Sums, sayings, one line over and over, letters home, old kings** (all there).

What they write on: never on what costs something. Clay where there is clay, kneaded again and again; elsewhere potsherds with ink or a point, flakes of stone, bones; a leaf only for the last class.

## 2. Where it lies (`src/text/school.ts`, `src/ruin`)

A school is a house in which somebody teaches for thirty years, in towns that have use for clerks; in a capital there are several. The floor of a classroom at Nippur held 1400 pieces, because the bin for old tablets stood beside the bench. So:

- `room` becomes the work of a school over its lifetime: 15 to 60 pieces, most of them one class, the same exercise in several hands, most broken or half wiped.
- *Bin and fill*: the pieces are trodden into the floor, packed into benches, used as fill under the next floor. They lie together. Those on sherds go to the dump with the ashes, some lie in streets; a sherd survives in every climate, an inked one where it is dry or was never wet and dry in turn.
- What shows: the plan of the house has low benches along the walls and a box beside the door. The foreman says what he sees ("benches, too low for grown men"), not what it means. On the grass over it lie sherds with scratches.
- Shares: among all pieces in the ground of a good concession an eighth to a quarter from schools, never a mound with nothing else. Look at the sum of documents: planning is cheap, but the archive should not grow by more than a tenth.

## 3. What is left when everything is forgotten (`src/speaker`)

Three things of a dead culture go on living in people who do not know what they are. Each is worked out from the history of the communities from which the last speaker descends, forward in time, with the real sound laws of each of the languages on the way; each can be missing.

- **What children say.** The row of signs, as it was sung in the last school of their people (or of the people who taught them to write). The last teacher died, children went on saying it at a game, for hiding, for washing hands: *it is as long as the washing has to be.* The
  sounds go through the sound laws like words, now and then a stretch that by chance sounds like a real word becomes that word (and the speaker says that a goat comes into it). Lines are lost, the end first, seldom one in the middle; two change places. Of a
  row of seventy one hears twenty to sixty. No child of the present knows it, and the speaker finds it foolish to say it aloud.
- **How one counts sheep.** Where the people changed its language on the way (`history`: shift), the old numbers may have stayed with the herds or with the stitches: *yan, tan, tethera*. One to five, ten, or twenty, in the sounds of the lost language bent by the new one.
  They know that these are numbers and use them for nothing else. If the texts are in the lost language this is worth more than all other evenings.
- **What one says at the door.** The set phrase with which letters or prayers of their ancestors began (`formulary.ts`), said when one locks up at night. The words are worn, some have turned into others; they say that it is old and means *good night*.

How they come: not by a question in a list of questions, because nobody can ask for what nobody knows of. One comes up on an evening about children, play, herding, weaving, numbers, night, or on one on which nothing is asked for; the lines of `sit` are the best place. Once it has been
said one can ask for it: `{ t: 'again', which }`, and it is said slowly, line by line, and as often as one likes, with what they think it is. `Told.rhymes: { which, lines: Form[][], says }`. Truth line for the end of the game: what it was, how old, what has been lost.

Reveal: the sheet of the speaker, or of the script, tells the way of the rhyme from the first school to the last mouth. In the Observatory too (sheet *script*: "The row", with how it was sung then, and "still said by ..." if so).

## 4. The desk

- The card of a text says what is odd about it and not what it is: *No sign stands twice in this text.* *These two texts have the same signs in the same order.* *Each line has one word and one figure, and the figures go up.*
- **The row**: a new arrangement of the sheet *Signs*, once a text of that kind is there: the signs as they stand in the row, put together from all pieces, with gaps. Beside it, when one has heard it, the rhyme, line under line. One slides a line along the row (keys, wheel, hand) and sees at once what the
  values would make of the words of the texts: how many listed words appear, which sign would have two values. One press writes the values down, in pencil. This is the best moment of the game. Give it room.
- Two scripts with rows in the same order (clay and ink, or mother and daughter): laid beside each other, one may say that sign for sign they are the same. Hands of one script become one script in this way, by the player or by the student.

## 5. The student

New equations for `joint.ts`: two rows run in the same direction, so aligning them is a path and not a choice. Row and row (same signs, two hands or two scripts); row and rhyme (sounds, through K); numbers in words beside figures, in school texts and deeds; wares beside pictures, much more certain
than from accounts because every line has one. Then growth: signs that are sure let words of the lists in, one by one, each only when the others make it nearly certain.

## 6. The score

`footholds.ts` counts what is there for a decipherer: rows (how much of the script is covered), numbers and wares in lists, and whether the speaker knows a rhyme. A concession of 0.8 should have a school on two mounds at least. The automatic player digs benches when it sees them, listens on one evening of each
winter without asking, and asks again for what it has once heard.

## 7. Aim

As in `keys.md` section 5. Measure on a, c, b, j: running words read after 1, 3, 5, 8 years, and how much of it is due to the school, the rhyme, the pictures, the names.
