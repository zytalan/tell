/**
 * The end. How one learns of it, what is in the box, and what stands on the sheet, if they were taught to write.
 *
 * Nothing in here says what it means. Everything takes up something that was there before: a cup, a stone, a word.
 */
import { a, about, at, c as pl_, did, do_, does, doing, dont, from, I, is, isit, it, my, named, not, on, pl, r, some, the, thepl, this1, this_, through, until, was, who, with_, without, your } from '../../text/say.ts';
import type { ConceptId } from '../../history/types.ts';
import type { Clause, Utterance } from '../../tongue/meaning.ts';
import { Cap, he, He, nameOf, number, type Say, type Shelf, type X } from '../talk.ts';
import { clause } from './sentences.ts';

/** What one knows of the evenings when one stands before the door again. */
export interface After {
  /** The same winter goes on; otherwise some of a year lies between. */
  within: boolean;
  /** Words and sentences in the notebooks. */
  words: number;
  sentences: number;
  /** Signs their name was written with, if they were taught to write. */
  name?: number;
  /** The school notebook was left here. */
  book: boolean;
  /** A word that never came: what the visitor had asked for. */
  missing?: ConceptId;
  /** Whether a line was heard in this house, by a piece of it. */
  heard: (piece: string) => boolean;
  /** Whether a part of the story was told. */
  part: (key: string) => boolean;
  /** How far a thread was told. */
  steps: (thread: string) => number;
  /** Whether something has been said since the gate, by a piece of it. */
  said: (piece: string) => boolean;
}
export type Late = (x: X, a: After) => Say | false | undefined;
const nthWinter = (y: number): string => `${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][y - 1] ?? 'last'} winter`;
const herd = (x: X): string => ({ goat: 'goats', sheep: 'sheep', cow: 'cow', pig: 'pig', hen: 'hens', goose: 'geese', donkey: 'donkey', horse: 'horse', camel: 'camel' })[x.beasts[0]! as 'goat'] ?? 'animals';

/** Who opens, or what one sees before anybody does. */
export const ARRIVE: Shelf<Late> = [
  // A few days after the last evening.
  (_, m) => m.within && m.heard('one shovel wide') && '~ The path to the door has been dug again. It is two shovels wide now.',
  (x, m) => m.within && x.dog && m.heard('lies across the threshold') && '~ The dog lies across the threshold. Today he gets up.',
  (_, m) => m.within && '~ You knock. You have never had to knock twice here.',
  (x, m) => m.within && `~ ${x.young.called} is standing at the gate without a coat, and has been for some time.`,
  (_, m) => m.within && '~ Before the door stand a great many boots, in pairs.',
  (x, m) => m.within && (x.land.snow || x.land.frost) && '~ The door is open. In the kitchen it is as cold as it is outside.',
  (_, m) => m.within && '~ A woman opens whom you do not know, with her sleeves rolled up. She looks at your bag and calls into the house.',
  (x, m) => m.within && x.herd('hen') && m.heard('A hen walks through the kitchen') && '~ The hen is standing in the kitchen. Nobody has let her out at the other door.',
  // The next year.
  (_, m) => !m.within && m.part('broom') && '~ There is no broom before the door.',
  (x, m) => !m.within && `~ ${x.young.called} is standing at the gate before the car has stopped.`,
  (_, m) => !m.within && '~ It is three in the afternoon, and the shutters are closed on the side of the road.',
  (x, m) => !m.within && x.dog && '~ The dog comes to meet you as far as the well, turns round there, and walks ahead.',
  (_, m) => !m.within && m.heard('Was it you who shut the gate') && '~ The gate has been mended. It shuts by itself, behind you.',
  (_, m) => !m.within && m.heard('The step is higher than you think') && '~ The step has been made lower. You lift your foot for the old one.',
];

/** Somebody says it, in the other language. */
export const SAID: Shelf<Late> = [
  (x) => {
    const c = (['dead', 'die', 'death'] as const).find((q) => x.past.words.has(q));
    return c && `~ ${x.young.called} says it in the other language. You have the word for it in the notebook, from the ${nthWinter(x.past.words.get(c)!.year)}: ${x.w(c)}.`;
  },
  (x) => `~ ${x.young.called} says it in the other language, quite fast, and then asks whether you have eaten.`,
  (x) => `~ ${x.young.called} says it in the doorway, in the other language. It is a short sentence, and ${he(x.young)} says it to the bag.`,
  (x) => `~ ${x.young.called} begins it in the language of the evenings, gets as far as the second word, and starts again in the other one.`,
  (x) => `~ ${x.young.called} says: come in. The rest ${he(x.young)} says when the door is shut, in the other language.`,
  (x, m) => m.steps('nurse') > 1 && `~ ${x.young.called} says good morning, as the whole village says it since the nurse, with the feet. Then ${he(x.young)} says the other thing, and for that ${he(x.young)} takes the other language.`,
];

