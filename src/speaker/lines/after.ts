/**
 * The end. How one learns of it, what is in the box, and what stands on the sheet, if they were taught to write.
 *
 * Nothing in here says what it means. Everything takes up something that was there before: a cup, a stone, a word.
 */
import { a, at, c as pl_, did, do_, does, from, I, is, my, named, not, on, over, pl, r, some, the, thepl, this1, through, to, was, your } from '../../text/say.ts';
import type { ConceptId } from '../../history/types.ts';
import type { Clause, Utterance } from '../../tongue/meaning.ts';
import { Cap, he, He, him, his, nameOf, number, type Say, type Shelf, type X } from '../talk.ts';
import { clause } from './sentences.ts';

/** What one knows of the evenings when one stands in the kitchen again. */
export interface After {
  /** Words and sentences in the notebooks. */
  words: number;
  sentences: number;
  /** Signs their name was written with, if they were taught to write. */
  name?: number;
  /** Whether a line was heard in this house, by a piece of it. */
  heard: (piece: string) => boolean;
  /** Whether a part of the story was told. */
  part: (key: string) => boolean;
  /** How far a thread was told. */
  steps: (thread: string) => number;
}
type Late = (x: X, a: After) => Say | false | undefined;

export const ARRIVE: Shelf<Late> = [
  (_, m) => m.part('broom') && '~ There is no broom before the door.',
  '~ One knocks. One has never had to knock twice here.',
  (x) => `~ ${x.young.called} is standing at the gate before the bus has stopped.`,
  '~ It is three in the afternoon, and the shutters are closed on the side of the road.',
  (x) => x.dog && '~ The dog comes to meet one as far as the well, turns round there, and walks ahead.',
];

export const SAID: Shelf<Late> = [
  (x) => {
    const w = x.past.words.get('dead') ?? x.past.words.get('die');
    const c: ConceptId = x.past.words.has('dead') ? 'dead' : 'die';
    return w && `~ ${x.young.called} says it in the other language. One has the word for it in the notebook, from the ${nthWinter(w.year)}: ${x.w(c)}.`;
  },
  (x) => `~ ${x.young.called} says it in the other language, quite fast, and then asks whether one has eaten.`,
  (x) => `~ ${x.young.called} says it in the doorway, in the other language. It is a short sentence, and ${he(x.young)} says it to the bag.`,
];
const nthWinter = (y: number): string => `${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][y - 1] ?? 'last'} winter`;

export const WHEN: Shelf<Late> = [
  (x) => `~ It was in summer, while one was digging. They thought of writing, but in the address book it only says: the one with the pencil.`.replace('the one', x.land.volcano ? 'the one' : 'the one'),
  (x) => x.beasts[0] !== undefined && `~ It was in autumn. ${x.She} had been out to look at the ${beast(x)}, and came in, and sat down to take off ${x.hers} boots.`,
  (x) => `~ It was on a Tuesday. ${x.young.called} says it twice, that it was a Tuesday.`,
  (x) => x.land.wet && '~ It was in spring. The road was under water, and nobody came who would have had to be given soup.',
];
const beast = (x: X): string => ({ goat: 'goats', sheep: 'sheep', cow: 'cow', pig: 'pig', hen: 'hens', goose: 'geese', donkey: 'donkey' })[x.beasts[0]! as 'goat'] ?? 'animals';

export const KITCHEN: Shelf<Late> = [
  '~ In the kitchen everything has been put away. That is how one sees it.',
  (_, m) => m.heard('ten past four') && '~ The clock says twenty to nine. Somebody has wound it.',
  (x) => x.grows('bean') && `~ In the cupboard there is a bowl of beans, sorted as far as the middle. ${x.young.called} says that one cannot tell which half is the good one.`,
  '~ The chair by the stove has been moved to the window. It is a good chair, and everybody stands.',
  '~ The kettle is a new one. It whistles.',
  (_, m) => m.part('here') && '~ On the step before the door there is a ring, where the jar stood.',
  (_, m) => m.heard('chalk on the door') && '~ The signs in chalk are still on the door of the shed. The rain has been at them, and somebody has gone over them again, one stroke too few.',
  (_, m) => m.heard('jar with the salt') && '~ The jar with the salt has been filled up. It still says so.',
  (_, m) => m.steps('tooth-box') > 1 && '~ On the shelf there is a ring in the dust, where the glass with the teeth was.',
  (_, m) => m.steps('friend') > 2 && '~ The tea comes in a cup with a handle.',
  (_, m) => m.steps('roof') > 2 && '~ There is no pan under the drip. There is only the drip.',
  (x, m) => m.steps('dog') > 0 && `~ The dog is with the neighbour now. He knows ${m.steps('dog') > 1 ? 'twelve' : 'eleven'} words that nobody says there.`,
  (_, m) => m.steps('photograph') > 0 && '~ On the wall beside the door there is a square where the wallpaper has kept its colour.',
  (_, m) => m.steps('government') > 0 && '~ On the table lies a letter from the government. It is for the name from the papers. They ask for an answer.',
];

