# Notes: writing systems

What `src/script` does beyond drawing (for that see glyphs.md), and `src/text/corpus.ts`. Contract: `src/script/types.ts`.

## Where things are

| File | What it does |
| --- | --- |
| `medium.ts` | what a country writes on, and with what |
| `life.ts` | one script from its first year to its last: births, the rebus, standards, reforms, tools, direction |
| `pictures.ts` | which things are drawn first; which classes of things get a sign of their own |
| `rebus.ts` | sounds from the words for pictures; signs with a mark added for sounds that have none |
| `borrow.ts`, `letters.ts` | what a borrower makes of his neighbours' signs: words, syllables, or only their names |
| `numerals.ts` | figures |
| `draft.ts`, `sounds.ts` | the script while it is being made; what a language needs to be written |
| `values.ts` | what a sign says to people who are not those who keep the script, or live later |
| `spell.ts`, `write.ts` | cheapest path from sounds to signs; the school that knows how words are spelled; slips |
| `shapes.ts`, `layout.ts` | how the signs look in a year; where they stand on the object |
| `users.ts` | which languages are written with a script, when, and by how many |

Commands: `script --seed a`, `script --seed a --id 3`, `script --seed a --trace 1187`, `doc --seed a --id 7013647 --key`,
`doc --seed a --town 107 --genre letter-private --year 4800`.
