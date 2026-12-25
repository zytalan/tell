/** What is said around the long story: how one gets to it, what stops it, what it means, and why it is different the second time. */
import type { ConceptId } from '../../history/types.ts';
import { brusque, Cap, cheerful, dry, formal, gentle, he, number, sly, type Remark, type Say, type Shelf, type X } from '../talk.ts';

/** What the prelude knows: how many parts there are, the title of this one, the sentence with which the last one stopped. */
export interface Before {
  parts: number;
  title: string;
  last: string;
}
type Pre = (x: X, b: Before) => Say | false | undefined;

export const STORY_FIRST: Shelf<Pre> = [
  (_, b) => ['> They say that you know a long story.', `There is one. It takes ${number(b.parts)} evenings, and one begins at the beginning.`],
  dry(['> I should like to hear the story.', 'Which? There is only one. The others are lies.']),
  formal((_, b) => ['> Would you tell me the story?', `I shall tell it as my grandfather told it. He told it in ${number(b.parts)} evenings, and put out his pipe first.`]),
  brusque(['> The story, please.', 'All of it? Then bring something to sit on that has a back.']),
  sly(['> Is there a story?', 'There is one. The gentleman from the radio wanted it in ten minutes.']),
  gentle((_, b) => ['> I should like to hear the story.', `It has ${number(b.parts)} evenings. In between one sleeps, otherwise it goes bad.`]),
  cheerful(['> Is there a story?', 'Is there a story. Move the lamp.']),
];

/** The next part, on the evening it belongs to. The visitor knows where it stopped. */
export const STORY_NEXT: Shelf<Pre> = [
  (_, b) => ['Where were we?', `> ${b.last}`, 'There.'],
  (_, b) => [`> It stopped with this: ${b.last}`, 'It does not stop. One went to bed.'],
  (_, b) => [`> ${b.last}`, 'Yes. You say it like somebody reading a bill, but yes.'],
  gentle((_, b) => [`> We had come to this: ${b.last}`, 'Then he is still sitting there. Or she. Good.']),
  dry((_, b) => [`> ${b.last}`, 'So far, so good.']),
  formal((_, b) => ['With which sentence did I close?', `> ${b.last}`, 'That is correct.']),
  (_, b) => ['Say the end of the last evening.', `> ${b.last}`, 'If you know the end, you may have the beginning.'],
  brusque((_, b) => [`> ${b.last}`, 'I know. I said it.']),
  sly((_, b) => ['I have forgotten where we were.', `> ${b.last}`, 'So you were awake.']),
  cheerful((_, b) => [`> ${b.last}`, 'Oh, that one. That one is good.']),
  (_, b) => ['> The next part?', 'First you say how the last one ended. I had to do that too.', `> ${b.last}`],
];

export const STORY_SKIP: Shelf<Pre> = [
  (_, b) => [`> ${b.title}.`, 'It is not its turn. But well.'],
  (_, b) => [`> Could you tell this one? ${b.title}.`, 'My grandfather would have gone out. One does not start in the middle of a house.'],
  dry((_, b) => [`> ${b.title}.`, 'You want the raisins without the bread.']),
  (_, b) => [`> Tonight, ${lower(b.title)}.`, 'And what comes before it? You do not mind that? I would mind that.'],
];

export const STORY_AGAIN: Shelf<Pre> = [
  (_, b) => [`> Once more, please. ${b.title}.`, 'You have it on paper.', '> I should like to hear it again.', 'That is another thing.'],
  (_, b) => [`> ${b.title}. Again, please.`, 'Children ask like that.'],
  cheerful((_, b) => [`> ${b.title}, once more?`, 'Good. Then I can do the end better.']),
  dry((_, b) => [`> ${b.title}, once more?`, 'It has not changed.']),
  (_, b) => [`> May I hear one of them again? ${b.title}.`, 'Put the paper away first. Now you know it, now you can listen.'],
  brusque((_, b) => [`> ${b.title}. Again, please.`, 'What was wrong with it?']),
  gentle((_, b) => [`> ${b.title}, once more?`, 'That was the one I wanted as well, always. Because of the ending.']),
];

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