export const GRAVE: Shelf<Late> = [
  (x, m) => m.name !== undefined && `~ On the board stands the name from the papers. Under it ${x.young.called} has painted ${number(m.name)} signs, from the sheet behind the clock. ${He(x.young)} does not know what they say, only that they came first.`,
  (x, m) => m.name === undefined && `~ On the board stands the name from the papers. ${x.young.called} asks how one writes the other one. It has never been written.`,
];

export const BOX: Shelf<Late> = [
  (x) => `~ There is a box. ${x.She} tied it up ${x.f ? 'herself' : 'himself'}, with too much string, and it says on it: for the one with the pencil.`,
  (x) => `~ And there is a box, under the bench. ${x.young.called} has not opened it. ${He(x.young)} says that ${he(x.young)} has shaken it.`,
  '~ On the bench there is a box. It has stood there since the summer, and everybody has walked round it.',
];

export const END: Shelf<Late> = [
  (x, m) => [`~ Before one goes, ${x.young.called} asks what one says at a grave, in ${x.hers} language. There must have been something.`, `~ One goes through the notebooks. There are ${number(m.words)} words in them, and ${number(m.sentences)} sentences. One had not asked.`],
  (x) => x.dog && '~ On the way out one says good night, as one has learned to say it here. The dog stands up.',
  (x) => x.past.words.has('come') && x.beasts.some((b) => b === 'goat' || b === 'sheep' || b === 'cow') && `~ At the gate ${x.young.called} says something in ${x.hers} language. It is ${x.w('come')}. That is what was called every evening, for the ${beast(x)}.`,
];

/** Things in the box. The first that fit are taken, a few of them, in an order of their own for each person. */
export const THINGS: readonly ((x: X, m: After) => string | false | undefined)[] = [
  (_, m) => m.part('here') && 'The jar from before the door. There are clothes pegs in it, and a good deal of room.',
  (_, m) => m.steps('pencil') > 0 && 'A yellow pencil, as long as a thumbnail. The teeth marks are of two kinds.',
  (_, m) => m.steps('board') > 1 && 'The board from the school, on its string. Somebody has scratched an animal into the back.',
  (_, m) => m.steps('gone') > 2 && 'A ticket to the station of this village. One way.',
  (_, m) => m.steps('friend') > 2 && 'A blue cup without a handle.',
  (_, m) => m.steps('stick') > 1 && 'Half of a split stick, with eleven short notches and a long one.',
  (_, m) => m.steps('tooth-box') > 1 && 'A set of teeth in a glass, hardly used.',
  (_, m) => m.steps('government') > 1 && 'A letter from the government, in four pieces, with a rubber band round it.',
  (x, m) => m.steps('photograph') > 1 && `A photograph, brown. On the back there are ${number(x.num('photo', 14, 22) - 1)} names, and between two of them the word hat.`,
  (_, m) => m.steps('tins') > 0 && 'The label of a tin, taken off with care. It says Net Weight.',
  (_, m) => m.steps('hunger') > 1 && 'A piece of rope, as long as a belt.',
  (_, m) => m.steps('newspaper') > 0 && 'A page of the newspaper, with a hole where the nail was. The side with the oil prices is up.',
  (_, m) => m.steps('smell') > 0 && 'A cloth in a bag that is tied shut. On the bag it says: not too often.',
  (_, m) => m.steps('mother-spoons') > 0 && 'Six spoons. None is missing.',
  (x) => ({ farmer: 'A whetstone, worn hollow in the middle.', shepherd: 'A bell without its tongue.', fisherman: 'A netting needle, with the thread still on it.', weaver: 'A shuttle, and on it some red that was left over.', potter: 'A shard with a thumb print in it, wrapped in newspaper as if it were worth something.', smith: 'Four nails with square heads, and one that is bent.', carpenter: 'A folding rule. The last piece is missing, and somebody has written on the end how much one has to add.', midwife: 'A school book full of first names, with the weights.', hunter: 'A tin with three claws in it and a fish hook.', sailor: 'Buttons, on a thread, all of them different.' })[x.me.trade as 'farmer'],
  () => 'One of your pencils. It has a string on it now, so that it stays where it is.',
  (x) => `A school exercise book with lines. On the cover it says ${x.f ? 'her' : 'his'} name from the papers, and that has been crossed out.`,
];

