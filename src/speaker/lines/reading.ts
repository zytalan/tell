/** What is said when somebody reads to them out of the ground. They say what they hear, and never that it is right. */
import type { ConceptId } from '../../history/types.ts';
import type { Form } from '../../tongue/types.ts';
import { brusque, Cap, cheerful, dry, formal, gentle, mark, nameOf, sly, type Say, type Shelf, type X } from '../talk.ts';

export interface Hearing {
  /** As it was read. */
  read: Form;
  /** The word of theirs it reminds them of. */
  form: Form;
  concept: ConceptId;
  /** Where it reminds them of a place. */
  place?: string;
  sure: number;
}
type Heard = (x: X, h: Hearing) => Say | false;
const own = (h: Hearing): string => mark(h.place ? '' : h.concept, h.form);
const en = (h: Hearing): string => h.place ?? nameOf(h.concept);

/** Before the first reading, and before the later ones. */
export const BEFORE: Shelf = [
  ['> I should like to read you something. It is out of the ground.', 'Is it long?'],
  ['> May I read to you tonight?', 'I have been read to by worse. Go on.'],
  ['> I have a piece here that nobody has read aloud for a long time. I do not know if I say it right.', 'Nobody will complain.'],
  ['> I will read, and you say stop if there is something.', 'And if there is nothing?', '> Then too.'],
  ['~ You put the drawing on the table, turned round, so that it can be seen. It is not looked at.', 'Read. I hear better than I see.'],
  ['> This one is off a wall.', 'What was it doing on a wall?'],
  ['> Shall I read slowly?', 'As if you knew it. That is the only way.'],
  ['~ The radio in the next room is turned off for it, unasked.', 'So. Now.'],
  dry(['> I have brought something to read again.', 'And I thought that it was a cake.']),
  cheerful(['> I have a new piece.', 'Wait, I must sit up straight for that. So.']),
  formal(['> May I read?', 'One stands up for that, with us. But you may sit.']),
];

export const HEAR_SURE: Shelf<Heard> = [
  (_, h) => ['That. Say that again.', `> ${mark('', h.read)}.`, `${own(h)}. That is ${en(h)}. You say it as if you had no teeth.`],
  (_, h) => [`${own(h)}.`, '> What?', `You said ${own(h)}. ${Cap(en(h))}. You said it like a drunk, but you said it.`],
  (x, h) => `${Cap(en(h))}? ${own(h)}? ${Cap(x.my(x.old))} would have said it like that, with a cold.`,
  (_, h) => ['Stop.', `> Here? ${mark('', h.read)}?`, `That is ${own(h)}. ${Cap(en(h))}. Who says it like that?`],
  (_, h) => `Did you say ${en(h)}? ${own(h)}? It was a very old man who said it, but I heard it.`,
  (_, h) => [`~ The hands have stopped.`, `${own(h)}. ${Cap(en(h))}. You swallowed half of it.`],
  (_, h) => `That one I know. ${own(h)}. ${Cap(en(h))}. You came in at the wrong door with it, but you came in.`,
  (x, h) => [`${x.young.called}. Come here. Say that once more for ${x.young.sex === 'f' ? 'her' : 'him'}.`, `> ${mark('', h.read)}.`, `Well? ${Cap(en(h))}. ${own(h)}. ${x.young.sex === 'f' ? 'She' : 'He'} heard it too.`],
  brusque((_, h) => [`${Cap(en(h))}. ${own(h)}. Go on.`]),
  gentle((_, h) => `${own(h)}. If a small child came in and said that, I would know what it meant. ${Cap(en(h))}.`),
];
export const HEAR_MAYBE: Shelf<Heard> = [
  (_, h) => `There was something like ${own(h)} in it. ${Cap(en(h))}. A child says it like that.`,
  (_, h) => `${Cap(en(h))}, if you like. ${own(h)}. If you do not like it, not.`,
  (_, h) => `That sounds like ${own(h)}, ${en(h)}. But so does the gate.`,
  (_, h) => [`~ The head is tilted a little.`, `${own(h)}? ${Cap(en(h))}? Or not.`],
  (_, h) => [`What was the one in the middle?`, `> ${mark('', h.read)}?`, `I heard ${own(h)}. ${Cap(en(h))}. But I hear that sometimes when nobody has said anything.`],
  (_, h) => `One of them reminds me of ${own(h)}. That is ${en(h)}.`,
  (_, h) => `In the next village they might have said ${en(h)} like that. ${own(h)}. They were not taken seriously.`,
  (_, h) => `${own(h)}. ${Cap(en(h))}. I am only saying what I hear. You asked.`,
  (_, h) => [`${Cap(en(h))}. Is that in it?`, '> I do not know.', `It sounded like that. ${own(h)}.`],
  dry((_, h) => `If that is meant to be ${en(h)}, it has been out in the rain. ${own(h)}.`),
  sly((_, h) => `I could say that it is ${en(h)}. ${own(h)}. You would be pleased, and I should have my peace.`),
  formal((_, h) => `With all caution: ${own(h)}. ${Cap(en(h))}. I would not swear to it.`),
];
export const HEAR_FAINT: Shelf<Heard> = [
  (_, h) => `For a moment I thought ${en(h)}. No.`,
  (_, h) => `~ The lips say ${mark('', h.form)} after you, without a sound, and shut again.`,
  (_, h) => `Something ran past there that looked like ${en(h)} from behind.`,
  (_, h) => [`Hm.`, '> What?', `Nothing. ${Cap(en(h))}. But it was not that.`],
];

