# Spec: the keys (what makes an unknown script readable)

For the scripts (`src/script`), the desk (`src/desk`), the concession (`src/ruin`) and the game. Read `docs/notes/desk.md` first: it says why words alone cannot do it. A syllabary of 66 signs costs about 320 nats to fix; a listed word that occurs pays about 4. Every decipherment on Earth had something better than words: names, pictures, figures, a second script. So does this world, by its own mechanisms, and what is missing is missing because a mechanism is missing.

## 1. Pictures of what is counted

Accounts began as pictures and figures. When a script is borrowed, the *figures* go with it, and with the figures go the **goods signs**: the merchants who carried the writing went on drawing what they counted. So also in a syllabary, a consonant script or an alphabet the clerk writes *cow-s* 🐄 2: the word in sound signs, then the picture, then the figure. (Linear B: *ti-ri-po-de*, a drawing of a tripod, 2.)

- A new reading `{ t: 'goods', concept }`: not read aloud, stands between the word and its figure, only in accounts and in the lists inside contracts, treaties, merchants' letters and inventories. 15 to 45 of them for each tradition: beasts, grain, oil, wine or beer, wool, cloth, metals, vessels, timber, salt, slaves, bread ..., what *these* people count (`economy.ts`).
- They come down from the pictures of the proto-script (or are drawn new, for goods the lenders did not have) and are drawn to be recognised: they are written seldom and slowly, by clerks who may know no others, so they wear down much less than sound signs. After a thousand years a cow's head is still a cow's head, more or less. The tool leaves its mark on them all the same.
- Habits differ and drift: some offices write word, picture and figure; some leave the word out ("🐄 2") after two or three centuries, some the picture. Both together are commonest in the first centuries, in small towns and with careful clerks. Never decided per document at random: by tradition, office and time, like formulas.
- Measures belong to them (a jar for wine, a sack for grain), and the sign for *total*.

## 2. The others, and what to check

- **Names of towns on the map**: written in the texts of the town itself, in receipts (toll, seals), letters, dedications, king's titles. Check how often the name of the own town stands in its texts and how it is marked (class sign in scripts that have them; beside "king of").
- **Numbers written out** beside figures in contracts and treaties ("two, 2"), because figures can be altered. Is it so? If not, let the clerks of contracts do it where a people has law courts.
- **Bilinguals and copies**: the same names in both; the same text twice, spelled by two scribes, shows which signs sound alike.
- **A late script with few signs**: 25 letters cost 100 nats, not 320. Where a letter script and an older syllabary meet in one country, names in both open the older one.
- **Names of gods, kings, peoples and rivers**: the speaker still has some of them.
- **Relatives of scripts**: signs that were borrowed carry their sounds along.

## 3. What the desk does with them

Everything in one objective, in nats, so that weak evidence of many kinds adds up:

- `looksLike(glyph)`: the student's eye. A gallery of drawings of things (the same drawings the pictures are made from, at several degrees of wear); returns a few things with likelihoods. No access to sign numbers. A person at the table sees the same in a second.
- The word before a goods sign means that thing with a probability to be learnt from how often the same word stands before the same picture; endings (plural after figures above one) are cut off by comparing.
- Then: *the same word in the speaker's language, in the notebooks* is an equation with a prior of about the share of core words that survive (42 % after 3000 years, more for near kin), times the chance that the sounds correspond.
- An equation spreads its nats over its signs; signs in several equations must agree; corresponding sounds are learnt across equations.

## 4. What the last speaker adds

They are asked for the words that stand beside pictures first. After the first winter a school notebook may stay in their house (an evening's request, `leave the book`): in every later winter they hand it back with 20 to 45 words written down as they came, in their spelling of the other alphabet, in the order in which one thing led to another, among them words that had not come before.

## 5. Aim

For a sensible player in a concession of score 0.8 and more: first goods words in the first autumn, the name of a town by the second or third, a tenth of the running words of the main language by the fourth year, half of them by the seventh. In a concession of 0.55 less, and later. If a world cannot do it, the concession must say so (its score has to contain these keys, counted) and the game proposes another world.

## 6. More clues, and one solver for all (second round)

What the first round taught: pictures are read well (docs/notes/desk.md), but there are too few goods words with a living relative in any one summer's texts. Meaning is known in many more places; all of these are *clues* of one kind, `{ word, means: [meaning, chance][], why }`:

- **numbers said beside figures** ("two, 2", in 97 of 100 deeds): the words for one to ten, the best preserved words there are, and the speaker counts to twenty on the first evening. The figure itself is the meaning; no eye needed;
- **date formulas**: the word before a figure that never passes 30 is *day*, never 13 *month*, else *year*; the word after the total sign or before the sum is *total*;
- **pictures**: words before goods signs; measures;
- **titles**: the word that always stands beside the name of a town in display texts is *king* or *god*; *son* between two names;
- **names of mounds**: the meaning is the name itself, and the sound is known.

Equation = clue + listed word. For a set of equations the evidence is closed form: a sign that stands in several equations is aligned with several stretches of living sound; ln of the sum over its possible old values v of P(v) times the product of K(stretch | v), less the logarithm of the chance of these stretches by themselves. K, how sounds change in two or three thousand years, is general knowledge of a historical linguist: learn it from other worlds than the one at hand (aligned pairs ancestor/descendant, by features and place in the word), store it as a small table in the code, and let the laws of the language at hand
sharpen it as equations agree (regularity). Search over sets of equations (beam, or annealing on "not related" / "this list" / "that list" per clue), then words without clues whose signs are half known, then the rest. The old solver may do the last stretch.

Measure first how many clues, of which kinds, with a living relative on which list, a player's evidence holds after 1, 2, 3, 5 and 8 years on seeds a, b, c (truth side): that table decides what the concession must hold and what the speaker must be asked.

## 7. Showing the pictures

New evening `{ t: 'show', signs: { name, glyph }[] }`: the player lays drawings of picture signs before the speaker: *What is this?* They say what they see, in their own language. They see well what they know: a cow after a thousand years of clerks is still a cow, or "a goat that has had bad news", or a man with two hats. What they see comes from the drawing alone (`looksLike` with the things their people know), so they can be wrong, and are sure all the same. Up to twelve an evening; the words go into the list like all others.
