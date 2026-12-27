# Spec: the expedition (what the player does, and the rules)

The common ground for the specs of the ruins (`ruin.md`), the desk (`desk.md`) and the interface (`ui.md`). Everything here obeys the honesty rule: numbers may be tuned, evidence may not be made.

## The frame

It is year `presentYear`, some 2100 years after the last town was given up. The Institute sends one philologist (the player), a foreman with workers, and a student. One language of this world is still spoken, by one person. Before the player others came: visitors of the
last six hundred and fifty years, since the first languages began to fall silent, who wrote down words of languages that have since fallen silent (`history.silence` says when). The Institute is never explained.

## What lies on the table at the beginning

- **The map** of the concession: 8 to 14 mounds within some 300 to 600 km around the home of the last people, with height, extent, what a day of walking over them showed (sherds, a scratched stone), and **the names by which the speaker's people call them**. These are the ancient names, worn by all the sound laws since: `sizîzâwseʾì` in the year 5900,
  `śiɾîɾæ̂weʾì` today. Old names in the landscape are what opened Linear B, and they are the first key here too.
- **The notebooks**: word lists of three to five languages lost in the last centuries, 340 to 560 words each, taken down by people with better and worse ears (each recorder has habits: one hears no tone, one writes long vowels short). The library of the Institute has one for every language that fell silent since visitors came. Into the luggage go those whose forebears wrote in the country where one digs, and the country is chosen for having them: nobody can read a language of which nothing was left anywhere.
- **The speaker**, who learned the visitors' language as a child from the last expedition and so can translate.
- **Seven questions** from the Institute, drawn from what the ground can answer.

## The year

**Summer.** Twelve weeks, three to four teams, some money. A team digs one square of 20 m on one mound; moving it to another square costs half a week, to another mound one or two. Digging goes down through the strata; each layer of a square is recorded and gone. What comes up: inscribed pieces, pottery (counted, for the dating of layers), and the plain things of the
place. Where nothing is written nothing is found, but the layer tells its own story: a floor with a loom on it, ash and arrowheads, a metre of clean silt.
Choices: a deep narrow sounding for the order of the layers, or a broad opening of one layer for its archive; the palace that promises letters or the houses that hold receipts; the mound with the known name or the unknown one.

**Autumn.** The desk, without a clock. See `desk.md`.

**Winter.** Six evenings with the speaker. An evening is one of: *words* (a subject from `TOPICS`: ten or so words with their stories), *a sentence* (say this; what if there were two of them; what if it was yesterday), *names* (of mounds, stars, months, gods), *reading aloud* (a text is spoken with the player's present sound values; the speaker says what they seem to hear),
or *the story* (its next part: `legendOf`). The speaker has a life (family, trade, age, temper, a sense of humour), forgets, repeats, gets tired, and is right only about their own language. What they recognise in a reading they recognise by its sound alone; they can be wrong, and the more so the more eager one is.

They are old. Each winter they may not be there; nobody says so beforehand. The last evening is not marked as such. Afterwards there is a room, a box with what they left (the Institute's word list in their own hand, if they were taught to write), and their language is closed like the others.

**Spring.** Letters: the Institute (money for the next summer, by what was dug and published, not by whether it is right, which nobody knows), the rival with a reading of their own made from what the player published, somebody's question. The player may *publish*: put a reading, a date or an answer in print, with a confidence. Printed things cannot be taken back, only
corrected.

Ten years at most. The player may end earlier.

## The end

The player answers the seven questions, each with a confidence, and reads one last text aloud. Then the truth is laid beside it: chronicle beside chronicle, sound values beside sound values (both spoken), the reconstructed words beside the real ones, the story of the speaker beside the event it remembers. For each question: what was in the ground that answers it, what the player found of it, what lay one square further.
Scoring is by calibration (a proper rule), told in words, never in stars. The counter: *languages spoken: 0. Languages that can be read: n.* The world stays open in the Observatory.

## Questions

Made in `src/ruin/questions.ts`, each with 3 to 6 possible answers, the true one, and a list of *witnesses* (finds, layers, names, words of the speaker) that together suffice for somebody who can read everything. At least two independent ways to the answer, or one very plain one. Seven of these kinds, no kind twice, at least three that need no reading, at least two that need it:
who burned a layer; which people lived there before, by the names; which of two lists or accounts of a king is false, and what it hides; when something happened, by an eclipse or by synchronisms (a range of years as answer); which script comes from which; which of the languages in the ground is the mother of the speaker's; whether two languages are related and about how long ago they parted; which god is which;
where a good came from; how two kings were related; what ended the old world; what the speaker's story remembers.

## The state of a game

`src/game/types.ts`, plain data, serialisable: `seed`, the list of the player's actions (each small and dated: `{ t: 'dig', ... }`), and nothing else that cannot be recomputed. Loading replays the actions. All rules are pure functions `(game, action) -> game`, tested without an interface, playable from the command line (`play --seed a --script file`), also by an automatic player.
