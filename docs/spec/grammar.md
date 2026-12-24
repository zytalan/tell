# Spec: grammar

Folder `src/tongue/grammar`. You see a language only through `Speech` (`src/tongue/speech.ts`); contract of results: `src/tongue/types.ts` (Grammar, Typology, Slot, Exponent, Features, WordToken, Morph). The stubs in
`grammar/index.ts` are being called by the author of the lexicon while you work, so their signatures stay; add `inflect(speech, lexeme, features)`, `realise(us, speech, options)`, `sketch(speech)`. Tests `test/grammar*.test.ts`, command
`tools/commands/phrase.ts`, notes `docs/notes/grammar.md`.

One principle: **endings were words once, and sound laws do not know where a word ends and an ending begins.** Nobody writes an irregular paradigm into this world. A postposition fuses to its noun in the year 1240, the laws of the next thousand years
run over stem and ending as one word, and what they leave is declension classes, umlaut plurals and stems that end differently in the accusative.

The lexicon side is being written at the same time. Until it exists, test on a **toy line** (`grammar/toy.ts`): `foundPhonology`, one coined word per concept, a sound law from `proposeLaw` every 70 years, 3 per cent of the words replaced per
century, `developGrammar` once a century, for 3000 years; it implements `Speech`. Keep it: tests stay fast with it.

## 1. Inflecting

`inflect(lexeme, features)`:

- The slots of the word class, by rank; in each the most specific exponent whose `when` agrees with the features. No exponent, no morph.
- `b` = the year from which the word has had its present inflection: its birth, or the last levelling that caught it (words commoner than its `keep` escaped).
- For exponents fused after `b`: the word wore down alone until the year of fusion, then with the ending. So: stem as it was at the earliest fusion, attach the affix lexeme's form, evolve to the next fusion, attach, evolve to now. Reassign stress at each fusion with
  `stressAt`.
- For exponents already bound at `b`: the word was given the ending in the shape it had *then* in the mouths of speakers, by analogy: find a model word (an old, common word that had the ending by inheritance, whose bare stem at `b` ends most like the new stem), take
  the difference between its bare and its inflected form at `b`, and do the same to the new stem ("*dog : dogs = x : ?*"). If the model's change cannot be done to this stem, take the next model; if none fits, the commonest plain addition. Then evolve to now. `attach` for word formation works in the same way, with old
  stems of the right class as virtual models.
- `morphs`: compare the results with one, two, three endings to find where the pieces meet; when the boundary has dissolved, the pieces share a gloss (`king.GEN`), when an ending has vanished, it gets no morph but the features stay on the token. Pieces concatenate to `form`.

Cache everything per `Speech` (WeakMap or `memo`): a text asks for the same forms again and again. 100 running words in under 5 ms once warm.

## 2. Founders

`foundGrammar(rng, base)`: orders and habits with the correlations found in the languages of the world: basic order SOV 45, SVO 36, VSO 12, VOS 4, OVS 1 (rest to SOV); adposition, genitive, relative clause and auxiliary follow the verb-object order in nine cases of ten (not in ten); adjective, number,
demonstrative weakly; alignment, possession, pronoun drop (needs person endings to be sensible), copula, negation, coordination, question, relative strategy, noun classes (0 in 60 per cent) with plausible shares. No endings at the start: a founder has 1500 years before the history begins, in which
`developGrammar` gives it some.

## 3. How grammar changes

`developGrammar(context)`, once a century, returns zero to a few steps. Average cost below 0.4 ms, so keep running tallies in `speech.memo` (for example a dozen old nouns and verbs in all their forms, carried forward with `evolveAll` from step to step).

- **Fusing.** Function words that stand beside the same class of word all the time become bound: postpositions > cases (rarely prepositions > prefixes), demonstratives > articles > definite endings, plural words, possessive pronouns, subject and object pronouns > person endings (which side: where
  unstressed pronouns stand in that language), auxiliaries and adverbs > tense, aspect, mood (after the verb in OV languages, before it in VO languages), *say* > hearsay, nouns of thing, place, manner > infinitive, participle, converb, negation. Sources, targets and weights: `GRAM_PATHS` (kinds `ending` and `affix`). A word must be short and common before it
  fuses; take its actual present form, unstressed and perhaps shortened. The function word itself is then gradually replaced by a new one (the lexicon does that) or lives beside its own shadow.
