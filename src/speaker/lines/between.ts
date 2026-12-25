/** What stands between two stories: a question, a silence, something one says, a word from an earlier winter. */
import type { Entry } from '../own.ts';
import { brusque, Cap, cheerful, dry, formal, gentle, mark, nameOf, sly, type Say, type Shelf, type X } from '../talk.ts';

/** The visitor asks on, as one does. */
export const PROBES: Shelf = [
  ['> And then?', 'Then it was Thursday.'],
  ['> Is that true?', 'It is how it is told.'],
  ['> And what did you do?', 'What did I do. I went home.'],
  ['> Who told you that?', 'Everybody. It was a small village. One did not have to be there.'],
  ['> How old were you?', 'Old enough to be asked, and too young to be believed.'],
  ['> And after that?', 'After that one did not talk about it. So everybody knew it.'],
  ['> May I write that down?', 'What is there to write? It is over.'],
  ['~ You have stopped writing.', 'Why are you not writing?', '> I was listening.', 'I see.'],
  ['> Was he angry?', 'He did not say anything for a year. One could not tell from it.'],
  ['> I am sorry.', 'What for? You were not there.'],
  ['> And your mother?', 'My mother said that one should eat first.'],
  ['> Did you laugh?', 'Not then. Now.'],
  ['> When was that?', 'In the year when the well was dry. Or the one after. It was dry in that one too.'],
  ['~ You laugh.', 'Yes. We did not, at the time. It was our only one.'],
  ['> Do you miss it?', 'One misses one’s teeth. The rest one gets used to.'],
  dry(['> And how did it end?', 'It has not ended. We are sitting here.']),
  dry(['> Why?', 'If I knew that it would be a shorter story.']),
  sly(['> And who was it?', 'I am not going to say. But his grandson has the shop.']),
  gentle(['> We can stop, if you like.', 'No, no. It is only that I have not said it for a long time.']),
  brusque(['> Could you say that again?', 'No.']),
  cheerful(['> And did it work?', 'No. But you should have seen it.']),
  formal(['> May I ask something?', 'You may ask. I may be tired.']),
];

/** Nobody says anything, and that is all right. */
export const QUIET: Shelf = [
  '~ For a while nothing is said. The stove does the talking.',
  '~ Tea is poured, and one waits until it can be drunk.',
  '~ A moth goes round the lamp. Two people look at it.',
  '~ The beans are finished. The bowl is shaken, and there are always a few more.',
  '~ A thread is held up against the lamp, and the needle comes to meet it. At the fourth time you are given the needle.',
  '~ Somebody goes past outside. Both listen until it is clear who it is not.',
  '~ An apple is peeled in one piece. The peel is looked at, and eaten.',
  '~ The hands lie on the table, one on the other, and then the other on the one.',
  (x) => x.dog && '~ The dog sighs. It is as if he had heard it before.',
  (x) => x.cat && '~ The cat stretches, one leg after the other, and looks at each of you as if you had said it.',
  (x) => x.land.wet && '~ It rains harder, and the pot under the drip goes over from walking to running.',
  (x) => x.land.snow && '~ Snow slides off the roof, all at once. Nobody says anything about it, and then somebody says: the roof.',
  (x) => x.land.sea && '~ One hears a boat, a long way out. It takes a long time until one does not hear it any more.',
  (x) => x.land.dry && '~ The wind tries the door, and then the window, in that order, as it has all evening.',
  (x) => `~ ${x.young.called} comes in, sits down for a moment at the end of the bench, listens, and is called to the telephone.`,
  `~ In the next room the radio is turned off. One notices only now that it was on.`,
  '~ A nut is cracked in the door. The door does not mind.',
  '~ The spoon goes round in the cup for much longer than the sugar needs.',
  '~ Something is hummed. It stops when it is noticed.',
  '~ The stove is seen to, and the ash is patted flat with the shovel.',
  '~ The glasses are cleaned with a corner of the tablecloth. It moves the butter about.',
];

/** A saying of everybody's, and who said it when. */
export const SAYINGS: Shelf<(x: X, s: { line: string; en: string }) => Say | false> = [
  (x, s) => !!x.gramps && `${Cap(x.my(x.gramps))} had something that he said. ${s.line}. ${s.en} He said it at every meal, whether it fitted or not.`,
  (_, s) => `${s.line}. ${s.en} One says that. I have never seen it happen.`,
  (_, s) => [`There is something one says: ${s.line}.`, '> What does it mean?', `${s.en} When one says it, that you must not ask me. When it is quiet.`],
  (x, s) => !!x.soul('aunt') && !!x.soul('uncle') && `My aunt always said: ${s.line}. ${s.en} And then she looked at my uncle.`,
  (_, s) => `${s.line}. ${s.en} The priest did not like that one.`,
  (_, s) => `We had to learn that before we knew what it was: ${s.line}. ${s.en} I still say it too fast.`,
  (_, s) => `When one of us cried my mother said: ${s.line}. ${s.en} It did not help. But one stopped, because one was thinking about it.`,
  (_, s) => `When somebody had died and nobody knew what to say, then somebody said: ${s.line}. ${s.en} After that one could eat.`,
  (_, s) => `${s.line}. ${s.en} I have that from my father, and he had it from his, and he did not know either.`,
  (_, s) => [`${s.line}.`, `~ You ask for it again, slowly, and get it at the same speed.`, `${s.en} It is not worth more than that.`],
  (_, s) => `I said that to the doctor. ${s.line}. ${s.en} He wrote it down. I should like to know under what.`,
  (x, s) => `${x.young.called} has that on the wall, in the other language, from a calendar. ${s.en} It is ours. ${s.line}.`,
  dry((_, s) => `${s.line}. ${s.en} There. Now you have had that as well.`),
  sly((_, s) => `If you want to seem clever here you say: ${s.line}. ${s.en} And then you look out of the window.`),
  gentle((_, s) => `My mother said this when she put out the light. ${s.line}. ${s.en} I do not know why at that moment.`),
  brusque((_, s) => `${s.line}. ${s.en} That is all there is to say about the neighbours.`),
  cheerful((_, s) => [`You will like this one. ${s.line}.`, `${s.en} You have to laugh there. No? The others laughed there.`]),
  formal((_, s) => `One said at the beginning of a meal: ${s.line}. ${s.en} The guest had to answer something. I have forgotten what the guest answers. I was never the guest.`),
];

/** A word from a winter before. */
export const RECALL: Shelf<(x: X, e: Entry) => Say | false> = [
  (_, e) => [`Do you still know what ${nameOf(e.concept)} is?`, `> ${mark(e.concept, e.form)}.`, 'You have practised.'],
  (_, e) => [`~ You are shown something, without a word. It is meant to be ${nameOf(e.concept)}.`, `> ${mark(e.concept, e.form)}.`, 'Well, look at that. In the end you will be sent shopping.'],
  (_, e) => [`${Cap(nameOf(e.concept))}, quickly.`, `> ${mark(e.concept, e.form)}?`, 'Do not ask me. Say it.'],
  (x, e) => [`I tried ${x.young.called} with one of yours. ${Cap(nameOf(e.concept))}. ${mark(e.concept, e.form)}. ${x.young.sex === 'f' ? 'She' : 'He'} did not know it, and then we both felt a little ashamed.`],
  (_, e) => [`Last time you wrote down ${mark(e.concept, e.form)}. Do you still have that?`, '> Yes.', 'Good. I only wanted to know whether it was still there.'],
  (_, e) => `You said ${mark(e.concept, e.form)} just now, to yourself, when you were taking off your boots. ${Cap(nameOf(e.concept))}. I heard it.`,
];
