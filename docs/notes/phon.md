# Sounds and sound laws: how the module works

Working notes of the authors of `src/tongue/phon`. The order is in `docs/spec/phon.md`, the contract (`Form`, `SoundLaw`,
`StressRule`) in `src/tongue/types.ts`. Everything other folders need is exported by `index.ts`.

## Where things are

| File | What it does |
| --- | --- |
| `segments.ts` | the table of sounds; how a form is packed into a string (one UTF-16 unit per sound: id, tone, stress) |
| `features.ts` | features asked for and changed; `distance`, `nearest`, `seg('p')`, `segs('p t k')` |
| `ipa.ts` | `ipa`, `scholar`, `plain`, `nameCase`, `parse`, `bare`, `listSounds` |
| `sca.ts` | the rule notation (read the comment at its head): `compile`, `apply`, `applyLaw`, `run` on packed words, `format`, `check` |
| `syllable.ts` | syllables, weight, `assignStress`, `describeStress` |
| `founders.ts`, `phonotactics.ts` | `foundPhonology` with fifteen flavours; `coin`, `learn`, `adapt`, `inventoryOf` |
| `profile.ts` | what sounds a vocabulary has and where they stand; every schema asks this, never the words themselves |
| `schema.ts` | how an entry of the catalogue is written: `row` for rows of sounds, `custom` for the rest; surroundings with their names |
| `laws-*.ts`, `laws.ts` | the catalogue: consonants, vowels, shape of words, accent and tone |
| `health.ts` | how hard a language is to live in: homophones, length, clusters, inventory; `strain` sums it up |
| `choose.ts` | `PhonState`, `startState`, `branch`, `withForms`, `proposeLaw`, `judge`, `advance` |
| `compare.ts` | `align`, `similarity`, `correspondences` |

## How a law is chosen

1. Every schema gets a weight from the profile: how common the change is in the world (`share`) times how many words offer the
   place for it (`reach`). Times the taste of the language (drawn at its founding, changed a little at each split), times drift
   (five or six directions in which a language keeps moving for a few centuries), times rest (what has just happened does not
   happen again).
2. Up to fourteen schemata are drawn; each writes one to four drafts of rules for the sounds this language has.
3. A draft is applied to the whole vocabulary. It must change 2 to 60 per cent of the words (more for the great shifts: `most`),
   leave no word empty or without a vowel, not make more than 5.5 per cent of the words homophones, keep the inventory between 11
   and 55 sounds, and not take back what an earlier law did (`undoes`).
4. Of the first four that pass, one is drawn; the less `strain` and upheaval it brings, the likelier.

So no rule says "a language must have t" or "words must not wear away"; the choice among attested changes does it.

## Tuning

- A change is too frequent or too rare: `share` (rows) or the number in `weight` (custom), or `rest`, the years before it is likely again.
- All languages end up alike in some way: look for a term in `Health.strain`, or a family without a counterpart. Every current of drift
  needs laws in both directions.
- Inventories: `COMMON` in `health.ts` has the share of the languages of the world that have a sound; `ease.size` is the size a
  language feels at home with, drawn per founder.
- Homophones can only become more in a vocabulary that never changes. With 3 per cent of the words replaced per century (homophones
  sooner) 6000 years end at 0 to 3 per cent; without any replacement the limit of 5.5 per cent is reached and mergers stop.

## What the numbers are (80 founders, 700 words, 6000 years, about 14 laws in a thousand years)

- A law changes 9 per cent of the words on average. About 235 of the 279 schemata are used in twenty lineages.
- Consonants 13 to 28 (median 20), vowel qualities 5 to 9, word length 4.2 to 5.7 sounds, homophones 0 to 3 per cent.
- `proposeLaw` 2.8 ms for 1200 words (bundled; about twice that under tsx), `advance` 0.6 ms, `learn` 0.7 ms.

## Things to know

- Forms are strings, but never print them: `ipa(form)`. Compare them with `===`.
- Numbers in a rule refer to groups in the environment if it has any, otherwise to the pieces of the left side.
- `V_.` is a coda, `_.` an open syllable, `_C#` a final closed one.
- A literal letter is that one sound: `i` does not mean `iː`. Classes and brackets (`V[+high]`) mean all of them.
- The catalogue writes the sounds a language has into the rules, so a rule never lists sounds that do not occur.
- Laws are applied to every form of a language. Whatever stands in `forms` must be a whole word: pieces such as endings have to be
  taken along inside words, or the edges `#` will be wrong for them.

## Left to do

- Laws that spread by contact only have the option `neighbours` (sounds of the languages around); laws taken over as such must be
  tested with `judge` by whoever proposes them.
- Prenasalised stops, clicks and voiceless vowels do not exist as sounds; mb is a cluster.