/** While nothing is heard. */
export const NOTHING: Shelf = [
  '~ You read on. Beans go into the bowl at the same pace as before.',
  '~ You read the next piece twice. The second time the stove is looked at.',
  '~ At this one an eyebrow goes up, but it is about the draught.',
  '~ You read. The dog next door barks, and that is the only answer.',
  '~ This part goes past like a cart.',
  'That was nothing. Or I was not listening.',
  'No. That could be anybody.',
  'It has the right bumps and nothing in the bags.',
  'You have lost the place, I think. No? Then he had.',
  '~ You read slowly, and more slowly, and the tea is getting cold.',
];
export const GAPS: Shelf = [
  ['There was a hole in that.', '> Yes. There is a piece missing.', 'Then do not read over it as if nothing were. One falls in.'],
  ['And what is there?', '> We cannot read that sign.', 'Then make a noise. So that one knows that there is somebody.'],
  '~ Where something is missing you make a pause. The pauses are listened to as well.',
];

export const STRANGE: Shelf = [
  'It is a language. It is not mine.',
  'No. I hear that somebody is saying something. What, he keeps to himself.',
  ['And that is supposed to be ours?', '> We think that it could be.', 'Then he was in a great hurry, or it was a very long time ago.', '> It was a very long time ago.', 'Well then.'],
  'I heard nothing I know. But it was nicely read. It could have been the water levels.',
  'If you had said that at our door my mother would have given you bread and shut it.',
  ['It sounds like when they talk in the next room.', '> And what do they say?', 'If I heard that it would not be the next room.'],
  dry('That was not a success. Perhaps he had a cold.'),
  gentle('I am sorry. I listened as well as I could.'),
  brusque('Nothing. Another one.'),
  sly('I know what it is. It is a man who wants money. In which language I do not know.'),
];

/** What they make of the whole. */
export const VERDICT: Shelf = [
  ['And what is it about?', '> We do not know yet.', 'Somebody wants something. One hears that.'],
  'He says the same thing twice. Either it is important, or it is a prayer, or he is old.',
  'He does not say please anywhere. So it was a rich man.',
  'Whoever that is, he does not talk like us. He talks like somebody who is made to talk like us.',
  ['~ After you have finished it is quiet.', 'Read the beginning again. Only the beginning. No. It has gone.'],
  'I would not have understood him. But I would have known which valley he was from. Not this one.',
  'You read well. You do not understand a word, and one does not notice it. The priest had that too.',
  dry('It is a good thing that he is dead. I would have had to ask him to repeat everything.'),
  gentle('He took a great deal of trouble. One hears that.'),
  sly('Now I should like to know what he thought that I would say.'),
  cheerful('That one I shall say to the shopkeeper tomorrow, the one with the bumps. Let us see what he sells me.'),
  formal('It would be proper to answer him. But I should not know what.'),
];

/** Somebody who read badly last time reads better now, or says it differently. */
export const CHANGED_READING: Shelf = [
  ['You read that differently last time.', '> We think now that this sign is another sound.', 'So you do not know it either.'],
  ['That is the one from before. It has got better.', '> We have changed two sounds.', 'He will be glad.'],
];

/** The first time that a sentence arrives whole. */
export const whole = (x: X, read: readonly Form[], mine: readonly Hearing[]): Say => [
  `~ ${x.She} has put down the knife.`,
  'Read that again. From where he begins.',
  `> ${mark('', ...read)}.`,
  `${mine.map((h) => mark('', h.form)).join(' ')}.`,
  `~ ${x.She} says it once more, more quietly, and faster, as one says something. The stove can be heard. In the next room ${x.young.called} has stopped singing, or was not singing.`,
  `${mine.map((h, i) => (i === 0 ? Cap(en(h)) : en(h))).join('. ')}.`,
  '> Yes.',
  'How long has he been dead?',
  `> ${x.year - x.own.tongues.history.options.endYear > 1500 ? 'More than two thousand years.' : 'A long time.'}`,
  'He does not speak well. But I would have let him in.',
];
