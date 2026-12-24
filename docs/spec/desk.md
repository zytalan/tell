# Spec: the desk, the evidence and the student

Folder `src/desk`. Read `expedition.md` first. Tests `test/desk*.test.ts`, command `tools/commands/student.ts`, notes `docs/notes/desk.md`. Pure, deterministic, no interface. You define `src/desk/types.ts`; the interface and the game will be built on it, so make it small and clear.

The desk is where the player turns drawings into language. It must do two things honestly: keep the player's hypotheses and show at once what follows from them in every text, and say how strong the evidence is without ever knowing the truth. The student is an automatic philologist who works from exactly the same evidence. If the student can read a script with the texts of
a concession, a player can; how much text that takes is the most important number of the whole game, and you are the one who finds out.

## 1. What the desk may know

An `Evidence` object made from finds and nothing else: for each piece its site, layer, support, and its **specimens**: drawn shapes (`Glyph` as made by that hand in that year with that tool, plus damage) with line, position and legibility. No sign ids, no readings, no language names, no true dates. (Truth lives in a separate object that only scoring and tests may open; make that impossible to confuse by types.)
Besides: the present names of the mounds, the notebooks of the visitors, the words the speaker has given, the layers with their pottery, drawings of things (a pictogram that looks like a jar on a jar).

Until `src/ruin` exists (being written at the same time), make evidence straight from documents of the corpus: take the documents of a few towns, keep a random part, lose some signs.

## 2. Sorting signs

`sortSigns(specimens)`: the student's first pass: cluster shapes into sign types with `describe/distance` (`src/script/compare.ts`), incrementally as new texts come in, with numbered names (`A 17`). It makes the mistakes a person would make: lookalikes thrown together, one sign's two centuries kept apart. The player can merge, split and move. Which pieces are in the same script; direction of writing (from the ragged edge, from the
start of lines); dividers; numerals (repeated strokes before pictures).

## 3. Hypotheses

A `Notebook` holds what the player believes: values of sign types (a sound in IPA, a word sign with a meaning, a class sign, a number, a divider), in pencil or in ink; meanings of words and of endings; equations (this word of the texts = that word of the speaker or of a notebook); sound laws from one language to another in the notation of `phon/sca.ts`; joins; facts for the chronicle (this king before that one, this text in that year).
`read(text, notebook)`: the text with everything filled in: signs, sounds, words, glosses, a literal English line. Fast: a change of one value updates 300 texts in under 50 ms.

## 4. Weight of evidence

Numbers that say how far a set of hypotheses is supported, each with what chance alone would give, computed by honest permutation (deterministic seeds):
- how many words of the texts, read with these values, sound like words the player knows (speaker, notebooks, names of the places where the text was found, first), against the same texts with the values shuffled among the signs: "31 words sound like words you know; shuffled values give 9 to 15";
- whether the sums add up; whether two spellings of what must be the same word are read alike; whether an ending goes with every stem that takes its sisters; how many equations the laws explain and with how many exceptions; whether the synchronisms and the layers can be put in one order.
Never "correct" or "wrong". Similarity of forms: `similarity` and `correspondences` of `src/tongue/phon/compare.ts`, improved where needed: after two thousand years of sound laws `ôbozôô` and `pô` can be one word, and what matters is that the *same* change happens in many words.

## 5. The student

`Student` offers, on request, one piece of work at a time, with its reasons and how sure it is:
- counts by position; sign list size and what kind of script that suggests; likely vowels; numbers solved from totals (constraint search over tables);
- words in scripts without dividers (recurring strings, boundary statistics); concordances;
- words that differ only at the end (Kober's triplets), endings that belong together, signs that share a consonant or a vowel (the grid);
- candidates for names: words that cluster at one mound compared with the mound's present name; words after the class sign for persons; father and son in formulas;
- *try this*: a set of values with what would follow from it. This is a real search (anchors from names and numbers, then hill climbing or beam search over values with the evidence measure as objective, vowels and consonants constrained by the grid, sound correspondences learnt as it goes along), and it may take a few seconds in a worker;
- where to dig next: which kind of text would help most, and where in the concession such texts come from.
The *rival* is the same machine with fewer texts, other priors and more courage.

## 6. The experiment

For seeds a, b, c: take the writings of the towns around the home of the last people (`docs/spec/ruin.md` section 4 says what a concession is), 50, 100, 200, 400 legible signs-per-type levels as you see fit, and measure what share of signs and words the student reads rightly, with and without a human's anchor (tell it one or two right names), for syllabaries, consonant scripts, alphabets and logosyllabic scripts, when the language is the mother of
the speaker's, a cousin, or unrelated. Write a table into the notes and draw the consequences: how much text and which languages a concession needs, what the game must tell the player, which helps are missing. If the languages or scripts make it impossible for a silly reason (a spelling that leaves out too much, endings that hide every word), say which one.
Be inventive: this is the part of the project nobody has done before.
