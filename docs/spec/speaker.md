# Spec: the last speaker

Folder `src/speaker`. Read `expedition.md` first (Winter), then `src/tongue/speech.ts`, `src/tongue/concepts/lists.ts` (`TOPICS`), `src/tongue/sentences.ts`, `src/text/legend.ts` and `lastStory`. Contract `src/speaker/types.ts` (written; the game is built against it at the same time, so only add to it). Tests `test/speaker*.test.ts`, command
`tools/commands/speaker.ts`, notes `docs/notes/speaker.md`. Pure and deterministic, no interface.

This is the heart of the whole thing. One person still speaks a language of this world. The player sits with them on six evenings each winter. What is given is data: words, sentences, names, a story. What it is made of is a life. If the player only comes for the data, they get it, and one spring there is a letter.

## 1. The person

`makeSpeaker(world, seed)`. Everything about them follows from the history:

- **People and place**: `history.last`, its home cell, what these people live on (its economy, beasts, crops, houses, customs of burial and descent, gods), the climate and what grows and flies there. The village is `home`; what can be seen from the door is really there (a river, a coast, a volcano; the mound two hours away that is one of the concession).
- **Numbers**: the history knows how many of this people there were in every year. When they were seven, forty people spoke; the counts in what they remember are those counts. The other speakers had names, lives and deaths (make them from seeds; between birth of the speaker and now exactly as many lines end as the curve says).
- **Life**: born 68 to 84 years ago; parents, brothers and sisters, a spouse who spoke the language or did not, children who understand and answer in the other language, somebody who left; a trade; one thing they are proud of and one they regret; the last conversation they had in their own language, with whom, and what it was about. The visitor who came when they were a child is the recorder of the newest
  notebook if the dates allow it: they remember the pencil.
- **Temper**: dry, gentle, sly, brusque, cheerful, formal (one main, one under it). It chooses among variants of lines, how long they talk, what annoys them. Never a saint, never a symbol: they get bored, they like some words better than others, they have opinions on goats, they correct the player's pronunciation for pleasure, they ask questions back.
- **What the language does to them**: they dream in it; they count in it; they have nobody to be funny in it with.
- **Their end**: in the 3rd to 7th winter (drawn from age and seed), after some evening. Nobody says so before. Health shows a little, honestly and not as a signal: a cough in a winter that they survive, none in the last.

## 2. The evenings

`evening(past, now, when) -> Scene`. A scene is 6 to 25 lines, of three voices: `speaker`, `you` (few and short; the player is not given a character), `room` (what one sees and hears, one sentence: the fire, a dog, the granddaughter's radio, snow). Each evening gives real data (`told`) and something nobody asked for.

- **words** (a topic): about ten words of the topic, commonest first, not those already given, then up to 26 more of it quickly. Each has its form as it is really said; most have a remark, and remarks come from the simulation: a loan is remembered as "a coast word" (right people, if the loan is young enough to be remembered, otherwise nobody knows); a word that replaced a tabooed one, with the older word that one did not say in the
  forest; a word whose meaning moved; a word that is also a name, a hill, an animal's name; a word heard only from their mother; two words the visitor would confuse (a real minimal pair: they make you say both); a folk etymology (built from sound resemblance, therefore usually wrong; the truth is kept beside it). Some words do not come: "I had it this morning." They come back on a later
  evening, unasked, or never. Some they never knew (the people has no sea, no king, no writing); then the word is gone and they say so.
- **sentence**: one of `SENTENCES`, said by them, then with a change the player picks (many, yesterday, not, who?, you, we). Forms by `realise`. They say it as one says it, not as one asked: sometimes they answer the sentence instead of translating it.
- **names**: of the mounds, rivers and hills (as the last language has them; what they think the name means; what one tells about the place and whether one goes there), of stars and months, of gods, of people.
- **reading**: the player reads a text of the ruins aloud with their present values. Input is a list of heard forms, some with gaps. For each stretch the speaker listens for something like their own words (`compare.ts`; older words count; the more alike, the surer), with honest mistakes: chance likenesses are recognised too, with the frequency that chance gives them. They answer as somebody who hears a drunk
  or a child or a very old man speak: "That. Say that again." They never confirm a reading as such, they say what they hear. If nothing is like anything: "It is a language. It is not mine." If a sentence comes out whole for the first time, give this moment room.
- **story**: the next part of `lastStory`, as they tell it, sentence by sentence in their language and in translation, with an interruption or two, and what their grandfather said it meant. If asked again they tell it again with small differences (say which).
- **write**: the player teaches them signs, with the values the player believes in. The script of the ruins, after 2100 years. They learn some 15 signs an evening, draw them in their own way (use `hand`), and write their name first. What they think of it depends on temper. From then on they may write at home.
- **sit**: nothing is asked. The best evenings. They talk about what they like, in the order in which one thing leads to another. A rare word or two fall that no list would have asked for.

Things said come back: what was told in the first winter is remembered in the third ("I told you about the goat"). Asked for the same words again they answer, shorter. If the player never sits, never asks about them, they remark on it once.

## 3. The end of it

`alive(when)`; if not, `passing()`: how one learns of it. No music. Somebody at the door who says it in the other language; the house; what stands on the table. Then `leavings(past)`: a box. A list of words in their hand, which holds some that did not come to mind before; small things; and, if they were taught to write, **a text in the old script in their language, spelled with the values the player taught
them**, the first in 2100 years and the last. The player has to read it. It is 5 to 10 lines, made as interlingua, realised in their language, written with the taught signs by a hand that learned late (`write`-like spelling with what they know; for sounds without a sign they take the nearest, or draw one of their own). What it says comes from their life and from the evenings that
there were: not a farewell, not wise. The goats. What the word was that had not come.

## 4. How it is written

Plain, exact, short sentences; the comedy and the sorrow are in the facts. Nobody explains what it means. No metaphors about languages, no "when an elder dies a library burns". No exclamation marks. The word "last" is not used by the speaker about themselves more than once in a game.

Tone, for one temper (dry) and one evening (words, household):
> *room*: It has rained for three days. The kettle has a dent the shape of a thumb.
> *speaker*: Pot. `pfèɾò`. My mother said `pfèɾò` as if it were already broken.
> *speaker*: Spoon I will tell you tomorrow. I know there is a word. We had spoons.
> *you*: And knife?
> *speaker*: `zhîkò`. That is not ours. The river people had it and we had the hands.

Write several hundred remarks, openings, interruptions and answers by hand, each with the conditions under which it is true, arranged so that a game of thirty evenings never repeats one, and combine them with facts so that they do not read like templates. This is the bulk of the work: imagine forty different people, not one. Read whole games aloud (`speaker --seed a --game 1`).

## 5. Checks

Every word, form, name, number and event in a scene agrees with the simulation (test it for ten seeds of persons over worlds a, b, c); no line twice in a game; deterministic, and a scene depends only on `past` and `now`; forms are real forms; a scene under 150 ms after the first.
