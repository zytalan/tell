# Roadmap

Kept current so that work can resume from here at any point. Newest state first.

## Now

Wave 2. State on 2026-12-24, 17:00 UTC: the languages run over whole worlds (363 lects, 168 000 words, 7 800 laws on seed a), grammar works on toy lines, texts exist for accounts, households and merchants, sign drawing is
finished. Being worked on: tests and tuning of languages and grammar; the other 21 genres and legends; scripts and spelling (`docs/spec/scripts.md`); the WebGL side of the object renderer; voice playback.

## Milestones

| | Milestone | Done when | State |
|---|---|---|---|
| 0 | Ground rules | Kernel, contracts, specs, CLI, purity test | done |
| 1 | Foundations | The seven wave 1 modules pass their tests and somebody has read or looked at their output critically | done except voice playback and the WebGL renderer |
| 2 | Living languages | Lexicon, grammar, contact, names evolve over a full history; any language at any year can be printed with etymologies; a clause can be said in it | nearly done |
| 3 | Observatory | A browser app that makes a world in a worker and lets you explore the truth: globe, time, peoples, languages, words | |
| 4 | Writing | Scripts are born, borrowed and worn; spelling; documents of all genres from real events, in the original and in English | |
| 5 | Ruin | Decay, strata, fragments; concession choice; questions with verified evidence | |
| 6 | Expedition | The full year loop: dig, desk, speaker; hypotheses that propagate; saving; the ending | |
| 7 | The student and the rival | An automatic philologist that works from the player's evidence; used for hints, rival papers and to test that worlds can be read | |
| 8 | Voice, verse, polish | Spoken words in the game, poems with form, balance over many seeds, performance, accessibility, a guide | |

## Working order

Each wave: write the spec in `docs/spec/`, hand modules to subagents, review their output (not only their tests), integrate, commit, update this file.

## Open questions

- How many characters of text does a script need before it can be read with the evidence at hand? The student will tell (milestone 7); concession choice must respect it.
- Should the player be able to continue a world after the reveal in a second region?