export interface Stop {
  /** All of these must be in the sentence that has just been told. */
  at?: readonly ConceptId[];
  /** Only in this part. */
  key?: string;
  say: Say | Remark;
}

/** What gets in the way. It comes right after the sentence it belongs to. */
export const STOPS: readonly Stop[] = [
  // -- The two sisters
  { key: 'sisters', at: ['interpreter'], say: (x) => (x.has('interpreter') ? ['> There is a word for an interpreter.', `${x.w('interpreter')}. It is only in this sentence. Until you came nobody here had seen one.`] : ['> So there is a word for an interpreter.', `No. One says ${x.w('interpreter')}, and that is only in this sentence. Until you came nobody here had seen one.`]) },
  { key: 'sisters', at: ['dog', 'threshold'], say: (x) => x.dog && '~ The dog, who has heard his word, looks up, finds that it is the other dog again, and lies down.' },
  { key: 'sisters', at: ['sister', 'other'], say: ['> Which of the two are you?', 'The one who stayed. They all are.'] },
  { key: 'sisters', at: ['divide', 'pot'], say: (x) => x.soul('rival') !== undefined && 'It was the same when they divided the house across the road. Two spoons were over. They are in the well.' },
  // -- The mud
  { key: 'mud', at: ['forget', 'wife'], say: (x) => `~ ${x.She} laughs here before the sentence is out, and has to begin it again.` },
  { key: 'mud', at: ['debt'], say: 'That is the best sentence in it. My grandfather left a hole after it, so that people could look at each other.' },
  { key: 'mud', at: ['bird', 'walk'], say: (x) => x.corn !== undefined && `~ ${x.She} walks two fingers through the flour on the table, for the bird. The prints are still there when the tea is poured.` },
  { key: 'mud', at: ['strike'], say: (x) => ['> He struck him?', x.told('board') ? 'So did the teacher. It did not help me to count either.' : 'It does not help with counting. One sees that in the story.'] },
  // -- The king who counted
  { key: 'counting', at: ['write'], say: ['> Nothing.', 'Yes. You write it down too. Exactly as he did.'] },
  { key: 'counting', at: ['wind'], say: ['> How many were there?', 'Of winds? You are one of the forty.'] },
  { key: 'counting', at: ['son', 'year'], say: 'They could count as well. That is the sentence for the family table.' },
  { key: 'counting', at: ['overseer'], say: 'That is how it goes at the office too. The one asks the next one, and the last one goes home at three.' },
  // -- The goose
  { key: 'goose', at: ['egg', 'where'], say: (x) => `~ ${x.She} laughs so much at the egg that somebody has to hold the lamp.` },
  { key: 'goose', at: ['fight', 'year'], say: ['> Seven years, for an egg?', 'There were people here who did not speak for eleven, and that was a gate.'] },
  { key: 'goose', at: ['goose', 'old'], say: 'He had sent an old one, you see. One could feel it through the feathers. The other one had felt it at once.' },
  // -- Two nights
  { key: 'nights', at: ['table'], say: '~ Somebody raps on the table, so that one knows which piece of furniture is meant.' },
  { key: 'nights', at: ['thief', 'again'], say: (x) => x.sib !== undefined && `Here ${x.my(x.sib)} always laughed. One waited for it.` },
  { key: 'nights', at: ['enemy', 'hand'], say: ['> Did he let go?', 'The story does not say. My grandmother said no.'] },
  { key: 'nights', at: ['hen'], say: (x) => x.herd('hen') && ['> Do they really do that?', 'You can try it with a blanket. But then you have to stay under it with them.'] },
  // -- The rain
  { key: 'rain', at: ['milk'], say: ['> Why milk?', 'Because she has water.'] },
  { key: 'rain', at: ['tomorrow'], say: 'That is what they said when I wanted the paper for the pension. I went three times. The third time it was a holiday.' },
  { key: 'rain', at: ['sew'], say: (x) => x.land.wet && '~ It rains through the usual place, into the usual pan.' },
  { key: 'rain', at: ['hair'], say: ['> Why was it wet?', 'You see, you ask. In the town nobody asked.'] },
  // -- The mountain
  { key: 'mountain', at: ['cough'], say: (x) => (x.dog || x.cat) && `~ ${x.She} coughs, for the mountain. The ${x.dog ? 'dog' : 'cat'} leaves the room.` },
  { key: 'mountain', at: ['goat', 'roof'], say: (x) => x.herd('goat') && 'That is true. They would.' },
  { key: 'mountain', at: ['liver'], say: ['> They asked the liver?', 'You can ask it. We ate them, with onions.'] },
  { key: 'mountain', at: ['merchant'], say: 'There was one like that here. He came with sacks after the storm and wanted to buy the roof tiles that were lying about.' },
  // -- The broom
  { key: 'broom', at: ['sweep', 'street'], say: '~ By the stove somebody lifts both feet, out of habit.' },
  { key: 'broom', at: ['old-woman', 'sleep'], say: ['> She falls asleep?', 'She is old and somebody has said: sit. You try it.'] },
  { key: 'broom', at: ['broom', 'door'], say: '~ It is so. Every evening one has stepped over a broom before this door and taken it for a broom.' },
  // -- The doors
  { key: 'doors', at: ['nail'], say: ['> Nails?', 'For the doors. You are not listening.'] },
  { key: 'doors', at: ['bread', 'eat'], say: (x) => x.own.has('bread') && '~ Bread is cut here, because there is bread in the story. Nobody says why, it has always been done.' },
  { key: 'doors', at: ['grandfather'], say: ['> Your grandfather?', 'Everybody’s. He gets about.'] },
  { key: 'doors', at: ['back'], say: (x) => x.gone !== undefined && `When my ${x.kin(x.gone)} left it was a suitcase, and ${he(x.gone)} had a string round it. A door is better. One can sleep on it.` },
  // -- The sea
  { key: 'harbour', at: ['sea', 'come'], say: (x) => !x.land.sea && ['> Have you seen the sea?', 'No. He had not either, the one who told it.'] },
  { key: 'harbour', at: ['dog', 'throw'], say: ['> They threw dead dogs into the sea?', 'Where do you put them?'] },
  { key: 'harbour', at: ['return'], say: ['> And did it?', 'Ask me in forty years.'] },
  // -- The scribe
  { key: 'scribe', at: ['price'], say: (x) => (x.herd('goat') || x.herd('sheep') || x.herd('cow')) && 'It is the same with cheese. They ask what it costs, they say aha, and they go.' },
  { key: 'scribe', at: ['read', 'dog'], say: (x) => x.dog && '~ Everybody looks at the dog.' },
  { key: 'scribe', at: ['glad'], say: ['> But he had written it himself.', 'He knew that. He was glad all the same. Is that so hard?'] },
  { key: 'scribe', at: ['brick'], say: ['> Kings, between the bricks?', 'Their names. On the tablets. One has to think a little with this story.'] },
  // -- Here
  { key: 'here', at: ['drop', 'threshold'], say: (x) => `~ ${x.She} points with ${x.hers} chin: behind the shed. So that is what has been in the tea.` },
  { key: 'here', at: ['sleep'], say: ['> Do you?', 'No. But the story does.'] },
  { key: 'here', at: ['footprint', 'read'], say: 'You could try it. That is your trade, is it not, reading what has walked over the mud.' },
  { key: 'here', at: ['jar', 'stand'], say: (x) => ['> Before which door?', `~ One has hung a coat over it for ${x.winter > 1 ? `${number(x.winter)} winters` : 'some weeks'}. There are clothes pegs in it.`] },
  { key: 'here', at: ['grandmother'], say: ['> Your grandmother’s grandmother?', 'Yes. She could not cook. That is all one knows about her.'] },
  // -- In any of them
  { at: ['priest', 'sheep'], say: 'The priests in it always need a sheep. You will see, it comes again.' },
  { at: ['jar', 'put'], say: (x) => `~ With every thing that goes into the jar ${x.she} lifts the lid of the sugar bowl and lets it down again.` },
  { at: ['road', 'follow'], say: '~ In the next room somebody says the end of it too: and followed the road.' },
  { at: ['jar'], say: ['Where was I?', '> At the jar.', 'One is always at the jar.'] },
  { at: ['man'], say: ['> What did he look like?', 'Like a man. It is a story, not a passport.'] },
  { at: ['king'], say: ['> Which king was that?', 'The one in the story. If he had a name, he should have told my grandfather.'] },
  { say: (x) => `~ The light goes out. ${x.She} does not stop, and one writes in the dark, over what is already there.` },
  { say: 'Do not write now. I cannot tell it to the top of a head.' },
  { say: '~ A neighbour comes in to borrow a ladder, hears that it is the story, and sits down until it is over, although he does not understand a word.' },
  { say: '~ Something boils over. The story waits with its mouth open.' },
  { say: ['No. Cross that out.', '~ One crosses it out.', 'No, leave it. It was right.'] },
  { say: 'You may drink while I tell. He always said that, so that he could drink too.' },
  { say: (x) => `~ ${x.young.called} comes in, says something in the other language about tomorrow, is looked at, and goes out on tiptoe.` },
  { say: ['> What was that word?', 'Which?', '> The one before the last.', 'If I stop now, somebody in it falls over.'] },
];

