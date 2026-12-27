/** What is said over a sheet of signs, by somebody who has done without them. */
import { brusque, Cap, cheerful, dry, formal, gentle, He, his, number, nth, sly, type Say, type Shelf, type X } from '../talk.ts';

export const LESSON_FIRST: Shelf = [
  ['> I have brought you the old signs.', 'What for? I know what I say.', '> The ones who lived in the mound wrote with them.', 'And did it help?'],
  sly(['> These are the signs from the mound.', 'Can the tax people read them?', '> Six people can read them. A little.', 'Then we can say anything.']),
  dry(['> I should like to show you how they wrote.', 'At my age one is supposed to forget things.']),
  brusque(['> I have brought you the old signs.', 'The school has had its turn with me.', '> It will not take long.', 'That is what they said.']),
  gentle(['> Would you like to see how they wrote?', 'My mother could only make a cross. It was a good one. Everybody knew whose it was.', '~ Two plates are pushed aside for the paper.']),
  formal(['> I should like to teach you the old signs.', 'I can write. In the other language. A letter to the office takes me an afternoon, and then they do not understand it.']),
  cheerful(['> I have brought you the old signs.', 'All of them? Give me that pencil. No, the yellow one.']),
  ['> These are the signs from the mound.', 'And how do you know what they say?', '> We think so.', 'You think so. Good. Show me.'],
  (x) => ['> I should like to show you how they wrote.', x.f ? 'Move the lamp. If it is ugly I want to see it.' : 'Move the lamp. My eyes are good, it is the light that is old.'],
];

export const LESSON_MORE: Shelf = [
  ['> I have brought more signs.', 'More? How many did they have?', '> We do not know yet.', 'Then do not bring them singly, like eggs.'],
  (x) => ['Put yours away. First I do the old ones.', `~ ${x.She} draws them from memory. ${x.Hers} lips move. Two of them look the other way.`],
  ['> Some more signs, if you like.', 'I have practised. Do not look at the third row.'],
  dry(['> Some more signs?', 'If it must be. I had only just got used to those.']),
  brusque(['> More signs.', 'What was wrong with the first ones?']),
  cheerful(['> I have brought more signs.', 'At last. With those I had, one could only write about goats.']),
  gentle(['> Some more signs, if you are not tired.', 'I am tired. Show me.']),
  formal(['> Shall we go on with the signs?', 'I have ruled the lines already.', '~ It is so. They have been ruled with the edge of the bread board, which has a notch.']),
  sly(['> There are more signs.', 'I thought so. One never gets the whole bill at once.']),
];

/** What the shape of a sign is like. */
export interface Shape {
  strokes: number;
  closed: boolean;
  dots: number;
  curved: boolean;
  /** Three strokes or more that all go one way. */
  comb: boolean;
  /** The place of the sign in tonight’s row. */
  nth: number;
}

export const SHAPES: Shelf<(x: X, s: Shape, sound: string) => Say | false | undefined> = [
  (_, s, it) => s.strokes === 1 && !s.closed && !s.curved && `${it}. That is a splinter.`,
  (_, s, it) => s.strokes === 1 && !s.closed && !s.curved && [`${it}. And that is all of it?`, '> That is all.', 'I like that one.'],
  (_, s, it) => s.strokes === 1 && s.curved && !s.closed && `${it}. That one wants to get out of the door.`,
  (_, s, it) => s.strokes <= 2 && s.curved && `${it}. One could hang a coat on that.`,
  (_, s, it) => s.closed && s.strokes === 1 && `${it}. A potato.`,
  (_, s, it) => s.closed && s.strokes > 1 && s.strokes < 5 && `${it}. That is a house, and somebody has forgotten the door.`,
  (_, s, it) => s.closed && [`${it}. What is in it?`, '> Nothing. It is a sign.', 'Something round always has something in it.'],
  (_, s, it) => s.dots > 0 && s.dots < 3 && `${it}. Those are flies, there. Does one write the flies too?`,
  (_, s, it) => s.dots > 2 && `${it}. I leave one of the dots out. Nobody counts them.`,
  (_, s, it) => s.comb && `${it}. That is a rake.`,
  (_, s, it) => s.comb && `${it}. My fence, after the storm. It is the ${nth(s.nth)} one and already I know it.`,
  (_, s, it) => s.strokes >= 6 && `${it}. Who had the time for that?`,
  (_, s, it) => s.strokes >= 5 && `By the time I have drawn ${it} I have forgotten what I wanted to say.`,
  (_, s, it) => s.strokes >= 5 && [`${it}. How many strokes is that?`, `> ${Cap(number(s.strokes))}.`, 'For so little noise.'],
  (_, s, it) => s.strokes === 2 && !s.curved && !s.closed && `${it}. Two sticks. That I can do.`,
  (_, s, it) => s.strokes === 3 && !s.curved && `${it}. That is how one lays a fire.`,
  (_, s, it) => s.strokes >= 3 && s.curved && `${it}. That is somebody who sits badly.`,
  dry((_, _s, it) => `${it}. It does not look like it.`),
  gentle((x, _s, it) => `~ For ${it} ${x.she} takes a new corner of the paper, and then looks at it with ${x.hers} head to one side.`),
  brusque((_, _s, it) => [`${it}. Why?`, '> One does not know why.', 'Somebody will have known.']),
  sly((_, _s, it) => `${it}. If one does it a little wrong, is it wrong, or is it mine?`),
  cheerful((_, _s, it) => `${it}. Look at that. It has a face.`),
  formal((_, _s, it) => `${it}. I should begin that one from the left. They will have had their reasons.`),
];

