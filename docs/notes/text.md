# Texts: how the authors work

Working notes of the authors of `src/text`. Keep current. The order is in `docs/spec/text.md`, the contract in
`src/text/types.ts`, the interlingua in `src/tongue/meaning.ts`.

## The idea

A document is planned cheaply and written only when somebody asks for it. Planning goes town by town and leaves a `Note` for
each document (when, where, who, a function that writes it). Writing gets a `Scene` (everything the writer can see from where
he sits) and a `Page` (utterances, a title, and beside each statement about the world what was really the case).

Nothing about a town may depend on whether another town was asked for before. That is why all chance hangs on names:
`desk.rng(...)` for planning is forked by town and purpose, `scene.rng` by the key of the note, a person's by his id.

## Where things are

| File | What it does |
| --- | --- |
| `index.ts` | `makeWriters`: runs the chapters over a town, numbers the notes, composes |
| `desk.ts` | `Desk` (planning), `Note`, `Scene`, `Times` (what goes on in a town in a year), which genre a tradition is ready for (`LAG`), what it is written on, who holds the pen |
| `page.ts` | `Page`: `say`, `line`, `sum`, `claim`; the evidentials are filled in at the end |
| `say.ts` | the little language sentences are written in: `did('give', X, silver, r(Y), at(town))` |
| `lore.ts` | questions to the history asked again and again: writing spans of a town, gods, the day of an event, the medium of a tradition, its classical language |
| `folk.ts`, `names.ts` | townsfolk: households, officers, eponyms; how ordinary people are called; names in plain English |
| `economy.ts` | prices, measures, money, rations; a function of place and year, so that letter, law and receipt agree |
| `formulary.ts` | set phrases (`Usage`: which variant a school uses in which century) and the parts of letters and deeds made of them |
| `tidings.ts` | an event in words, from somebody's point of view (`tale`, `Eye`) |
| `past.ts` | what a palace remembers: deeds of a reign, who won, how it looks from this side, lies about it |
| `gods.ts` | titles, praise in couplets, curses, gifts, by the domain of the god |
| `english.ts` | the interlingua in English |
| `corpus.ts` | the text in words and signs: hands the words to the scribe with what he has to know (see scripts.md) |
| `counted.ts` | which words of a line are a number, a measure and what is counted, so that the clerk can draw it |
| `keys.ts` | what a decipherer has to hold on to, counted over documents; knows the truth, so it is for commands only |

Chapters (each a function of a `Desk`, registered in `index.ts`):

| Chapter | Genres |
| --- | --- |
| `accounts.ts` | receipt, ration-list, inventory, label: rooms of palaces, temples, gates, workshops with a staff of their own |
| `households.ts`, `deeds.ts`, `letters.ts` | contract, letter-private: two to six stories for each house, and the papers they leave |
| `merchants.ts`, `trade.ts` | letter-merchant: affairs worked out from the house, both halves of the correspondence |
| `kings.ts` (with `past.ts`) | royal-inscription: who I am, what I did, what I built; the apology of a usurper; the text of a lost battle |
| `chronicles.ts` | king-list and annals. `listsOf(d, polity)` works out per state who keeps a list and why it is wrong: clerk, house, temple, heirs |
| `courts.ts` | letter-royal between courts: the mail of a pair of states is worked out once (`mailOf`) and lies in both capitals |
| `orders.ts` | letter-royal within a state: governor to king and back |
| `treaties.ts` | treaty, one copy in each capital; the twins differ in wording, because each side has the other ask for peace |
| `laws.ts` | law (a people has its stable paragraphs, a king his additions) and boundary (frontier, grant, stone of a field) |

## Notes and pages

- `Note.key` is unique in the town and carries all chance of the text. `copy: { at, key }` names the original in this or another
  town; a copy draws the same numbers, so it is the same text. `plansOf` turns it into `copyOf`.
- `Note.from`: written elsewhere and kept here, like most letters. The scene is then that of the other town.
- `Note.model`: a copy made long after the original, by a pupil or a restorer: the words are of the model's town and year, the hand,
  the medium and the spelling of the copyist.
- Keys say what a thing is, so that a key can be looked for: `kc…` and its like are king lists, `y` annals, `r{lo}.{hi}/…` the mail of
  two states with `/a` for the answer and `/draft` for the draft, `o{town}/…` that of a governor, `x{event}` treaties, `l{event}` laws,
  `f{event}` frontiers, `g{year}` grants.
- `also` and `asOf` are the further languages and the old-fashioned one; `comm` the first language when it is not that of the clerks.
- `desk.add` drops notes in years without writing, before the tradition is ready for the genre, or after the town was given up.
  A chapter need not check that.
- A claim belongs to the utterance before it: `p.say(...).claim('quantity', 'inflated', truth, { event })`. Whoever lets an author
  lie, err or keep silent must say so with a claim. `true` claims are for the questions of the game: what a text can prove.

## Usage: why unknown writing can be read

`f.one('slot', [variants])` returns the variant of a phrase that is usual in this tradition, for this people, in this year. A phrase
changes every 260 years on average and is inherited with the script and by daughter peoples. Within one time and place it is
rigid. So everything that is a formula goes through `one` (or `f.titled` for the string of royal titles), and everything
that is news goes through `rng`. Never put chance into a formula or a formula into a story.

## What helps to read a text, and why it is there

- **The ware is drawn** in the genres in which clerks count: accounts of all kinds, contracts, treaties and merchants' letters (`LISTS` in `corpus.ts`).
  `countedIn` matches the words of a line with what the sentence counts; if number and noun are not found close together nothing is drawn.
- **Numbers of deeds are said in words** and written as a figure as well, where there are law courts, that is in states that are more than a chiefdom.
- **The place stands beside the date** (`dated(p, year, day, town, deed)` in `formulary.ts`) where a king has more than one town: in deeds
  always, in accounts by the custom of the tradition, first, last or not at all. A town that is its own state has no need of it.
- A contract without witnesses says nothing about witnesses.

## Townsfolk

`folk.houses(town)` are the families whose papers were kept, `folk.officer(seat, office, ...)` who held a post in a year,
`folk.eponym(polity, year)` who gave his name to a year. A `Small` has a name, dates, a trade, a father and a `Tone`: how he
talks. Persons of the history appear through `lore.great(id)`.

## Checks

    npx vitest run test/text                     grammar of the English, facts, sums, locality; under half a minute
    npm run cli -- archive --seed a              documents by genre over all towns
    npm run cli -- archive --seed a --town 61    by century, with titles
    npm run cli -- read --seed a --town 61 --genre king-list --n 3