const u = (x: Clause): Utterance => ({ t: 's', cs: [x] });

/** One line of the sheet: what it is for, and what is said. Only what is said decides; the rest makes sure that it fits. */
export interface Late1 {
  /** 0 the beginning, 1 the middle, 2 towards the end, 3 the end. */
  at: 0 | 1 | 2 | 3;
  /** What must not be missing if it fits. */
  sure?: true;
  say: (x: X, m: After) => Utterance | Clause | false | undefined;
}

export const SHEET: readonly Late1[] = [
  // In the whole village one says it for good morning.
  { at: 0, sure: true, say: (x, m) => m.steps('nurse') > 0 && clause(x, 'feet') },
  { at: 0, sure: true, say: (x, m) => m.steps('nurse') === 0 && did('make', named(x.me), this1('sign', { num: 'pl' })) },
  // What was not said to the end on the evenings.
  { at: 1, sure: true, say: (x, m) => x.f && m.steps('bucket-race') === 1 && did('put', I, the('stone'), at(the('bucket'))) },
  { at: 1, sure: true, say: (_, m) => m.steps('rival') === 1 && { ...was(I, 'sick'), neg: true } },
  { at: 1, sure: true, say: (_, m) => m.steps('rival-stone') > 2 && did('stand', the('stone'), not, at(this1('place'))) },
  { at: 1, sure: true, say: (_, m) => m.steps('stick') > 1 && did('pay', pro1, not, the('bread')) },
  { at: 2, sure: true, say: (_, m) => m.steps('mother-steps') > 1 && was(thepl('sandal'), 'small') },
  { at: 2, sure: true, say: (_, m) => m.steps('mother-steps') === 1 && did('ask', my('mother'), r(I)) },
  // News.
  { at: 1, say: (_, m) => m.steps('goat') > 3 && did('eat', the('goat'), my('cloak'), 'again') },
  { at: 1, say: (_, m) => m.steps('goat') > 0 && m.steps('goat') < 3 && does('stand', the('goat'), 'again', at(the('roof'))) },
  { at: 1, say: (_, m) => m.steps('cow-gate') > 1 && did('open', the('cow'), the('door'), 'again') },
  { at: 1, say: (_, m) => m.steps('sheep-wreath') > 2 && did('give', I, pl('flower'), r(the('sheep'))) },
  { at: 1, say: (_, m) => m.steps('goose') > 0 && did('bite', the('goose'), a('man'), 'again') },
  { at: 1, say: (_, m) => m.steps('hen') > 1 && does('live', the('hen')) },
  { at: 1, say: (_, m) => m.steps('roof') > 0 && does('come', the('water'), through(the('roof'))) },
  { at: 1, say: (_, m) => m.steps('dog') > 0 && does('know', the('dog'), some(m.steps('dog') > 1 ? 13 : 12, 'word')) },
  { at: 1, say: (x, m) => m.steps('young-word') > 1 && did('say', named(x.young), pl_('water')) },
  { at: 1, say: (_, m) => m.steps('school-visit') > 0 && did('laugh', some(1, 'girl')) },
  { at: 1, say: (_, m) => m.steps('digging') > 0 && did('fall', the('sheep'), at(your('wall'))) },
  { at: 1, say: (x) => x.herd('goose') && does('look', the('goose'), r(I)) },
  { at: 1, say: (x) => x.herd('goat') && did('come', pl('goat', { count: 'all' }), 'today') },
  // For whoever reads it.
  { at: 2, say: (_, m) => m.steps('god-milk') > 0 && do_('give', pl_('milk'), r(the('cat')), on(the('evening'))) },
  { at: 2, say: (x) => x.grows('bean') && do_('cook', thepl('bean'), on(the('evening'))) },
  { at: 2, say: () => is(this1('sign', { num: 'pl' }), 'bad') },
  { at: 2, say: () => is(my('hand'), 'tired') },
  { at: 2, say: (_, m) => m.steps('board') > 0 && did('teach', nobodyIs, I) },
  // It stops where it stops.
  { at: 3, say: (x) => x.corn !== undefined && does('burn', the('bread')) },
  { at: 3, say: () => did('strike', someoneIs, the('door')) },
  { at: 3, say: (x) => x.dog && does('stand', the('dog'), at(the('door'))) },
  { at: 3, say: () => does('go', the('fire'), from(the('house'))) },
];
const pro1 = { ...I, num: 'pl' as const };
const nobodyIs = { t: 'np' as const, head: { t: 'c' as const, id: 'person' as ConceptId }, count: 'no' as const };
const someoneIs = { t: 'np' as const, head: { t: 'c' as const, id: 'person' as ConceptId }, def: false };
export const words = { u, Cap, him, his, nameOf, to, over };