export const WHAT_MEANS = ['> What does it mean?', '> Did your grandfather say what it means?', '> And what is it about?', '> What did your grandfather say about it?'];

/** What the grandfather said it meant. Two or three for each part, for whoever asks twice. */
export const MEANING: Readonly<Record<string, readonly (Say | Remark)[]>> = {
  sisters: [
    (x) => x.herd('goat') && 'My grandfather said: it shows that one must not divide goats in the morning. They have not been milked.',
    'My grandfather had two sisters. He told it looking at the one, and then at the other. They sat at the two ends of the bench.',
    (x) => {
      const k = x.own.kin(x.me.born - 60).at(-1);
      return k ? `He said that the sister who went over the river is the ${k.called}. They said good day almost as we do, and one could not understand another word.` : 'He said that the one who went took the better pots.';
    },
    'He said it is about pots.',
  ],
  mud: [
    'My grandfather said: this is why one does not write down what somebody owes. He owed a good deal.',
    'He said it teaches one to look down when one walks. He found a good knife that way.',
    (x) => `He said the bird was a ${x.wild('heron') ? 'heron' : x.herd('goose') ? 'goose' : 'crow'}, and he was sure of it. There was a man who told it with another bird, and they did not greet each other.`,
  ],
  counting: [
    ['He said it is about taxes.', '> In what way?', 'In the way that they come every year.'],
    (x) => x.herd('hen') && 'My grandfather said that one should not count hens. They hear it.',
    'He said it is about sleeping. One should not do sums in bed.',
  ],
  goose: [
    ['My grandfather said it is about geese.', '> Only about geese?', 'He did not like geese.'],
    'He said the first king was right. My grandmother said the second one was. They could keep it up until the stove was out.',
    'He said: before you give a thing away, look whether it is old. After that he gave us the old shoes.',
  ],
  nights: [
    'He said that it happened here, and he could tell you which houses. The thief’s house was the one of the people he did not like.',
    'He said it is about debts. With him nearly everything was about debts.',
    (x) => x.herd('hen') && 'He said an uncle of his had one of those hens. She was never quite right afterwards.',
  ],
  rain: [
    'He said that one gives milk to whoever stands before the door, and asks afterwards. He did not do it. My grandmother did it.',
    'He said this is why one leaves the door open when it rains. Then it rained in, and there was another story, which my grandmother told.',
    (x) => x.land.dry && 'He looked at the sky when he had finished it. Then he looked at us, as if one of us had shut a door.',
    'He said it is about milk.',
  ],
  mountain: [
    'My grandfather said: there you have it, somebody coughs, and everybody knows what it means.',
    'He said that one can ask a mountain once. The second time it is rude.',
    (x) => x.land.volcano && 'He said it was that mountain there, and it had been bigger then, and we had better finish the soup.',
  ],
  broom: [
    'My grandfather said it is about sweeping. My grandmother said it is about a sickness, and took the broom away from him.',
    'He said that one must let old people sit down. He said it standing, and waited.',
    'He said: that is why there is one before the door. When I was small I thought every house had one. The others have a mat.',
  ],
  doors: [
    ['He said it shows that when one moves one takes the door along. He did it.', '~ The door to the back room does not fit its frame. One can put a hand through at the top.'],
    'He said that it is about nails. One never has nails.',
    'He said: be polite to people with doors.',
  ],
  harbour: [
    'He said that it would come back, and that is why the boat was not sold. It was a small boat and it had a hole.',
    (x) => !x.land.sea && 'He told it with his nose. He had never been there. He said it must smell like a wet dog, but large.',
    'He said that one should say goodbye to things. He said goodbye to the saw when he lent it.',
  ],
  scribe: [
    'He said that the man was a fool, who carries a letter round the town. My mother cried at this part, and he let her.',
    'He said that this was the last one who could do it. The signs, he meant. After him nobody could, and nobody noticed for a while.',
    'He said nothing. He looked whether there was a letter for him, and there was not.',
  ],
  here: [
    ['> Did your grandfather say what it means?', 'He said: this is where you go to bed.'],
    'He never said anything about this part. He went out to look at the animals.',
    'He said that it is all true except the walking.',
  ],
};

