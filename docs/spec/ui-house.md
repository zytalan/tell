# Spec: house, letters, answers, the end (expedition interface, part three)

Folders `src/ui/expedition/{house,letters,end}/`, `questions.tsx`. Read `ui.md`, `ui-expedition.md`, `expedition.md`, `speaker.md`, `docs/notes/{ui-expedition,speaker,game}.md` first.

## 1. The house

Night paper whatever the player chose elsewhere (and gone back to theirs outside). A narrow column of large text, much black around it. No buttons in the look of buttons, no portrait, no name tag.

- **Choosing**: one sentence that is completed: *Tonight you ask about …* (the words for: the river, the flock, …), *… how one says …* (a sentence, with its changes), *… what the hills are called*, *… what this is* (the drawings from the tablets, laid out in signs), *… for the story*; *read to her from …* (a text with values: opens the piece in small); *show her the signs*; *leave the book*; *nothing. You sit.* What was asked before is a little fainter. The sentence uses the person's own pronoun from the portrait.
- **The scene**: lines come one after the other at the pace of speech; click, space or arrow for the next, again for all. `room` lines in italics and dimmer, indented; `you` short, set to the right margin of the column or with a dash; `speaker` plain and largest. Words of the language in their own cut (Gentium Plus italic, a little larger) and, when the voice is on, said aloud as the line comes (`src/voice/play.ts`, an old voice of the right sex, slow; one switch, off at first, remembered). Click any word to hear it. Real pauses: a `room` line waits longer.
- **Afterwards**: what was told, as a narrow list in the margin (word, meaning), no more; it lies on the desk in autumn anyway.
- **Earlier evenings** can be read again: a list of winters; the page is the same page.
- **When they are not there**: exactly the same page, the same column. The door is opened by somebody. Then the things in the box, one under the other. The book, if there is one, can be turned page by page: it is in handwriting-like italic with the words as they wrote them. The letter in the old signs is shown as it is: drawn signs, no transliteration; it lies on the desk afterwards like any other piece and can be read there with the player's own values, if they are right. The line at the top then reads *Languages spoken: 0*, without comment.

## 2. Letters

Spring. Letters as letters: sheets lying one on the other, the newest on top, each in the way its writer writes (the Institute with number and date, the rival long and friendly, a child in capitals if there is one). Answers to letters are the publications: *Print …* as a sentence to complete (which signs with which text as a proof; which language belongs to which; an order of layers; an answer), and how sure (words from *a guess* to *I would swear to it*, with the number behind it). What is in print lies in a row at the side with its year. The money for the summer is one line in the Institute's letter, not a counter.

## 3. The seven answers

One sheet for each question. The options stand under each other, each with a line one can draw out; all lines together are always 100: pulling one shortens the others in proportion. In words beside it: *as good as certain*, *rather this than that*, *no idea*. Beside it what the player has noted and which finds and layers belong to it (only what they linked or what lies at the places the question names). Then the last text, read aloud: voice and page only.

## 4. The end

Not a score screen: a book of a few openings, turned one by one.

1. Question by question: what you said, what was; the ways to it, what you held in hand (with the photograph), what lay one square further (shown in the plan or section of the mound).
2. The signs: your chart beside the true one; both can be heard; the ten best and the ten strangest readings.
3. The country as it was: your order of layers beside the true chronicle; the names the towns had, said aloud then and now.
4. The story: left as it was told, right what had happened, year by year.
5. Papers that would have told: what became of them.
6. The house: name, life, how many spoke in which year, a curve that comes down to one and to none.
7. *Languages spoken: 0. Languages that can be read: n.* Then: the world stays open. A link to the Observatory, on the year and the town the player dug most.

All text from `Reveal`; what is missing there, ask for in the notes, do not invent.

## 5. Checks

Every scene of a whole game can be read without scrolling back; screen reader order; the voice never overlaps itself; screenshots at three sizes of: choosing, a scene in the middle, the passing, the box with book and letter, a letter of the Institute, one question, every opening of the end.
