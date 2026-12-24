# Spec: who writes what, and what it says

Folder `src/text`. Contract: `src/text/types.ts` (`Writers`, `DocPlan`, `Composition`, `Claim`); meaning: `src/tongue/meaning.ts`; words you may use: the ids of `src/tongue/concepts` (nothing else; a test must check every concept in
thousands of composed texts); history through `Chronicle` (`src/history/query.ts`) and `src/history/types.ts`. Tests `test/text*.test.ts`, commands `tools/commands/{read,archive}.ts`, notes `docs/notes/text.md`. Languages and scripts do not exist yet for you and need not: you deliver
meaning and English. Names in English come through a function `(ref: NameRef) => string` (the command can use `Glosses` from `tools/commands/history.ts`, "White-Hill").

What a player digs up are these texts, and everything they learn about this world they learn from them. They must read like the real thing: receipts that add up, letters that begin with a greeting formula and end in a reproach about copper, king lists with an
interest, treaties whose curses are longer than their terms. Real corpora to keep in mind: Old Assyrian merchant letters, Linear B tablets, Ur III ration lists, Amarna and Mari letters, Hittite treaties and annals, the Sumerian king list, Assyrian royal inscriptions, Egyptian tomb autobiographies, Phoenician
sarcophagi, Greek curse tablets and ostraca, the letters from Lachish and the last tablets of Ugarit and Pylos.

## 1. Who writes

A town writes when a tradition is used there (`writingAt`), for the purposes that tradition and age allow: first accounts or display only, letters after generations, literature later. `plansOf(town)` makes its documents for its whole literate life, from what was there: palace, temples, quarters of foreign merchants, workshops, a school, tombs,
gates; more in good times, a thinning before the end, and the last weeks of a sacked town dense and dated. A capital writes a few hundred to two thousand documents worth mentioning, a small town ten to fifty. Deterministic and local: a town's plans depend on nobody having asked for another town's.

**Townsfolk.** History only knows the great. For the small, invent households per town: families over generations with professions, neighbours, debts and quarrels, named by `NameSeed`s that fit their people (`NameRef` kind `small`), merchants with a partner in another town, a scribe who trains his nephew. They return from tablet to tablet, so that
prosopography works: an archive is a family with a story (a marriage, a loan that goes bad, a law case), not a heap of receipts. Officials come from the history where it has them (`courtOf`).

**Languages** of a document (`versions`): that of the writer's people or of the state; two or three for treaties, for inscriptions of kings over several peoples, dedications of foreign merchants, school lists; an old-fashioned language (`asOf`) for hymns, laws and rituals of learned traditions; the
language of a prestigious neighbour for letters between courts.

**Support** and `care`: from the tool of the age, wealth and purpose: accounts on clay or sherds, letters on clay, wood, skin or papyrus, display on stone. Copies: treaties exist in both capitals, laws and school texts in many copies, letters as drafts and as sent ones (`copyOf`).

## 2. What they know and what they want

An author writes from what was known at that place and time (`eventsKnownAt`), with an interest. Kings claim victories in battles they lost or leave them out, inflate the dead, leave out the usurper before them or count his years as their own; a list makes two parallel dynasties follow each other; a son says he found the temple in ruins; merchants plead poverty; the loser's letter tells the other side. Every such statement gets a `Claim` with what was
really the case. Where two sources disagree, there is a reason, and the engine knows it. Private receipts do not lie, but they contain slips (a sum that is out by one, one time in forty).

## 3. Forms

Each genre is a small grammar of its own in code, not a template with blanks: which parts there are, which may be missing, in which order, how long. Each writing tradition and people has its **formulary**: how a letter opens, how a king is introduced, how a curse runs, which epithets the gods have, how a sale is worded, how dates are given (`Calendar`: regnal years, eponyms, events, eras). Formularies are inherited, borrowed with the script,
and drift slowly with the centuries, one phrase at a time, so that a tablet can be dated by its greeting; within one time and place they are *rigid*, because repeated phrases with changing names are how unknown scripts get read.

All 27 genres of `GENRES`, among them:
- *receipt, ration-list, inventory*: numbers, measures, goods of that town's economy, names, a total with its own word, a date.
- *letters*: royal (requests, threats, gifts counted, sick physicians, brides), private (health, money, quarrels, longing, news), merchants (prices, donkeys, tax, textile quality, partners who do not answer).
- *king-list, annals, royal-inscription, dedication, treaty, law, boundary*: from the actual reigns, wars, buildings, terms; laws reflect the customs and the prices of that economy.
- *epitaph* (with the life of that person), *curse, prayer, hymn* (the god's domain and symbol), *lament* (over the actual city), *omen* (eclipses, comets, new stars, births, with what then happened; these make absolute dates possible, so sky facts must be exact).
- *myth*: see below. *school*: sign lists are for the script stage, but word lists by field, copied proverbs, bilingual lists are yours. *recipe, proverb, graffito, label*.
- *last-word*: written when a place had days left. They do not know it. Watchers on the wall, a letter that was never sent, an order for bread for men who did not come back.

**Verse**: hymns, laments, myths and some epitaphs are in lines with parallelism (say it twice, differently; the second time name the god), refrains, numbers going up. Metre is for later, but keep lines as utterances of similar weight.

## 4. Legends

`legendOf(events, years, rng)`: what becomes of an event when it is told for `years` without writing. Take a chain of causes from the history and wear it: names fall away or turn into what they meant, numbers become three, seven and forty, two kings become one, the cause turns into an insult or a god's anger, a drought becomes a goddess who
left, the narrators' own ancestor gets the good part, places move to a hill people can point at, an explanation for a thing in the landscape or a custom is added. Return the utterances and, for each motif that survives, the event it goes back to and what was changed. Used for myths in old texts and later for the long story of the last speaker, which has to fill
several evenings (six to ten parts of 10 to 20 sentences each, each part a unit with an end that makes one want the next).

## 5. English

`english(utterance, names, context)`: from the same meaning to English that a good translator of such texts would print: sober, idiomatic, correct agreement, tense, articles, relative clauses, possessives, plurals, "who" and "that", number words up to twelve in prose and digits in accounts. `src/tongue/sentences.ts` has 58 pairs that must come out word for word (change a pair only if the English
there is wrong). The concept table has the word forms and prepositions. Context carries over a text: second mention, pronouns, no "the king the king". Never an exclamation mark.

## 6. Commands and judging

`archive --seed x --town n [--from --to]`: what is in the archives of a town: counts by genre and century, then titles. `read --seed x --town n [--genre g] [--year y] [--n 5]`: composed texts in English with their claims (`! says 12 000 dead; there were 900`). `read --legend event`.

Read fifty texts of ten genres in full. Ask: would I know which town and century this is from? Do two letters of one merchant sound like one man? Is there anything only a machine would write? Are there lines one would want to quote? Texts should be short more often than long: most tablets have five to fifteen lines.