/** Why it is not as it was the last time. `was` and `is` are plain English, `n` says that it is a number. */
export interface Turn {
  was: string;
  is: string;
  n: boolean;
  concept?: ConceptId;
}
type Vary = (x: X, v: Turn) => Say | false | undefined;

export const VARY: Shelf<Vary> = [
  (_, v) => v.n && [`> Last time it was ${v.was}.`, `Today it is ${v.is}. They have had a bad year.`],
  (_, v) => v.n && [`> You had ${v.was} the last time.`, `The last time I had not counted. ${Cap(v.is)}.`],
  (_, v) => v.n && [`> ${Cap(v.is)}? It was ${v.was}.`, `My grandfather said ${v.was} and my aunt said ${v.is}. I take turns.`],
  dry((_, v) => v.n && [`> Last time it was ${v.was}.`, 'Then look for the others. I am telling a story.']),
  (x, v) => !v.n && v.concept !== undefined && x.herd(v.concept) && [`> Last time it was ${v.was}.`, 'One takes what one has in the yard.'],
  (_, v) => !v.n && [`> Was it not ${v.was}?`, `It was. But I have been thinking, and ${v.is} is better.`],
  (_, v) => !v.n && [`> The last time you said ${v.was}.`, `Did I? It has been ${v.is} as long as I live.`],
  sly((_, v) => [`> The last time it was ${v.was}.`, 'I wanted to see whether you write it down or whether you listen.']),
  brusque((_, v) => [`> The last time it was ${v.was}.`, 'And?']),
  gentle((_, v) => !v.n && [`> The last time it was ${v.was}.`, `Yes. ${Cap(v.was)} for the children, because they know that. For you ${v.is}.`]),
  formal((_, v) => [`> The last time it was ${v.was}.`, `Both are told. In the lower houses they said ${v.was}, and one did not correct them.`]),
  cheerful((_, v) => [`> The last time it was ${v.was}.`, 'Yes, it grows if one does not look after it.']),
  (_, v) => [`> There is something different. It was ${v.was}.`, `And did it hurt anybody? You see.`],
];

/** A word that would not come some evenings ago, and is in the story. */
export const IN_STORY: Shelf<(x: X, word: string, en: string) => Say | false | undefined> = [
  (_, w, en) => [`> That is the word for ${en}. You did not know it the other evening.`, `${w}. I did not know it now either. The story said it.`],
  (_, w, en) => [`${w}. Stop. That is it, what you asked for. ${Cap(en)}. It was in here the whole time.`, '~ One goes back through the notebook to the empty line.'],
  (_, w, en) => [`~ ${w}, ${en}: there is an empty line for it in the notebook, some evenings back.`, 'You see. It has been sitting in there and has not said a word.'],
];

/** The town in it, if people here still have a name for it. */
export const WHERE: Shelf<(x: X, site: string) => Say | false | undefined> = [
  (_, s) => ['> Where was that town?', `They say it is ${s}. I do not know who they are.`],
  (_, s) => ['> Is that town still there?', `${s}. There is a hill, and on Sundays people with a rug.`],
  (_, s) => ['> Where was that?', `${s}. My grandfather pointed with the pipe when he told it. But he always pointed to the same side.`],
];