export const WHEN: Shelf<Late> = [
  // In the night, or towards morning.
  (x, m) => m.within && x.me.end.how === 'age' && `~ It was in the night. ${x.young.called} had brought the tea in the morning, put it down, and gone out again on tiptoe.`,
  (x, m) => m.within && x.me.end.how === 'age' && m.steps('radio') === 1 && '~ It was in the night. In the morning the radio was still reading out how high the water is.',
  (x, m) => m.within && x.me.end.how === 'age' && '~ It was towards morning, the day before yesterday. The slippers stood side by side.',
  // At table.
  (x, m) => m.within && x.me.end.how === 'heart' && `~ It was the day before yesterday, at supper. For a moment they thought that ${x.she} was joking.`,
  (x, m) => m.within && x.me.end.how === 'heart' && '~ It was at table, on the day after you were here. The spoon has been washed since, and is lying by itself.',
  (x, m) => m.within && x.me.end.how === 'heart' && m.steps('mother-spoons') > 0 && '~ It was the day before yesterday, at table. Somebody has counted the spoons since.',
  // The four steps.
  (x, m) => m.within && x.me.end.how === 'fall' && m.heard('I count the stairs') && '~ It was the stairs. There are four of them.',
  (x, m) => m.within && x.me.end.how === 'fall' && !m.heard('I count the stairs') && `~ It was the stairs. There are four, and ${x.she} had gone down them for ${number(Math.floor(x.age / 10) * 10)} years.`,
  (x, m) => m.within && x.me.end.how === 'fever' && '~ There was a fever, for three days. The doctor came twice. The second time he kept his coat on.',
  (x, m) => m.within && x.me.end.how === 'fever' && m.heard('The nurse has been') && '~ There was a fever. The nurse came every day, and did not look surprised.',
  (x, m) => m.within && x.me.end.how === 'cold' && (m.heard('Something falls over in the shed') ? `~ In the night something had fallen over in the shed, and ${x.she} went out to see.` : `~ In the night of the storm there was something to see to in the shed, and ${x.she} went out without a coat.`),
  (x, m) => m.within && `~ It was the day before yesterday. ${x.young.called} says it as if you had been expected yesterday.`,
  // While one was away.
  (x, m) => !m.within && x.me.end.season === 'winter' && `~ It was the week after you had left. The track of the car could still be seen${x.land.snow ? '' : x.land.dry ? ' in the dust' : ' in the wet grass'}.`,
  (x, m) => !m.within && x.me.end.season === 'winter' && x.me.end.how === 'age' && '~ It was still winter, and in the night. The tea for the morning had already been put ready.',
  (x, m) => !m.within && x.me.end.season === 'winter' && x.me.end.how === 'heart' && '~ It was the week after you had left, at table. Somebody had laid a place for you by mistake.',
  (x, m) => !m.within && x.me.end.season === 'winter' && x.me.end.how === 'fall' && `~ It was still winter. There are four steps before the door, and ${x.she} had never held on to anything there.`,
  (x, m) => !m.within && x.me.end.season === 'winter' && x.me.end.how === 'cold' && `~ It was the week after you had left. In the night there was something to see to in the shed, and ${x.she} went without a coat.`,
  (x, m) => !m.within && x.me.end.season === 'spring' && x.land.wet && '~ It was in spring. The road was under water, and nobody came who would have had to be given soup.',
  (x, m) => !m.within && x.me.end.season === 'spring' && '~ It was in spring, on a Tuesday. They say it twice, that it was a Tuesday.',
  (x, m) => !m.within && x.me.end.season === 'summer' && '~ It was in summer, while you were digging. They thought of writing, but in the address book it only says: the one with the pencil.',
  (x, m) => !m.within && x.me.end.season === 'autumn' && x.beasts[0] !== undefined && `~ It was in autumn. ${x.She} had been out to look at the ${herd(x)}, and came in, and sat down to take off ${x.hers} boots.`,
  (x, m) => !m.within && x.me.end.season === 'autumn' && '~ It was in autumn, before the wood was in. The wood is lying there still, one can see it from the window.',
  (x, m) => !m.within && x.me.end.how === 'fever' && `~ It was in ${x.me.end.season}. There was a fever, four days. The doctor came twice, and the second time he kept his coat on.`,
];

