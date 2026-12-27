# Tell

*tell* (n.) a mound made of everything a town left behind. *tell* (v.) to recount. To be able to tell: to know the difference.

A word makes a planet. Peoples settle it, and for six thousand years they farm, trade, marry, fight and move on; their languages
change by regular sound laws, borrow, split and fall silent, and some of them are written down. Then nearly all of it is lost.
One either digs in what is left, ten years long, with a notebook and the last person who still speaks one of the languages, and
tries to read it; that is the expedition. Or one walks through the true history as it was, with every word, war and tablet in it;
that is the Observatory. All of it runs in the browser, without a server.

![The languages of one world as a river: each band is a language, as broad as its speakers were many, from the year -1500 to the last speaker](docs/pictures/river.png)

*The languages of the world* c. *Each band is one, as broad as it had speakers. 251 were spoken in all, and one is left.*

![The desk of the expedition in the fourth autumn: a photograph of an inscribed piece, and what has been made of its signs](docs/pictures/desk.png)

*The desk in a fourth autumn in the world* f. *On the left the photograph, in the middle the signs copied from it, on the right what the
signs have in common.*

## Running it

    npm install
    npm run dev          # then open the address it prints

Node 22 or newer. The first page offers some worlds, and any other word makes another one. A world is made in the browser the
first time, which takes about a minute, and is kept there; the same word gives the same world on every machine, to the byte.

    npm run build        # the page for the public, in dist/: any folder will do, no server of its own is needed
    npm test             # everything; npx vitest run test/planet for one module
    npm run typecheck

Worlds can travel with the page, so that nobody has to wait for them: `npm run site` makes the page in `out/site/` with all the
worlds that the first page offers beside it. They are the same bytes that the browser would have made, packed more tightly. How that
works stands in [docs/notes/ui.md](docs/notes/ui.md), under "Worlds that travel with the page".

## What is simulated

The stages stand in a row, and each is a function of the word and of the stages before it. Nothing flows backwards.

**Planet** (`src/planet`). A grid of 41 000 cells, some 55 km apart. Plates make mountains, rain and rivers wear them down, and from
relief, wind and sea follow climate, soils, rivers and landmarks. Ores lie where the rock allows it. There is a moon, and eclipses are
computed from its orbit. *Simplified:* two seasons of steady wind and no storms; four rough drafts of each planet are drawn and the
most eventful one is taken.

**History** (`src/history`). Peoples grow, spread, split and merge in steps of 25 years; harvests, wars, rulers, marriages, sicknesses
and eruptions have their year. Goods go from where they are found to where they are wanted, along the cheapest roads. States live from the
towns they can reach, and go to war over land, an insult or a throne. Every event knows the events that led to it.
*Simplified:* people are counted, not followed; only rulers, officials, writers and their families are persons. And it always ends: something
brings writing to an end shortly before the year 6000, and one language after the other falls silent until one is left.

**Tongues** (`src/tongue`). A few hundred languages, each with its sounds, its accent, over a thousand words and a grammar. Sound laws
are written as in the handbooks and go over every word that fits, without exception; neighbours take them over from each other.
Words are made from words, borrowed with the sounds of their year, forgotten when the thing is gone, and worn down to endings.
*Simplified:* a language is the same in all mouths that speak it, there are no dialects within it and no way of speaking of the
rich or the poor; meanings come from one fixed list for all worlds.

**Scripts** (`src/script`). Writing begins with pictures of wares and strokes for numbers in the storehouse. A picture comes to stand
for the sound of its word, neighbours take signs over and hear them with their own ears, the spelling stays while the words go on
changing, and schools set it right centuries later. What a sign looks like follows from its picture, the tool, and hands in a
hurry. *Simplified:* each writing has one hand, or two where it used two materials for centuries.

**Texts** (`src/text`). Receipts, letters, king lists, treaties, curses, school exercises, 27 kinds in all, planned from what
happened in the town where they were written and composed only when somebody asks for one. A text is first a chain of
statements, then sentences in the language of its place and year, then signs, with the mistakes that this scribe would make; the English
comes from the same statements. Beside every statement about the world stands what was really the case, so that a lie is always
somebody's lie. *Simplified:* authors choose among patterns of sentences, and their style is thinner than life.