/** Two signs of tonight that are nearly one. */
export const ALIKE: Shelf<(x: X, a: string, b: string) => Say | false | undefined> = [
  (_, a, b) => [`${a} and ${b}, those are the same.`, '> Not quite.', 'Then somebody should have thought of that earlier.'],
  (_, a, b) => [`Did they never mix up ${a} and ${b}?`, '> They did. We find it all the time.', 'You see. I should have been good at it.'],
  (x, a, b) => `~ ${x.She} looks from ${a} to ${b} and back, as one looks at twins when one has been told the names too fast.`,
];

/** A sound that nobody here makes. */
export const HARD: Shelf<(x: X, sound: string) => Say | false | undefined> = [
  (_, it) => ['This is what?', `> ${it}.`, 'You should have that looked at.'],
  (_, it) => `${it}. No. Nobody says that. That sign you can keep.`,
  (x, it) => [`~ ${x.She} tries ${it} three times. The third time somebody in the next room answers.`, 'Write down that I have tried.'],
  (_, it) => `They must have had another mouth. ${it}. I shall use it for something else.`,
];

/** A sound that is a word here. */
export const REBUS: Shelf<(x: X, sound: string, en: string) => Say | false | undefined> = [
  (_, it, en) => [`${it}? But that is ${en}. So that is how one writes ${en}.`, `> No, that is how one writes ${it}.`, 'That is what I said.'],
  (_, it, en) => [`${it}. That is ${en}. It does not look like it at all.`, '> It is only the sound.', 'Then they should have drawn it so that one knows.'],
  (_, it, en) => `${it}, like ${en}. That one I keep in my head, the others have to look after themselves.`,
];

/** A sign that has been taught before. */
export const HAVE: Shelf<(x: X, sound: string) => Say | false | undefined> = [
  (_, it) => `${it}. That one I have. It is on the cupboard.`,
  (_, it) => [`> And ${it}.`, 'You have brought that one already. So you do not keep count either.'],
  (_, it) => `${it}, I know. I have done it so often that it has got thin.`,
];
export const CHANGED_MIND: Shelf<(x: X, now: string, then: string) => Say | false | undefined> = [
  (_, now, then) => [`> This one is ${now}.`, `The other time it was ${then}.`, '> We have changed our minds.', 'And those who wrote it, have they been told?'],
  (_, now, then) => [`> This one we read ${now} now, not ${then}.`, 'So everything I have written with it is wrong.', '> It is spelled badly.', 'Then I am like the others.'],
  (_, now, then) => [`> ${now}. It is not ${then}, that was a mistake.`, 'Whose?', '> Ours.', 'Good. I thought it was my drawing.'],
];

export const PRACTICE: Shelf = [
  (x) => `~ ${x.She} draws slowly, and ${x.hers} tongue helps.`,
  (x) => `~ ${x.She} does each of them three times, every time larger than before.`,
  (x) => `~ ${x.She} begins at the bottom and goes up. They all get a foot that way.`,
  '~ Halfway down the page the signs begin to lean, as if the table were not level. It is not.',
  (x) => `~ ${x.She} holds the pencil as one holds a knife for potatoes.`,
  '~ The yellow pencil breaks and is sharpened with the bread knife.',
  (x) => `~ ${x.young.called} looks over ${x.hers} shoulder, says something in the other language, and is told to do ${his(x.young)} own work.`,
  (x) => `~ ${x.She} presses so hard that one can read it on the oilcloth too.`,
  '~ For a while one hears only the pencil and the stove.',
  (x) => `~ ${x.She} covers the page with ${x.hers} arm while ${x.she} does it, as children do at school.`,
];

/** The name: how many signs it has, and what one had to do. */
export interface Name {
  signs: number;
  /** A sound for which another sign had to do. */
  near?: { piece: string; sign: string };
  /** A sound for which there was none at all, and what has been drawn for it. */
  own?: { piece: string; thing: string };
  /** What it says if one reads it out, if that is not the name. */
  says?: string;
}
type NameSay = (x: X, n: Name) => Say | false | undefined;

