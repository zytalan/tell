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
| `rows.ts` | puts the signs of a row among the words of a school tablet, and says in English what stands there |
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
| `school.ts` (with `schoolhouse.ts`, `lessons.ts`) | school: the houses, the course, letters home, reports, wisdom |
| `songs.ts`, `myths.ts`, `signs.ts` | hymn, lament; myth; omen |
| `spells.ts`, `gifts.ts` | curse, prayer; dedication |
| `sayings.ts`, `recipes.ts` | proverb (kept by the school chapter); recipe |
| `tombs.ts`, `walls.ts` | epitaph; graffito and last-word |

`evenings.ts` (with `legend.ts`) is no chapter: it is the long story that the last speaker tells in winter.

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

## Schools

**A school is a house with a lifetime** (`schoolsOf(lore, town)` in `schoolhouse.ts`, a function of the history alone, so that the ruins can ask for it too). Towns that need clerks have
one, now and then, for 17 to 45 years, a capital up to three side by side; some generations have none, or their school left nothing. The floor is renewed every 8 to 16 years, and only the last
layers count. A school may end when the town is burnt (`end`).

**What lies there** (`schoolhouse` in `school.ts`): 15 to 60 pieces, more than half of them from the last class. Clay is kneaded again and again, so what is left over of thirty years is little;
where there is no clay children write on sherds and bones, and only the last class on something better. Every pupil goes through the course (`COURSE`): the row of signs, numbers and wares first,
then words by subject, roads, gods, sums, then lines of real texts, sayings, riddles and old letters of kings. Pupils and teacher have names inside the house (`town/house/floor/pupil3`), so their hands are the same from piece to piece.

- **A row is not a sentence.** `{ t: 'signs', row }` is an utterance that says nothing (`realise` gives no words for it); it only says which stretch of the row was set. The scribe writes the signs
  (`Scripts.recite`), `withRows` puts them among the words as tokens with `lexeme: -1`, and the English line is made from what really stands there, with what is left out or swapped. So the writers still know no signs.
- `Composition.lesson` marks lists in which numbers and wares are written with everything that helps: word, picture, measure, figure.
- Before a tradition writes sounds (`soundsFrom`) there is a row of pictures, numbers, wares and sums, and nothing else.
- Two scripts in one town: the row of one with its fellow of the other beside it (`otherWriting`).

Schools are 7 % of all documents (seed a 4263 of 60998), and the archive has grown by 5 to 8 % through them.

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

**Nobody acts after his death.** A `Small` dies, and whoever signs, owes, witnesses, laughs or is written to must still live: until
December 2026 one deed in ten had a dead man in it, which a careful reader finds out from his grave. So neighbours come from
`friends(h, year)`, the one they cannot stand from `rivalOf(h, year)`, who speaks for the house from `master(h, year)`, and whoever is
made for one story gets a life that reaches to the end of the papers (`reach`). `Chest.put` drops what the dead would write or
receive, except in a grave. A house ends with its last grown man, unless a fire ended it: then somebody lived there to the end.
Neighbours have different names from the head of the house and from each other, or the deed would not say who owes whom.

**One god under two names is one.** A people and its daughters have a god from the same forebears, with one name but two entries in
the history. `lore.sameGod` knows it, and `lore.pantheon(town, people, year)` is the list to greet and swear by.

## English

- **Things are "it".** In the interlingua a third person without a sex is a thing. A whole text (`Context.text`, set by `translate`)
  has a sentence before each pronoun; only an example sentence that stands alone falls back on "he". Goods in the plural are "they".
- Whoever takes up himself again needs a pronoun of his own: `oath(p, who, own, ...)`, `sealed(p, s, parties, ...)`.
- A sum is taken up by `sum(x)` in `economy.ts`: silver is weighed and is one thing, coins are many.
- Two kings of one name are not rare. Whoever denounces a third to a king of the same name calls him the man of his town.

## Checks

    npx vitest run test/text                     grammar of the English, facts, sums, days, lives; half a minute
    npm run cli -- archive --seed a              documents by genre over all towns
    npm run cli -- archive --seed a --town 61    by century, with titles
    npm run cli -- read --seed a --town 61 --genre king-list --n 3