**Ruins** (`src/ruin`). Every town becomes a mound, layer by layer: floors, ash, the mud of floods, and two thousand years of rain. Every
document is followed until it is burned, wetted and used again, carried off, cut up for a wall, or lies in the ground in pieces that fit each other.
*Simplified:* a mound is a grid of squares of twenty metres; what leaves a town in somebody's bag is not followed further.

**Expedition** (`src/game`, `src/desk`, `src/speaker`). Where one may dig, seven questions, a student who really tries to read the texts and has
nothing but the evidence on the desk, and the last speaker, whose words are the true descendants of the old ones.

## The honesty rule

Whatever the player can observe was caused by the simulated past. No clue is planted, no text is written for the player, no language is a cipher of
English. When something cannot be read, the remedy is another place to dig or another question, never another tablet. This is
kept by the way the thing is built:

- The stages before the expedition do not know that there is one. It chooses among the ruins there are; it adds nothing to them.
- A sign, a break or a missing name on an object leads back to a document, that to a scribe, and that to what happened. In the
  Observatory one can go this way, and also see what became of each text: the last one ever written in the world `c` went into a
  lime kiln in 6725, for example.
- The questions of the expedition are asked only where the evidence for an answer has been found in the ground by the same code that lets the
  player find it.
- All chance comes from named streams (`src/kernel`), so that no part can disturb another. `test/purity.test.ts` refuses clocks, the
  random numbers of the browser, and those functions of `Math` that differ between machines.

What does hold in every world, because there would be nothing to do otherwise: somebody begins to write, everything written ends, one
language survives, and the Institute sends the expedition to a country where much lies in the ground.

## Looking at things from the command line

`npm run cli` lists the commands. One word through time, in the last language of the world `c`:

    $ npm run -s cli -- word horse --seed c --lect 244 --year 8337
    Ipur 244, 8337: idiu [iˈdiu]

    5542  Fododadoa 27     īdzewu  borrowed from the language of the Elyasoguni, who say īdzewu
    5648  Naakanminga 231  īdzewu  borrowed from the language of the Fododadoa, who say īdzewu
    5715  Tirurin 25       idzewu  borrowed from the language of the Naakanminga, who say īdzewu
    5748  Namtie 26        idewu   borrowed from the language of the Tirurin, who say idzewu
    6354  Ipur 244         ideu    Loss of w: Before rounded vowels w is lost.
    6532  Ipur 244         ideu    comes to mean "donkey" in place of uigʷuu
    6730  Ipur 244         idiu    Mid vowels rise: Everywhere e becomes i.

    Means "horse", "donkey".

A letter from the greatest town of the same world:

    $ npm run -s cli -- read --seed c --town 2 --genre letter-private --n 1
    [131776] Ganito-Is-Light to his wife
      letter-private on tablet, house of town 2, year 4361 day 190, people 25
        Thus says Ganito-Is-Light to my wife Ganito-Is-Great:
        Are you well?
        Is your house well?
        I send you twenty-one ounces of silver with Finding the merchant.
        It is under my seal.
        Do not weep.
        Do not hear Ganito-Remembers.
        Repair the roof before winter comes.
        Is that good in the eyes of Red?
        May I hear good news from you.

`doc --seed c --id 131776` shows the same letter as it was written, sign by sign and word by word. Sound laws can be tried out by themselves:

    $ npm run -s cli -- sca --rules "p t k > b d g / V_V; V > 0 / _#" kupa
    kupa
      p t k > b d ɡ / V_V    kuba
      V > 0 / _#             kub

Pictures go to `out/`: `planet` draws maps, `site` the section through a mound, `script` a table of signs, `tablet` an object under a lamp, `say` speaks.

## Tests

One or more files in `test/` for each module, named after it. They ask for what has to hold rather than for exact results: that rivers
reach the sea, that the parts of a broken tablet fit, that sums add up, that a word replayed law by law is the word people said, that a world made
twice is the same twice. Most of them use small planets and few years. Run those of the module you touch; the whole suite takes several minutes.
`node test/ui-built.mjs` tries the built page in a frame that allows nothing, `node test/ui-pictures.mjs` lays pictures of pages side by side.

## Where things are written down

- [docs/DESIGN.md](docs/DESIGN.md): what this is and why.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the stages, the rules for code, the contracts (`src/*/types.ts`).
- [docs/ROADMAP.md](docs/ROADMAP.md): where it stands and what is open.
- [docs/spec](docs/spec): what each module was meant to do. [docs/notes](docs/notes): how it does it, with numbers, and what has been decided on the way.