- **Temper.** Families differ for long times: some pile up endings, some let them go. Derive the inclination from something stable (hash of the family, drift over centuries), push it towards loss with `learners`.
- **Erosion.** When sound laws have worn the forms of a category together (compare the tallies: how many of the forms can still be told apart), the category is lost: cases merge first in pairs (syncretism: change `roleCase` or the exponents), then altogether; the language answers with adpositions, stricter order, articles, obligatory pronouns.
- **Levelling** every few centuries: rare words go over to the living pattern, common ones stay odd.
- **Order**: slow drift with its correlates following late, so that languages in transition are inconsistent; faster under contact with a language of another order. Loss of cases favours SVO.
- **Alignment**: ergative from passives or possessed participles in the past (split-past), and back to accusative by extension; rare.
- **Classes**: arise from 'man, woman, animal, thing' as markers with agreement, merge when endings erode.
- **Word formation** (`t: 'affix'`): every language has living patterns for some of `DERIVATIONS`, from their `sources`; old ones fall silent when they can no longer be heard.

Aim, over thirty lects of the year 5000: case in about half, person on the verb in two thirds, plural on nouns in three quarters, tense endings in three fifths, articles in a third, prefixes about a quarter as common as suffixes; morphs per word from 1.0 to 3; in every language with endings at least a few paradigms a student would curse.

## 4. Saying things

`realise(utterances, speech, options)` turns the interlingua (`meaning.ts`) into `WordToken`s: all of it, for every typology. `src/tongue/sentences.ts` has 58 sentences that cover the constructions; add more where you see a hole.

- Noun phrases: order of demonstrative, number, adjective, genitive, relative clause; case and class agreement as far as the language has it; number words (`base`, `sums`; "three twenties and five"), plural after numbers or not (a habit of the language), measures ("thirty measures grain" or "of grain"), ordinals, quantifiers, apposition
  (a king's titles), coordination strategies, possession by dependent marking, head marking, linker or bare juxtaposition, possessive endings against possessive pronouns; adjectives without a noun.
- Definiteness: articles or definite endings if the language has them (first and second mention, unique things, names without, possessed nouns by habit), otherwise nothing.
- Clauses: basic order; pronoun subjects dropped or not; clitic order kept simple; roles by case, adposition or both (`roleCase`); alignment including split; copula or none; *have* as a verb or as "to me is"; negation, prohibition with its own word if there is one; questions by particle, by order, not at all; content questions; commands without subject; wishes with `f:opt`
  or an optative ending; tense, aspect, evidentials by ending, by free word (`f:fut`, `f:done`, `f:heard`), or left unsaid where the language does not mark it; passive and causative by ending, by periphrasis (*make*), or by an unspecified "they" where the language has no passive.
- Subordination: linking word before or after its clause according to order, converbs where the language has them, reported speech with or without `f:link:that`, *want to* with infinitive or with a full clause, relative clauses by relative word, participle or gap, before or after the noun, with a resumptive pronoun where a language needs one.
- Meanings without a word (a concept not `available` or forgotten): say the nearest thing by `build` as a phrase, or by the concept it drifted from; never fail and never leave an English word in the text.
- `register` near 1: archaic words, older order (verb fronted, genitive the old way round), fuller forms. `salt` chooses among real alternatives.
- Names: `speech.name(ref).form`, inflected like nouns of their sound.
- Tokens carry lexeme, concept or func, features, morphs with Leipzig glosses, `num` for numbers written as numbers (`item` and `sum` always), `utt`, `end`.

`sketch(speech)`: a description for people: word order in a sentence, the case endings with an example noun in all its forms, the verb in all persons, where the endings come from ("-ka, accusative, once *kara* 'hand', bound since 2310"), what is odd.

## 5. Command and judging

`phrase [--toy a] [--seed x --lect n --year y] [--n 12] [--all]`: the sentences with form, morphs, gloss, English, four aligned lines each; `--sketch` for the grammar, `--noun king --verb give` for full paradigms.

Read at least six very different languages from top to bottom: could a field linguist have written this page? Look for: endings that never wear, languages that are all the same underneath, words in absurd order, unmarked ambiguity that nobody would tolerate (subject and object alike in a free word order), every word being
regular. Write what you learnt in the notes.
