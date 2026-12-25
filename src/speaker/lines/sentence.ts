/** What is said to the sentences one asks for. They are answered more often than one would like. */
import { brusque, cheerful, dry, formal, gentle, mark, sly, type Say, type Shelf, type X } from '../talk.ts';
import type { Form } from '../../tongue/types.ts';

type Reply = Say | ((x: X) => Say | false);

/** By the number of the sentence. */
export const REPLIES: Record<number, readonly Reply[]> = {
  0: [(x) => x.dog && 'He does. Listen.', 'Which one?'],
  1: ['And what did she do?', 'It begins like that.'],
  2: ['That is the better one.', 'It takes the same words. It is only somebody else’s fault.'],
  3: ['How many?', 'And where was the dog?'],
  4: ['Then he has not met many messengers.'],
  5: ['He built it? With his hands?'],
  6: ['On foot?', 'You said that as if you had been.'],
  7: ['In autumn, that was. One shut the gates and counted the hens.'],
  8: [(x) => x.land.wet && 'Yes.', (x) => x.land.dry && 'No. But I can say it.', 'It is not wet on the step. But I can say it.'],
  9: ['If you say so. Sit down all the same.'],
  10: ['Not at the big stone.'],
  11: ['Yours? There is no house there.'],
  12: ['That is how boys talk. And mine is higher than yours.'],
  13: ['Never. One, and that was his brother’s.'],
  14: ['Then I can speak more quietly.'],
  15: ['My mother said that. She was right.'],
  16: ['Who?'],
  17: ['I? No. I did not see any messenger.'],
  18: ['Then ask her. She is standing there.'],
  19: [(x) => (x.land.sea ? 'I can see it now. If you wipe the window.' : 'Once, from the bus.')],
  20: ['Do not look at me.'],
  21: [(x) => `Mine? In the second row, by the wall. For ${x.ago(x.pa.died)} years.`],
  22: ['It is open.'],
  23: ['Then I would open it.'],
  24: ['Whose?'],
  25: ['That you say only when you mean it, and not over food.'],
  26: ['Every day? Where did one put them?'],
  27: ['That was too little. He will have drunk with her first.'],
  28: ['Yes. That is not a difficult one.'],
  29: ['And they did not talk about it. And then they talked about nothing else.'],
  30: ['That is a long time for one man.'],
  31: ['And in the fourth?'],
  32: ['Then one puts water on, and hides the good cups.'],
  33: ['They do.'],
  34: ['And? What does he want?'],
  35: ['Say that with your mouth full.'],
  36: ['That is always the way. Never the neighbour’s.'],
  37: ['You say first who is coming, and then the rest. Otherwise there is nobody left to hear it.'],
  38: ['Only five?'],
  39: ['With whom? Ours said that whenever his roof leaked.'],
  40: ['~ That one comes at once, and quietly, and the next question has to wait a little.'],
  41: ['They will have gone in at the big stone.'],
  42: ['That is not nice. And where did you put them, in your house?'],
  43: ['That will have been the post.'],
  44: ['It is always the brother.'],
  45: ['Which one was it?'],
  46: ['They say. That is good. With that in front you can say anything.'],
  47: ['I am saying that only for you. It does not count.'],
  48: ['And then? After that one has to ask for something.'],
  49: ['That is how letters begin when somebody wants money.'],
  50: ['What does he do with so much?'],
  51: ['There was somebody who had time.'],
  52: ['One says that? One shows it, I should think.'],
  53: ['If it comes out right somebody has counted wrong.'],
  54: ['That is a short one. You need breath for it, though.'],
  55: ['That is from the church.'],
  56: ['One says that at the grave, and everybody looks at the ground.'],
  57: ['And what did they want?'],
};

/** What is said to the change. `new_` are the words that were not in it before. */
export const CHANGED: Shelf<(x: X, d: { new_: Form[]; gone: Form[]; longer: number }) => Say | false> = [
  (_, d) => d.new_.length === 1 && d.gone.length === 1 && d.longer === 0 && `It is only that one: ${mark('', d.new_[0]!)}. All the others stay as they are.`,
  (_, d) => d.new_.length === 1 && d.gone.length === 1 && d.longer === 0 && `You hear what is different? Not ${mark('', d.gone[0]!)}, ${mark('', d.new_[0]!)}.`,
  (_, d) => d.new_.length === 1 && d.gone.length === 0 && `There is one more in it, ${mark('', d.new_[0]!)}. The rest does not mind.`,
  (_, d) => d.new_.length === 1 && d.gone.length === 0 && `You put ${mark('', d.new_[0]!)} there. One gets used to it.`,
  (_, d) => d.new_.length === 0 && d.gone.length === 0 && 'It is the same. You hear it from how one says it.',
  (_, d) => d.new_.length === 0 && d.gone.length > 0 && `Then ${mark('', d.gone[0]!)} goes. One does not need it for that.`,
  (_, d) => d.new_.length > 1 && 'You see, you pull on one end and everything moves.',
  (_, d) => d.new_.length > 1 && `Then it is ${d.new_.slice(0, 2).map((f) => mark('', f)).join(' and ')}. It is like with a blanket, somebody always has cold feet.`,
  'One can say that. I have never heard it, but one can say it.',
  'That is a thing one says only to visitors.',
  'My mother would have said it shorter.',
  dry('It has not become truer by that.'),
  dry('Do you need that one often?'),
  gentle('That was a good one to ask. I had to look where I put my feet.'),
  sly('And now you want it the other way round as well. I can see it.'),
  brusque('Like that. And now something sensible.'),
  cheerful('One could go on like that until morning. My uncle did.'),
  formal('That is how one says it. My grandfather would have waited a moment before he did.'),
];

/** In front of what somebody asks one to say. */
export const ASK: readonly string[] = ['How would you say this:', 'Could you say this for me:', 'And how does one say:', 'I have one here:', 'What about this one:'];

/** They take one word out and hold it up. */
export const POINT: Shelf<(x: X, w: { form: Form; gloss: string }) => Say | false> = [
  (_, w) => [`> Which of them is ${w.gloss}?`, `${mark('', w.form)}.`],
  (_, w) => [`> ${mark('', w.form)}?`, `That is ${w.gloss}. What did you think?`],
  (_, w) => `${mark('', w.form)}, that is ${w.gloss} in there. In company they all behave a little differently.`,
  (_, w) => [`Did you get ${mark('', w.form)}?`, `> Is that ${w.gloss}?`, 'It was, the last time I looked.'],
  (_, w) => [`~ It is said once more, and a finger goes along the edge of the table with it. At ${mark('', w.form)} the finger stops.`, `${w.gloss.charAt(0).toUpperCase()}${w.gloss.slice(1)}. There.`],
];
