# Tell: design

> *tell* (n.) a mound made of everything a town left behind.
> *tell* (v.) to recount. To be able to tell: to know the difference.

## What this is

A seed makes a small planet. Peoples settle it, farm it, trade, marry, conquer, starve and move on for
six thousand years. Each of them speaks a language with its own sounds, words and grammar, and those
languages do what languages do: they change by regular sound laws, borrow from neighbours, wear old words
into endings, split, and die. Some peoples learn to write. They write receipts, king lists, letters,
treaties, curses and poems about things that really happened in the simulation, and sometimes they lie.

Then almost all of it is lost.

You arrive two thousand years after the last city fell. One language is still alive and it has one speaker,
who is old. You have about ten years, a small budget, a trowel and a notebook.

In summer you dig. In autumn you sit at the desk with what came out of the ground: signs nobody can read,
in languages nobody remembers. In winter you visit the last speaker, who tells you words and stories, and
who will listen while you try to read an inscription aloud in a voice three thousand years too young for it.
Sometimes they recognise a word.

One winter the speaker is not there any more. From then on their language is a closed corpus, like all the
others, and you work with what you wrote down.

At the end you answer the great questions about this world, and say how sure you are. Then the veil lifts and
you see what really happened.

The opening counts down: *languages spoken: 214 … 61 … 1.* The ending: *languages spoken: 0. Languages that
can be read: 4.*

## Why it is worth making

Three pleasures, in order.

1. **Nothing is faked.** Every word has an etymology that actually happened. If two languages share a word for
   tin, it is because somebody carried tin over a pass. If a king's name has been chiselled off a stela, a
   usurper in the simulation had a reason. If the scribes of one town confuse two signs after year 3400, it is
   because two sounds merged in their mouths. The player can reason from trace to cause because there was a
   cause.
2. **Real methods work.** Sign frequencies, Kober's triplets, bilinguals, numeral checks, the comparative
   method, seriation, synchronisms, eclipse dating. The game never needs to tell you the rules, because the
   rules are how evidence behaves.
3. **You can be wrong, and know how wrong.** The true history exists and stays hidden until the end. Scoring is
   about calibration: a confident mistake costs more than an honest doubt.

## The honesty rule

This is the design constraint that outranks the others.

*Everything the player can observe must be caused by the simulated past through a mechanism the player could in
principle reason about.* No hand-placed clues, no random "mystery" strings, no languages that are ciphers of
English. When a puzzle would be unsolvable, the remedy is to choose where the player digs (the concession) or
which question is asked, never to plant evidence.

Two consequences:

- Texts carry an explicit record of what their author knew, believed and wanted others to believe. A false
  statement in a text is always a lie, a mistake or a legend *by somebody*, and the engine can say which.
- The truth is always one keypress away for the developer (and for the player who chooses to spoil it), in the
  **Observatory**: the whole planet, all of its history, every language with every sound law and etymology.

## The player's year

Each season-year has three parts. A game is about ten years; a year should take ten to twenty minutes.

**Summer: the dig.** The concession is a region with eight to fourteen mounds. Choose a site, choose trenches on its plan,
decide how deep to go. The section drawing grows layer by layer: floors, ash, silt, robber pits. Objects
appear with their context. Digging destroys, so context is recorded once. Money and weeks are limited.

**Autumn: the desk.** Inscribed objects are photographed under a light you move by hand, because worn signs
only show when the light rakes across them. You sort signs into a sign list, count them, notice which only
begin words, find the numerals because the totals add up, assign sounds and meanings as hypotheses, and
watch every other text in that script change as you do. Fragments that belong together can be joined.
Languages are compared: line up words that may be cognate, propose sound laws, and see how many words they
explain. Slowly a chronicle forms: who ruled where, in what order, who burned whom.

**Winter: the speaker.** You have a handful of evenings. On each one you can ask about words (choose a topic,
get ten or so), read a text aloud, or ask for the next part of the long story. The speaker's tongue is a true
descendant of one of the languages in the ground, some two thousand years removed. When you read well, they
recognise words, and that is the only outside confirmation you will ever get. The story is a real folk memory of a
real event, worn down by eighty generations of retelling. The speaker ages. They die in a winter
nobody announces in advance.