/** What stands there. It has all been seen before, only not like that. */
export const KITCHEN: readonly Late[] = [
  (_, m) => m.within && m.heard('Visitors get the handle') && '~ On the table stand two cups. You are given the one with the handle.',
  (_, m) => m.within && m.heard('Somebody has died in the village') && '~ The plates on the shelf stand with their faces to the wall.',
  (_, m) => m.within && !m.heard('Somebody has died in the village') && '~ On the shelf the plates have been turned round, with their faces to the wall. The mirror has a cloth over it.',
  (_, m) => m.within && m.heard('Three socks hang over the stove') && '~ Over the stove hang two socks, in two sizes.',
  (_, m) => m.within && m.heard('half a yellow one') && '~ The pills lie on the table in their rows, a white one, a red one, half a yellow one. They go as far as Sunday.',
  (_, m) => m.within && '~ The stove is out. You have not seen it out before.',
  (_, m) => m.within && '~ The glasses are lying on the table, open, with the legs up.',
  (_, m) => m.within && m.book && '~ The notebook lies on the table, with the pencil in it.',
  (x, m) => m.within && x.me.trade === 'weaver' && m.steps('trade/weaver') > 1 && '~ Through the open door one sees the loom. The piece is still on it.',
  (_, m) => m.within && m.steps('lost') > 1 && '~ There is a plate too many on the table. Nobody takes it away, and nobody says a word about it.',
  (_, m) => !m.within && '~ In the kitchen everything has been put away. That is how one sees it.',
  (_, m) => !m.within && m.heard('ten past four') && '~ The clock says twenty to nine. Somebody has wound it.',
  (x) => x.grows('bean') && `~ In the cupboard there is a bowl of beans, sorted as far as the middle. ${x.young.called} says that one cannot tell which half is the good one.`,
  (_, m) => !m.within && '~ The chair by the stove has been moved to the window. It is a good chair, and everybody stands.',
  (_, m) => !m.within && m.heard('dent the shape of a thumb') && '~ The kettle is a new one. It whistles.',
  (_, m) => m.part('here') && '~ On the step before the door there is a ring, where the jar stood.',
  (_, m) => m.heard('chalk on the door') && '~ The signs in chalk are still on the door of the shed. The rain has been at them, and somebody has gone over them again, one stroke too few.',
  (_, m) => m.heard('jar with the salt') && '~ The jar with the salt has been filled up. It still says so.',
  (_, m) => m.steps('tooth-box') > 1 && '~ On the shelf there is a ring in the dust, where the glass with the teeth was.',
  (_, m) => m.steps('friend') > 2 && '~ The tea comes in a cup with a handle. The blue one has been washed and put at the back.',
  (_, m) => !m.within && m.steps('roof') > 2 && '~ There is no pan under the drip. There is only the drip.',
  (x, m) => !m.within && m.steps('dog') > 0 && !m.said('The dog') && `~ The dog is with the neighbour now. He knows ${m.steps('dog') > 1 ? 'twelve' : 'eleven'} words that nobody says there.`,
  (_, m) => !m.within && m.steps('photograph') > 0 && '~ On the wall beside the door there is a square where the wallpaper has kept its colour.',
  (_, m) => m.steps('government') > 0 && '~ On the table lies a letter from the government. It is for the name from the papers. They ask for an answer.',
  (_, m) => !m.within && m.heard('onions in a stocking') && '~ On the wall hangs the stocking with the onions. They have all grown, towards the window.',
  (_, m) => m.steps('goat') > 0 && '~ The neighbour’s goat is standing in the yard. There is nothing on the line.',
  (_, m) => m.steps('young-word') > 1 && '~ You are given water. Nobody has said the word for it.',
];

