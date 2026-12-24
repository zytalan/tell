# Spec: writing systems, spelling, documents in the original

Folder `src/script` (new files; the drawing side exists, read `docs/notes/glyphs.md`) and `src/text/corpus.ts`. Contracts: `src/script/types.ts` (`Scripts`), `src/text/types.ts` (`Corpus`). Tests `test/script*.test.ts`, commands
`tools/commands/{script,doc}.ts`, notes `docs/notes/scripts.md`.

A script here is not a font. Its signs were pictures once, their sound values come from what the pictured thing was called in one language in one century, they were pinched into a second language that had other sounds, and spelling goes on writing sounds nobody
says any more. All of it must follow from the languages (`src/tongue`) and the history (`history.traditions`, `Chronicle.writingAt/writingOf`), because decipherment runs the same road backwards.

## 1. Births

**Invented** for accounts: a proto-script of 80 to 200 pictures for the goods, animals, vessels, measures, offices and places of *that* economy, with tallies for numbers in the base of that people. For two to four centuries it writes no sounds. Then the rebus: names and endings have to be written, and a
sign is used for the sound of its word. Take the actual words of that lect in that year: a sign whose word is one syllable gives that syllable; longer words give their first syllable (or, in some traditions, the first consonant with any vowel). Commonest syllables first; where several pictures would do, the easier to draw and the better known. Where no
picture has the sound, a near one is used for both, or modified. The result is a logosyllabic script of 150 to 400 signs: word signs, sound signs (many signs are both), class signs before or after the word (god, man, woman, town, wood, stone, vessel ...), sound complements.

**Invented** for display or ritual: emblems, names and titles first, fewer accounts, more careful pictures; the same road later.

**Borrowed**: the borrower takes the signs with their values as they sound to *them* (`adapt` to their phonotactics), keeps word signs and reads them in their own language, drops what is of no use, and lacks signs for sounds the lender did not have (uses near ones, or modifies). Syllabaries come from borrowing: most word signs are dropped.
A **consonant script** comes from a borrower who takes only the names: twenty to thirty pictures, each standing for the first consonant of its name in the borrower's own language. From then on every sign has a *name*. When such a script is borrowed again, the names are borrowed with it, bent into the new language, and the first sound of the bent name is the value: where the first consonant does not exist
in the new language the name begins with a vowel, and that is how a script gets vowel signs. Do it by this mechanism, not by decree. On leaf and in some brush traditions consonants keep a vowel of their own and marks change it (abugida).

**Stimulated**: somebody has seen writing and knows only that it is possible (or a few shapes): new shapes, a system worked out for the language at hand: a neat syllabary or an alphabet with a sign for each sound.

**Reformed**: a ruler or a school sets the script right: new spelling standard, superfluous signs out, missing ones in, perhaps another tool, direction, divider, word order of the sign list.

The kind of each script over time (`kind`), its tool from the country (clay, stone, reeds, wood, palm, skins of herders) and purpose, its direction, dividers and numerals follow from this. Signs inherit order (the list that children learn) from their mother script. SignIds are unique in the world; a borrowed sign is a new sign with `origin: borrowed`.
Add to the contract what is needed (`Sign.name?: Form`, `Script.order`), additive only.

## 2. Spelling

Trained scribes spell by the **standard**: words as they sounded in `soundsOf`, the year in which the spelling was fixed. Then the language moves on. After three hundred years there are silent letters; after six hundred two signs that were two sounds are one sound, and pupils confuse them. Scribes with little training write by ear. This is the player's best evidence for sound change, so it
has to be exact: get the old form from the lexeme's own history (`Speech.form(id, at)`, inflection as of then where the endings existed, by ear where not); words younger than the standard as at their birth.

Turning sounds into signs is a cheapest path: every sign value covers a stretch of the word, misfits cost by phonetic distance, and the habits of the script set the price of what it leaves out: consonants at the end of a syllable (left out, written with a borrowed vowel, or with VC signs), length, tone, double consonants, voice; vowels in a consonant
script. One algorithm serves all kinds. Then: word signs for common words in logosyllabic scripts, more in accounts than in letters, with complements for endings; class signs with names; numbers as numerals; dividers; slips by training and care (`by-ear`, `lookalike` with the drawing distance of that century, `left-out`, `doubled`).

`write` must be deterministic per document and scribe, and cheap: 100 words in a few milliseconds after warm-up.

## 3. Shapes

One `SignList` per script and tool line; `heir` for borrowers; what a scribe makes of it with `hand`. `glyph(sign, year, tool, scribe)` by replay with a cache.

## 4. Documents

`makeCorpus(writers, tongues, scripts)`: a plan becomes words (`tongues.realise` in the language of `comm` in that year, or `asOf`; register by genre: hymns and laws old-fashioned) and signs, laid out in lines for its support (a tablet has short lines and one item per line, a stela long ones, a seal three signs in a column, a jar one line around the shoulder; boustrophedon where the script does it).
Cached; `doc(id)` under 10 ms.

`doc --seed a --id n`: English, then line by line signs as transliteration (`LUGAL-ga-ar`, word signs in capitals by their meaning, class signs raised), words, gloss; and a PNG in `out/` that shows the text as written, by that hand, with that tool. `script --seed a [--id n]`: the pedigree of the scripts of a world; one script: its sign list as a PNG with values, names and origin at three dates, the spelling
standard, what it cannot write.

## 5. Judging it

Worlds usually have one to three inventions and about nine traditions. Look for: is each sign list the size its kind demands (proto 80-200, logosyllabic 150-400, syllabary 45-100, consonants 18-30, alphabet 20-36)? Do sign frequencies in 200 documents look like the real thing (Zipf-like word signs, flat syllables)? Can you follow one sign
from a picture through three scripts to a letter, and say at each step why it has the value it has? Find a word that is spelled historically, and the pupil who gives it away. Write the best finds in the notes with the commands that show them. Pictures are to be looked at, not only written.