export const NAME: Shelf<NameSay> = [
  (x, n) => `~ ${x.She} writes ${x.hers} name first. It has ${number(n.signs)} signs.`,
  (x, n) => ['> What would you like to write?', 'What does one write first?', `~ It is ${x.hers} name, ${number(n.signs)} signs, quite small, in the corner where one signs a bill.`],
  (x, n) => ['Now me.', `~ ${Cap(number(n.signs))} signs. ${x.She} counts them with the pencil, and then again with a finger.`],
];
export const NAME_OWN: Shelf<NameSay> = [
  (x, n) => !!n.own && [`~ For ${n.own.piece} there is no sign. ${x.She} thinks about it and draws a ${n.own.thing}.`, 'That one is mine. Leave it.'],
  (x, n) => !!n.own && [`You have brought me nothing for ${n.own.piece}. What do I do there?`, '> One could leave it out.', `~ ${x.She} does not leave it out. ${x.She} draws a ${n.own.thing}.`],
];
export const NAME_NEAR: Shelf<NameSay> = [
  (_, n) => !!n.near && `There is no ${n.near.piece} among them. I have taken ${n.near.sign}. It is like a left shoe, but one can walk.`,
  (_, n) => !!n.near && [`> For ${n.near.piece} we have nothing yet.`, `Then ${n.near.sign} will have to do it. It is only for a name.`],
];
export const NAME_READ: Shelf<NameSay> = [
  (_, n) => !!n.says && [`> By the signs it says ${n.says}.`, 'Then that is what I was called in those days.'],
  (_, n) => !!n.says && [`> If one reads it out, it says ${n.says}.`, `~ Somebody in the next room laughs.`, 'It is near enough. The office does worse.'],
  (x, n) => !n.says && `~ ${x.She} turns the page round, to see whether it says it from the other side too.`,
  (x, n) => !n.says && n.signs <= 4 && `That is not much, for ${number(x.age)} years.`,
  (_, n) => !n.says && n.signs >= 5 && 'So many, for me alone. The others only need one word when they call.',
];

/** What there is to see in the house since they can write. `label` is a word written with the signs there are. */
export const AT_HOME: Shelf<(x: X, signs: (c: string) => number) => Say | false | undefined> = [
  (x, n) => x.own.has('salt') && [`~ On the jar with the salt there are ${number(n('salt'))} signs in pencil. They say ${x.w('salt')}, more or less.`, 'It was always the salt. But now it says so.'],
  (x, n) => x.herd('goat') && [`~ ${Cap(number(n('goat')))} signs in chalk on the door of the shed.`, `> ${x.w('goat')}?`, 'So that they know.'],
  (x) => x.away !== undefined && `I have written a card to ${x.away.called}, with the old signs. ${He(x.away)} telephoned and asked whether I am well.`,
  (x) => [`~ The shopping list on the table is in two scripts. ${x.young.called} has brought what stood in the one.`, 'And the rest of it we shall never know.'],
  (x) => x.herd('hen') && ['~ On the calendar there are signs beside some of the days.', '> What does it say there?', 'That is where they laid.'],
  (x) => `The bill has come back. They write that they cannot read it. I have been telling them that about theirs for ${number(Math.max(20, Math.floor((x.age - 30) / 10) * 10))} years.`,
  '~ Somebody has written in the flour on the table, and somebody has wiped half of it away with a sleeve.',
  (x) => (x.land.frost || x.land.wet) && '~ On the inside of the window there are signs in the damp. They have begun to run, and now they are a script that nobody has dug up yet.',
  (x) => x.land.herd.some((h) => h === 'goat' || h === 'cow' || h === 'sheep') && 'I showed them to the neighbour. He asked what one can get for it.',
];

/** How one learnt the other letters. They say it of the school and of nothing else: what it may be good for they do not know. */
export const AT_SCHOOL: Shelf = [
  (x) => ['At school we did not get them one at a time. We had to say them, all of them in a row, the whole class at once, before anybody was given a pencil.', '> Do you still know it?', `~ ${x.Hers} lips begin at the front and get about as far as the middle.`, 'If you had not looked.'],
  ['You bring them in any order. At school they had one, and one had to be able to sing it before one was allowed to write. I could sing it for a year and did not know a single letter.', '> And then?', 'Then somebody pointed at them while we sang.'],
];

export const LESSON_END: Shelf = [
  ['Nobody will be able to read it.', '> I can.', 'Then I must be careful.'],
  dry('They could have made it easier for themselves.'),
  brusque('Now my hand is asleep.'),
  sly('So now I can write what I like about anybody, and he stands in front of it.'),
  gentle('It is odd. One puts it down, and then it stays where one has put it.'),
  formal('I should like to keep this sheet. You may copy it.'),
  cheerful('That one has turned out well. That one, not that one.'),
  (x) => x.past.parts.has(1) && x.story.part(1).title.includes('mud') && ['~ The sheet is held up to the lamp.', 'The bird has gone and is still here. I have said that sentence all my life.'],
  `~ The sheet goes behind the clock, where the bills are. Nothing has ever been lost there, only not found.`,
  'It is slower than talking. One would have to know beforehand what one wants to say.',
  (x) => x.told('board') && 'If they had shown us that at school. There one was hit for the talking, and got the wrong letters for it.',
];
