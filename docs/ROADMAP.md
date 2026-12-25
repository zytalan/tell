# Roadmap

Kept current so that work can resume from here at any point. Newest state first.

## Now

State on 2026-12-25, 18:20 UTC. The whole way from the seed to the reveal exists and can be played in the browser and from the command line: planet, history, 363 languages, scripts, 27 genres, ruins, concession, speaker, engine, Observatory, expedition.
What is wrong with it: **the script can hardly be read yet.** The student's solver is honest and nearly right (docs/notes/desk.md) but has too few words whose meaning shows by itself. The remedy being built is `docs/spec/school.md`: pupils' exercises (the
row of signs, numbers, wares), and what the last speaker still says without knowing what it is (the row as a children's rhyme, sheep counted in a lost language, the words at the door).
Then: balance over many seeds, a critical look at every page at three widths, tree of languages and search in the Observatory, speed of `makeTongues`, README, a build for the public.

Module notes with the exact state: `docs/notes/*.md`. Playable worlds: j, a, c, l, f, k, b (table in docs/notes/game.md).

## Milestones

| | Milestone | Done when | State |
|---|---|---|---|
| 0 | Ground rules | Kernel, contracts, specs, CLI, purity test | done |
| 1 | Foundations | The seven wave 1 modules pass their tests and somebody has read or looked at their output critically | done |
| 2 | Living languages | Lexicon, grammar, contact, names evolve over a full history; any language at any year can be printed with etymologies; a clause can be said in it | done; makeTongues takes 27 to 39 s a world, aim 12 |
| 3 | Observatory | A browser app that makes a world in a worker and lets you explore the truth: globe, time, peoples, languages, words | done but for the tree of languages, search, narrow screens |
| 4 | Writing | Scripts are born, borrowed and worn; spelling; documents of all genres from real events, in the original and in English | done |
| 5 | Ruin | Decay, strata, fragments; concession choice; questions with verified evidence | done; school rooms are being added |
| 6 | Expedition | The full year loop: dig, desk, speaker; hypotheses that propagate; saving; the ending | first versions of all pages; balance and polish open |
| 7 | The student and the rival | An automatic philologist that works from the player's evidence; used for hints, rival papers and to test that worlds can be read | sorts signs (99 % pure), sees pictures, reads names; words hardly yet; the rival prints |
| 8 | Voice, verse, polish | Spoken words in the game, poems with form, balance over many seeds, performance, accessibility, a guide | |

## Working order

Each wave: write the spec in `docs/spec/`, hand modules to subagents, review their output (not only their tests), integrate, commit, update this file.

## Open questions

- How many characters of text does a script need before it can be read with the evidence at hand? The student will tell (milestone 7); concession choice must respect it.
- Should the player be able to continue a world after the reveal in a second region?
