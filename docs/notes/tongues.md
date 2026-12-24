# Notes: the tongue stage

How the living languages are made, in which state the code is, and what the numbers say. The order is `docs/spec/tongues.md`, the contract `src/tongue/types.ts`.

## How it works

`makeTongues(planet, history)` in `src/tongue/index.ts` runs `drive.ts`, which leaves an `Archive` (`store.ts`): every word that was ever made (`Words`, columns of numbers and one list of forms), every sound
law, accent rule and grammar change, and for each lect a log of innovations `[year, code, a, b, c]`. Everything else is worked out from the archive when somebody asks.

| file | what it does |
|---|---|
| `lects.ts` | one lect per `SpeechSpan`; who is whose daughter, when it was born and when it fell silent |
| `circumstances.ts` | what the history means for speech: techniques and institutions that need words, country, who meets whom, who taught what |
| `drive.ts` | the run: steps of 25 years, one moment per lect and step; laws first, then words, once a century grammar and repairs |
| `words.ts` | `Smith`: founders' vocabulary, new words for old, compounds, derivations, clippings |
| `contact.ts` | `Contact`: loans, calques, laws that spread, what a substrate leaves |
| `living.ts` | `Living`: a lect at one moment, and `apply`, the one function that carries out an innovation; it is also the `Speech` the grammar sees |
| `replay.ts` | any lect in any year: a copy of the mother at the birth, then the log again |
| `babel.ts` | `Babel implements Tongues`: the questions |
| `tables.ts`, `shape.ts`, `run.ts` | the dictionary by number; joining, clipping and accenting forms; laws over many words |

Time: founders speak from the year -1500 (`DAWN`). A lect has one moment in each step of 25 years, at a year of its own. In one year all laws come before all words, so a word borrowed in a year has the
donor's form after that year's law. A daughter inherits everything up to and including the year of its birth.

`advance` recomputes the accent rule of a lect from its words; it never moves the accent of a word. So the forms change by sound laws only (accent shifts are laws too), and `evolve`, the replay and
the driver need nothing but the list of laws of a line of descent.

## State

Written: lects, living state, driver, replay, founders, replacement, loans, calques, spreading laws, substrate, grammar steps. To do: names, etymology, commands, tests, tuning.