**The great questions.** At the start the Institute gives you seven questions about this world. They are chosen
because the answers are in the ground: *Who burned the third city at …? What language was spoken on the coast before the
kings came? Which of the two king lists is lying? When did the script change hands, and which way? What ended
it all?* You answer them at the end, each with a confidence.

**The reveal.** Your chronicle beside the true one. Your sound values beside the real ones, played aloud. Your
reconstruction beside the proto-language. Where you were right, where you were wrong, and where nobody could
have known, because the only copy went into a lime kiln in year 5120.

## Progress without a hint button

- *Internal consistency* is always visible and never says "correct": how many words of a text have a reading,
  whether the sums add up, how many cognate sets your sound laws explain, whether a reading contradicts another.
- *The speaker* confirms what they recognise, in batches, while they live.
- *Your student* does the drudgery (counting, sorting, concordances, first-pass sign matching) and, if asked,
  says where they would look next. The student is an actual solver working only from the evidence the player has,
  and can be wrong.
- *A rival* publishes competing readings now and then. They come from the same solver with different priors and
  less data. Some are right.

## The world, briefly

- **Planet.** A geodesic grid with tectonics, climate, rivers, minerals, and a sky with a moon whose eclipses can be
  computed. Eclipses matter: a text that mentions one can be dated absolutely.
- **Peoples.** Foragers, farmers, herders, sailors. Farming spreads and carries languages with it. Towns grow on good
  sites, become cities, fight, unite, collapse. Named rulers with families, temperaments and grudges. Gods that
  travel and change names. Trade in tin, salt, dye, timber, wine. Drought, plague, eruption.
- **Languages.** Sounds as feature bundles; sound laws written in the notation linguists use and applied without
  exception; words with ancestry; endings that were once words; grammar that drifts; borrowing that follows contact.
- **Scripts.** Born from accounting and pictures, shaped by the material (wedges in clay, straight cuts in wood, loops on leaf),
  simplified by tired hands, borrowed by peoples whose sounds they do not fit.
- **Texts.** A clause-level meaning is realised in the language of that place and year, spelled by a scribe with some
  amount of schooling on an object with some chance of surviving, and rendered in English for the reveal.
- **Ruin.** Climate, rivers, fire, reuse, robbers. Fire is kind to clay. Damp is not kind to anything else.

## What it should feel like

Quiet, exact, a little cold in the hands. Closer to a good museum basement than to an adventure film.

- **Two surfaces.** The *paper* world (survey maps, sections, sign lists, cards, letters) and the *photographic*
  world (objects on black under a raking light). They never mix on one surface.
- **Paper** is a cool, faintly green ledger grey, not cream. Ink is near black. Drawings carry technical lettering of
  the kind old site plans were lettered with. Running text and all phonetic transcription share one typeface with full IPA
  support (Gentium), because that is the face linguists have lived in for decades.
- **One accent colour, and the ground chooses it.** Every world's accent is a pigment that can be mined inside the
  concession: malachite green, lapis blue, cinnabar red, orpiment yellow, ochre when there is nothing better.
- **Sound.** Dead languages are spoken aloud by a small formant synthesiser built from the same phonetic features as the
  sound laws. It should sound like a voice behind a wall, never like a robot reading.
- **Language in the interface** is plain. It never congratulates. The speaker is a person with a sense of humour and not
  an oracle.

## Modes

- **Expedition**: the game.
- **Observatory**: the truth. Spin the globe, scrub through time, watch peoples and languages move, open any
  language and read its lexicon with etymologies, its sound laws, its grammar and its texts; open any script and see
  each sign's pedigree. Opens after an expedition ends, or at once for people who say they don't mind.

## Things this is not

- Not a language-learning app, not a cipher puzzle book, not a 4X game.
- Not photoreal. Objects should look real; the rest is drawing.
- Not dependent on a server or on an AI model at run time. A seed and a browser are enough.