/** The next room, while the winter goes on; later the grave. */
export const GRAVE: Shelf<Late> = [
  (_, m) => m.within && '~ From the next room one hears people talking, quietly, all of them in the other language.',
  (_, m) => m.within && '~ The door to the next room is shut, and there is light under it.',
  (x, m) => m.within && m.steps('papers') > 0 && `~ In the next room the priest is asking how one spells the name. ${x.young.called} gives him the one from the papers.`,
  (_, m) => m.within && m.steps('wind-hat') > 0 && '~ On the hook by the door hangs the priest’s hat.',
  (x, m) => !m.within && m.name !== undefined && `~ On the board stands the name from the papers. Under it ${x.young.called} has painted ${number(m.name)} signs, from the sheet behind the clock. ${He(x.young)} does not know what they say, only that they came first.`,
  (x, m) => !m.within && m.name === undefined && m.book && `~ On the board stands the name from the papers, and under it the other one, as it is spelled on the inside of the notebook.`,
  (x, m) => !m.within && m.name === undefined && !m.book && `~ On the board stands the name from the papers. ${x.young.called} asks how one writes the other one. It has never been written.`,
];

export const BOX: Shelf<Late> = [
  (x) => `~ There is a box. ${x.She} tied it up ${x.f ? 'herself' : 'himself'}, with too much string, and it says on it: for the one with the pencil.`,
  (x) => `~ And there is a box, under the bench. ${x.young.called} has not opened it. ${He(x.young)} says that ${he(x.young)} has shaken it.`,
  (_, m) => (m.within ? '~ On the bench there is a box with a string round it. It has stood there since the autumn, says somebody, and one was not to ask.' : '~ On the bench there is a box. It has stood there all the time, and everybody has walked round it.'),
];

export const END: Shelf<Late> = [
  (x, m) => m.steps('last-talk') > 1 && [`~ ${x.young.called} asks what one says at a burial, in the language. ${x.She} had said it once, for ${x.last.called}. There must have been something.`, `~ You go through the notebooks. There are ${number(m.words)} words in them, and ${number(m.sentences)} sentences. You had not asked.`],
  (x, m) => m.steps('last-talk') < 2 && !m.within && [`~ Before you go, ${x.young.called} asks what one says at a grave, in the language. There must be something.`, `~ You go through the notebooks. There are ${number(m.words)} words in them, and ${number(m.sentences)} sentences. You had not asked.`],
  (_, m) => m.heard('We say that differently') && '~ When you go you say good night, in the other language. How one says it here you were to hear tomorrow.',
  (x, m) => m.missing !== undefined && `~ In your notebook there is an empty line. ${Cap(nameOf(m.missing))}, it says there, and beside it: tomorrow.`,
  (x, m) => x.dog && !m.said('with the neighbour now') && '~ On the way out you say good night, as you have learned to say it here. The dog stands up.',
  (x, m) => x.dog && !m.said('with the neighbour now') && m.heard('He knows when it is ten') && '~ The dog gets up. So it is ten.',
  (x) => x.past.words.has('come') && x.beasts.some((b) => b === 'goat' || b === 'sheep' || b === 'cow') && `~ At the gate ${x.young.called} calls something in the language. It is ${x.w('come')}. That is what was called every evening, for the ${herd(x)}.`,
  (x, m) => m.within && `~ Nobody lights you to the gate. After a while ${x.young.called} comes after you with the lamp.`,
  '~ On the way out you count the steps. Four.',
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
  (_, m) => m.steps('gone') > 1 && 'A hat, of the kind one wears in the town. It has never been wet.',
  (_, m) => m.steps('mother-steps') > 0 && 'A pair of child’s sandals, resoled.',
  (_, m) => m.steps('trade/potter') > 2 && 'A handle, without the pot.',
  (_, m) => m.steps('goose') > 0 && 'A bill for electricity. On it stands, by hand: difficult access.',
  (_, m) => m.heard('my father’s good knife') && 'A knife, in a cloth. It is a good one.',
  (_, m) => m.heard('my mother’s thimble') && 'A thimble. So it was not in the ground.',
  (_, m) => m.heard('the lid of the blue pot') && 'The lid of a blue pot.',
];
/** Where the words are written down. */
export const LIST = {
  book: 'The school notebook. The pencil is in it, where it stopped.',
  own: (x: X): string => `A school exercise book with lines. On the cover it says ${x.f ? 'her' : 'his'} name from the papers, and that has been crossed out.`,
};

/** One line of the sheet: what it is for, and what is said. Only what is said decides; the rest makes sure that it fits. */
export interface Late1 {
  /** 0 the beginning, 1 the middle, 2 towards the end, 3 the end. */
  at: 0 | 1 | 2 | 3;
  /** What must not be missing if it fits. */
  sure?: true;
  say: (x: X, m: After) => Utterance | Clause | false | undefined;
}

const wePay = { ...I, num: 'pl' as const };
const nobodyIs = { t: 'np' as const, head: { t: 'c' as const, id: 'person' as ConceptId }, count: 'no' as const };
const someoneIs = { t: 'np' as const, head: { t: 'c' as const, id: 'person' as ConceptId }, def: false };
const beastOf = (x: X): ConceptId | undefined => x.beasts.find((b) => b !== 'hen' && b !== 'goose');

export const SHEET: readonly Late1[] = [
  // In the whole village one says it for good morning.
  { at: 0, sure: true, say: (x, m) => m.steps('nurse') > 0 && clause(x, 'feet') },
  { at: 0, sure: true, say: (x) => did('make', named(x.me), this1('sign', { num: 'pl' })) },
  { at: 0, say: (x, m) => m.steps('nurse') === 0 && is(this_, x.herd('goat') ? a('goat') : a('house')) },
  { at: 0, say: (_, m) => m.steps('nurse') === 0 && is(this_, my('hand')) },
  { at: 0, say: (_, m) => m.steps('nurse') === 0 && doing('learn', I) },
  // What was not said to the end on the evenings.
  { at: 1, sure: true, say: (x, m) => x.f && m.steps('bucket-race') === 1 && did('put', I, the('stone'), at(the('bucket'))) },
  { at: 1, sure: true, say: (_, m) => m.heard('About a bucket') && was(the('bucket'), my('bucket')) },
  { at: 1, sure: true, say: (_, m) => m.steps('rival') === 1 && { ...was(I, 'sick'), neg: true } },
  { at: 1, sure: true, say: (_, m) => m.steps('rival-stone') > 2 && did('stand', the('stone'), not, at(this1('place'))) },
  { at: 1, sure: true, say: (_, m) => m.steps('stick') > 1 && did('pay', wePay, not, the('bread')) },
  { at: 1, sure: true, say: (_, m) => m.steps('knock') > 0 && { ...was(it, the('wind')), neg: true } },
  { at: 1, sure: true, say: (x, m) => m.steps('cow') === 1 && beastOf(x) !== undefined && did('look', the(beastOf(x)!), I) },
  { at: 1, sure: true, say: (_, m) => m.heard('my father’s good knife') && was(the('knife'), at(the('box'))) },
  { at: 1, sure: true, say: (_, m) => m.heard('a grey hat, that is ours') && was(the('hat'), at(the('bed'))) },
  { at: 2, sure: true, say: (_, m) => m.steps('mother-steps') > 1 && was(thepl('sandal'), 'small') },
  { at: 2, sure: true, say: (_, m) => m.steps('mother-steps') === 1 && did('ask', my('mother'), r(I)) },
  { at: 2, sure: true, say: (_, m) => m.steps('trade/weaver') > 1 && dont('finish', the('cloth')) },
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
  { at: 1, say: (x, m) => m.steps('digging') > 0 && beastOf(x) !== undefined && did('fall', the(beastOf(x)!), at(your('wall'))) },
  { at: 1, say: (_, m) => m.steps('grandmother-deaf') > 0 && { ...was(my('grandmother'), 'deaf'), neg: true } },
  { at: 1, say: (_, m) => m.steps('pig') > 0 && m.steps('pig') < 3 && did('sleep', the('pig'), at(the('field'))) },
  { at: 1, say: (x) => x.herd('goose') && does('look', the('goose'), I) },
  { at: 1, say: (x) => x.herd('goat') && did('come', pl('goat', { count: 'all' }), 'today') },
  { at: 1, say: (x, m) => m.steps('last-talk') > 0 && did('sit', named(x.last), at(my('bed'))) },
  { at: 1, say: (_, m) => m.steps('wind-hat') > 0 && did('take', the('wind'), the('hat'), 'again') },
  { at: 1, say: (_, m) => m.heard('jar with the salt') && did('put', I, pl_('salt'), at(the('milk'))) },
  { at: 1, say: (_, m) => m.steps('cat') > 0 && did('bring', the('cat'), a('mouse')) },
  { at: 1, say: (x) => x.cat && did('sleep', the('cat'), at(my('hat'))) },
  { at: 1, say: (x) => x.herd('hen') && did('speak', I, with_(the('hen')), 'today') },
  { at: 1, say: (x) => x.herd('goose') && does('fear', I, the('goose')) },
  { at: 1, say: (x) => x.herd('cow') && does('know', the('cow'), my('cloak')) },
  { at: 1, say: (x) => x.herd('sheep') && did('stand', a('sheep'), at(the('house'))) },
  { at: 1, say: (x) => x.herd('pig') && does('love', the('pig'), I) },
  { at: 1, say: (x) => x.land.snow && did('come', pl_('snow'), through(the('door'))) },
  { at: 1, say: (x) => x.land.river && did('take', the('river'), the('bridge'), 'again') },
  { at: 1, say: (x) => x.land.sea && is(the('sea'), 'loud', 'today') },
  { at: 1, say: (x) => x.wild('wolf') && is(the('wolf'), 'old') },
  { at: 1, say: (x) => x.wild('crow') && did('steal', the('crow'), a('needle')) },
  { at: 1, say: (x) => does('sing', named(x.young)) },
  { at: 1, say: (x) => did('eat', named(x.young), 'enough') },
  { at: 1, say: () => did('die', nobodyIs, 'today') },
  { at: 1, say: () => did('greet', the('neighbour'), I, 'today') },
  { at: 1, say: () => ({ t: 's' as const, cs: [did('seek', I, the('needle')), was(it, at(the('bread')))] }) },
  { at: 1, say: () => did('stand', the('moon'), at(the('well'))) },
  { at: 1, say: () => is(the('needle'), 'small') },
  { at: 1, say: () => is(the('road'), 'long') },
  { at: 1, say: () => did('fall', a('stone'), from(the('roof'))) },
  { at: 1, say: () => did('write', I, 'today', without(pl_('light'))) },
  { at: 1, say: () => ({ ...did('sleep', I, on(the('night'))), neg: true }) },
  // For whoever reads it.
  { at: 2, say: (x, m) => m.steps('whose') > 0 && clause(x, 'whose') },
  { at: 2, say: (_, m) => m.steps('god-milk') > 0 && do_('give', pl_('milk'), r(the('cat')), on(the('evening'))) },
  { at: 2, say: (x) => x.grows('bean') && do_('cook', thepl('bean'), on(the('evening'))) },
  { at: 2, say: () => is(this1('sign', { num: 'pl' }), 'bad') },
  { at: 2, say: () => is(my('hand'), 'tired') },
  { at: 2, say: (_, m) => m.steps('nurse') > 0 && isit(your('foot', { num: 'pl' }), 'warm') },
  { at: 2, say: (x) => x.herd('goat') && dont('sell', the('goat')) },
  { at: 2, say: (x) => x.dog && do_('greet', the('dog')) },
  { at: 2, say: () => do_('ask', the('neighbour'), about(the('rope'))) },
  { at: 2, say: () => do_('give-back', the('knife')) },
  { at: 2, say: () => do_('close', the('door')) },
  { at: 2, say: () => do_('seek', the('mistake')) },
  { at: 2, say: () => do_('eat') },
  { at: 2, say: () => who('read', 'pres', this_) },
  { at: 2, say: () => dont('forget', the('salt')) },
  { at: 2, say: () => dont('wait', 'outside') },
  { at: 2, say: (_, m) => m.steps('board') > 0 && did('teach', nobodyIs, I) },
  // It stops where it stops.
  { at: 3, sure: true, say: (_, m) => m.steps('mother-lie') > 0 && does('sleep', my('father')) },
  { at: 3, say: (x) => x.corn !== undefined && does('burn', the('bread')) },
  { at: 3, say: () => did('strike', someoneIs, the('door')) },
  { at: 3, say: (x) => x.dog && does('stand', the('dog'), at(the('door'))) },
  { at: 3, say: () => does('go', the('fire'), from(the('house'))) },
  { at: 3, say: (x) => x.herd('goat') && does('call', the('goat')) },
  { at: 3, say: (x) => x.herd('goose') && does('hear', I, the('goose')) },
  { at: 3, say: (x) => (x.herd('goat') || x.herd('cow')) && does('boil', the('milk')) },
  { at: 3, say: () => does('wait', I, until(does('boil', the('water')))) },
  { at: 3, say: () => does('come', someoneIs) },
];
