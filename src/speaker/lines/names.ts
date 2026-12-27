/** What is said about names: of mounds and rivers, of months, of gods and of people. */
import type { ConceptId } from '../../history/types.ts';
import { concept } from '../../tongue/concepts/index.ts';
import type { Mark, Mound } from '../land.ts';
import type { Soul } from '../life.ts';
import { went } from './threads.ts';
import { brusque, Cap, dry, formal, gentle, He, him, his, many, mark, nameOf, number, sly, type Say, type Shelf, type X } from '../talk.ts';

const cattle = (x: X): string => many(x.beasts.find((c) => c !== 'hen' && c !== 'goose') ?? 'dog');
const what = (cs: readonly ConceptId[]): string => cs.map((c) => (c === 'town' ? 'a place with houses' : nameOf(c))).join(' and ');

export type OfMound = (x: X, m: Mound) => Say | false | undefined;
/** What the name of a mound says, if one can still hear it, and if not. */
export const MOUND_NAMES: Shelf<OfMound> = [
  (_, m) => m.meaning?.clear && `There is ${what(m.meaning.concepts)} in it. You hear that. When you are up there you see nothing of it.`,
  (_, m) => m.meaning?.clear && `${Cap(what(m.meaning.concepts))}, that is all. Somebody asked somebody what the place was called, and he said what he saw.`,
  (_, m) => m.meaning?.clear && [`In that there is ${what(m.meaning.concepts)}.`, '> Why?', 'Because it was so, or because it was not. With names it is one or the other.'],
  (_, m) => m.meaning?.clear && concept(m.meaning.concepts.at(-1)!).pos === 'n' && `That comes from ${what(m.meaning.concepts)}. As a child I went up to look. ${Cap(what(m.meaning.concepts.slice(-1)))} there was not.`,
  (_, m) => m.meaning?.clear && `You hear ${what(m.meaning.concepts)} in it, if you listen. My father did not. It is a name, he said, leave it alone.`,
  (_, m) => !m.meaning?.clear && 'What it means? It is called that.',
  (_, m) => !m.meaning?.clear && 'It does not mean anything. I asked that when I was small, and they told me to eat.',
  (_, m) => !m.meaning?.clear && 'It means nothing any more. You can take it apart as you like, there is only noise in it.',
  (_, m) => !m.meaning?.clear && 'If you say it quickly it sounds like something one does not say. So as children we said it quickly.',
  (_, m) => !m.meaning?.clear && 'The priest had an explanation for it. It was a long one, and there was a saint in it.',
  (_, m) => !m.meaning?.clear && 'It has always been called that. Before that it was called something else, they say, but nobody was there.',
];
/** What one tells of it, by how far it is. */
export const MOUND_TALES: Shelf<OfMound> = [
  (x, m) => m.km < 15 && `You see it from the door. We took the ${cattle(x)} up there. After dark one does not go. Nobody says why. One says that it is damp.`,
  (_, m) => m.km < 15 && 'There is good grass on it. If you plough you hit pots. So one does not plough.',
  (_, m) => m.km < 15 && 'My father fetched stones there for the shed. My mother did not go into the shed at night.',
  (_, m) => m.km < 15 && 'We rolled down it as children. If you rolled well you had a sherd in your back at the bottom.',
  (_, m) => m.km >= 15 && m.km < 75 && `That is ${m.km / 4.5 > 9 ? 'a day and a bit' : 'a day'} on foot. You sleep underneath, not on it. If you sleep on it you wake up tired.`,
  (_, m) => m.km >= 15 && m.km < 75 && 'You go round it on the right. With a cart as well. The bus goes round it on the left, and I do not like that.',
  (x, m) => m.km >= 15 && m.km < 75 && x.soul('uncle') && `My uncle ${x.soul('uncle')!.called} dug there for gold, one whole summer. He found a cold.`,
  (_, m) => m.km >= 15 && m.km < 75 && 'When there was thunder one did not stop there. When there was none one did not stop there either, but more slowly.',
  (_, m) => m.km >= 15 && m.km < 75 && 'There was a woman from there. She said that at home they had stairs in the garden, going down, and nobody knew where to. She put her potatoes there.',
  (_, m) => m.km >= 15 && m.km < 75 && 'I was there once, because of a cow. The cow was not there. It is a hill with wind on it.',
  (_, m) => m.km >= 15 && m.km < 75 && 'One must not take anything from there. Everybody has something from there.',
  (_, m) => m.km >= 75 && 'I have never been there. I know it from somebody who had an aunt there.',
  (_, m) => m.km >= 75 && 'That is far. When somebody told a long story one said: now he is there. And if he did not stop: now he is on the way back.',
  (_, m) => m.km >= 75 && 'It is farther than one thinks, my father said, and he had not been there either.',
  (_, m) => m.km >= 75 && 'From there came the man with the needles. He came every autumn, and each time he said that he would not come again.',
  (_, m) => m.km >= 75 && 'You send people there when you want to be rid of them. Go and see whether it is still there. One says that to children.',
  (_, m) => m.km >= 75 && 'I only know the name. It comes in the story. I always thought that it was made up, until I saw it on the bus.',
  sly((_, m) => m.km < 75 && 'They say that there is something in it. Of course they say it. There has to be something in it, otherwise it would only be a hill.'),
  dry((_, m) => m.km < 75 && 'You are digging there? Well. It will not run away from you.'),
  gentle((_, m) => m.km < 75 && 'I should like to see that once more from the top. I shall not walk up there any more. You could tell me whether one can see the smoke from here.'),
  brusque((_, m) => m.km < 75 && 'There is nothing there. Go and see.'),
  formal((_, m) => m.km < 75 && 'One greets when one goes past. Not aloud. One takes the hat off, and one can also do that because it is warm.'),
];

export type OfMark = (x: X, m: Mark) => Say | false | undefined;
export const LAND: Shelf<OfMark> = [
  (x, m) => m.kind === 'river' && m === x.land.river && 'That is ours. It has taken two fields and a mill in my time, and it never brought anything back but wood.',
  (_, m) => m.kind === 'river' && 'You only notice what it is called when you come to a second one.',
  (_, m) => m.kind === 'river' && 'It runs the wrong way. So my mother said. She came from the other side.',
  (_, m) => m.kind === 'river' && 'There are fish in it that have no name, because nobody has got one out.',
  (_, m) => m.kind === 'river' && 'One must not say the name while one is standing in it. Or one must. I have always got that the wrong way round, and I am still here.',
  (_, m) => m.kind === 'river' && 'It was dry once, for a summer. At the bottom lay everything that people had said they had lent.',
  (_, m) => (m.kind === 'range' || m.kind === 'peak' || m.kind === 'plateau') && 'Behind that there are other people. We did not think much of them. They will have said the same.',
  (_, m) => (m.kind === 'range' || m.kind === 'peak') && 'If you can count the trees on it, it is going to rain. If you cannot see it, it is raining.',
  (_, m) => (m.kind === 'range' || m.kind === 'peak') && 'My father pointed at that one when he wanted to say how long something would still take.',
  (_, m) => (m.kind === 'range' || m.kind === 'peak') && 'Up there somebody turned to stone because he laughed at the wrong moment. They show you the stone. He does not look as if it had been worth it.',
  (_, m) => m.kind === 'volcano' && 'It smokes. That is better than when it does not smoke, they say, then it is thinking.',
  (_, m) => m.kind === 'volcano' && 'One does not say the name aloud in summer. In winter one may complain about it.',
  (_, m) => m.kind === 'lake' && 'It has no bottom. Somebody let down a rope, and then he had no rope.',
  (_, m) => m.kind === 'lake' && 'It takes one a year. In the years when it does not take one people get nervous.',
  (_, m) => m.kind === 'forest' && 'One used to be able to go through it for three days. Now one can hear the road from the middle.',
  (_, m) => m.kind === 'forest' && 'If you got lost in there you had to turn your jacket inside out. I did that. Then I was lost with my jacket inside out.',
  (_, m) => m.kind === 'marsh' && 'You walk where the grass is short. And if there is no short grass you turn round, that is all one has to know about it.',
  (_, m) => m.kind === 'marsh' && 'Lights go about on it. My grandmother greeted them. One of them was a man with a lamp who was looking for his boots.',
  (_, m) => (m.kind === 'sea' || m.kind === 'gulf' || m.kind === 'strait') && 'It has one name here and another one over there, and the fish do not mind.',
  (_, m) => (m.kind === 'sea' || m.kind === 'gulf' || m.kind === 'strait') && 'One only says the name in stories. Otherwise one says: outside.',
  (_, m) => m.kind === 'island' && 'That is where we are. One forgets it.',
  (_, m) => m.kind === 'valley' && 'It has the sun one hour longer, and they let you feel it.',
  (_, m) => m.kind === 'cape' && 'Behind that one it blows. Before it one has time to think about it.',
  (_, m) => m.meaning !== undefined && m.meaning.clear && `There is ${what(m.meaning.concepts)} in it. That is also what it looks like, for once.`,
  (_, m) => m.meaning !== undefined && m.meaning.clear && `${Cap(what(m.meaning.concepts))}, one hears that. They had not much time when they gave the names. They were on the way.`,
  (_, m) => m.meaning === undefined && 'Nobody knows what that means. It was here before us, and the name with it.',
  (_, m) => m.meaning === undefined && 'That is one of those names that one says and thinks nothing of. Like one’s own.',
];

/** The months, by what they are called after. */
export const MONTHS: Partial<Record<ConceptId, string>> = {
  harvest: 'Nobody gets married then, and nobody dies if he can help it.',
  storm: 'You tie things down. My father once tied down the priest, by mistake, he was standing in front of the cart.',
  hunger: 'The store is empty and the field is green. One goes out and looks at it.',
  fire: 'One makes a large one, and jumps over it, the ones who want to get married. I was singed.',
  bird: 'They come back, and the first one has always been seen by somebody else.',
  flood: 'The things from the cellar stand in the bedroom, and one eats sitting on the potatoes.',
  fish: 'You can get them out with a basket. For two weeks you want nothing else, and after that you want anything else.',
  dead: 'One puts out a plate for each. There were years with more plates than people.',
  leaf: 'You go out one morning and it is green, and somebody has a cold.',
  first: 'That is where it begins. Not with yours, with yours it begins in the middle of the night.',
  sow: 'You do not talk while you sow. Afterwards there was a great deal to be made up.',
  seed: 'You count them out on the table. Whoever ate one had to say so.',
  heat: 'People sleep outside, and one hears everything.',
  lamb: 'One does not go to bed. One has boots on under the blanket.',
  wind: 'One hangs the washing out in the evening and fetches it in the morning from the neighbours.',
  cold: 'One wears everything one has. One could tell from it who was rich, he could still bend.',
  ice: 'You can go across on foot then, to the relatives. So one hoped for a mild one.',
  wool: 'Everybody smells the same. It is a good month for weddings.',
  plough: 'One goes behind the ox, and sees what one sees.',
  milk: 'There is so much that one washes in it. My sister did. The flies were very fond of her.',
  sun: 'There is nothing to say against it.',
  rain: 'One plays cards. In my time a cow changed hands in it three times.',
  snow: 'One digs in the morning, and in the evening one digs back.',
  wine: 'One treads it, and then one sings, and then one lies there.',
  'new-year': 'One gives everything back that one has borrowed. That is why one saw nobody for the week before.',
  dark: 'One sleeps, and gets up to eat, and somebody tells something. It was not the worst.',
  flower: 'One sneezes.',
  frog: 'One could not hear oneself pray.',
  goat: 'They have only one thing in their heads. The priest closed the shutters.',
  grass: 'One lets everything out, and it jumps, the old cows too. One should not laugh.',
  drought: 'One goes to the well in the evening and looks in, and says nothing at home.',
  feast: 'One pays for it until the next one.',
};
export const MONTH_PLAIN: Shelf<(x: X) => Say | false> = [
  'What it is called after, nobody knows. It is a short one.',
  'In that one I was born. My mother said that it was the wrong one, there was so much to do.',
  'Nothing happens in it. One is glad.',
  'That one the other language has got rid of. It has twelve, and they are all about the same length. It must be boring.',
  'My father always forgot that one. When we had got to it he said: already?',
];

/** Gods, by what they are for. */
export const GODS: Record<string, readonly string[]> = {
  sun: ['Every morning, and one is supposed to be grateful every morning. My father managed it until about Wednesday.'],
  moon: ['One bows, three times, when it is new, and turns one’s money over. We had one coin. It was quite worn.'],
  sky: ['That is the old one. Nobody asked him for anything, he was too high up. One mentioned him.'],
  storm: ['When he makes a noise you cover the mirror and put the scissors away. I still do it. The scissors are always gone afterwards.'],
  river: ['She gets the first of everything, bread, beer. A cup of it, over the shoulder. You must not look where it goes. My uncle looked, and drank the next one himself.'],
  water: ['She gets the first of everything, over the shoulder. You must not look where it goes.'],
  sea: ['One says that he is asleep. One says it quietly, in the boat. If one has to spit one does it on the land side.'],
  fire: ['That one lives in the stove. You do not throw onion skins in, he sneezes. My mother had seen it.'],
  grain: ['She gets the last sheaf. It stands in the corner until spring, with a scarf on, and the mice have a good winter.'],
  earth: ['You ask her when you dig. You did not know that? Well. You have done a good deal of digging.'],
  healing: ['One hung up for him what hurt, made of dough. A foot, a hand. The birds did not care what it was.'],
  war: ['We do not need that one any more. One still says his name when one has hit one’s thumb.'],
  love: ['One writes nothing down about that one. One puts honey on the doorstep, and then the ants come, and they are also in love, I suppose.'],
  death: ['That one one does not call. I am saying it once, and you do not repeat it. So. Now we knock on the table.'],
  underworld: ['That one one does not call. I am saying it once, and you do not repeat it. So. Now we knock on the table.'],
  craft: ['Whoever makes something spits on it first and says that name. A good pot has been spat on.'],
  trade: ['He looks the other way when one weighs. That is what one gives him something for.'],
  writing: ['I do not know what that one is for. He counts, they say. He sits up there and counts. When something was missing one said: he will know.', 'He is the one who keeps the list. Of what, nobody could tell me. One was afraid of him all the same, more than of the storm.'],
  wisdom: ['One asked for that when it was too late.'],
  justice: ['One swears by that one. With the left hand behind one’s back it does not count. Everybody knows that, he does too.'],
  fate: ['She spins, or she cooks, it depends on whom you ask. When something went wrong one said: she was talking to somebody.'],
  herds: ['He gets a drop from every cow, on the ground. The cat knew the place.'],
  hunt: ['You say thank you to that one before you know whether you have got anything. Afterwards it is often too late to be polite.'],
};

const mine = (x: X, s: Soul): string => (['elder', 'midwife', 'singer'].includes(s.role) ? `the ${s.role === 'elder' ? 'oldest one here' : s.role}` : s.role === 'neighbour' ? 'somebody from the lower houses' : `my ${x.kin(s)}`);
/** People, what they were called and what became of it. */
export const PEOPLE: Shelf<(x: X, s: Soul, meaning: string) => Say | false> = [
  (x, s, m) => m !== '' && `${mark('', s.name)}, that was ${mine(x, s)}. It means ${m}. You would not have thought so.`,
  (x, s, m) => m !== '' && `${Cap(mine(x, s))} was called ${mark('', s.name)}. ${Cap(m)}. ${He(s)} heard that every day of ${his(s)} life, with a comma in front.`,
  (x, s, m) => m !== '' && `${mark('', s.name)}, ${mine(x, s)}. That is ${m}. They called ${him(s)} that because an uncle had died who was called that, and he had been called after an uncle.`,
  (x, s) => s.died > 0 && `${mark('', s.name)}. ${Cap(mine(x, s))}. ${He(s)} ${went(x, s)}, in the year when I was ${x.at(s.died)}.`,
  (x, s) => `${mark('', s.name)}, ${mine(x, s)}. If one wanted something from ${him(s)} one said it with a long tail.`,
  (x, s) => `${mark('', s.name)}. That was ${mine(x, s)}. There were three of that name, so one said ${mark('', s.name)} ${x.pick(`ears/${s.key}`, ['with the ears', 'from the corner', 'who coughs', 'the short one'])}.`,
  (x, s, m) => m !== '' && `${mark('', s.name)}. ${Cap(m)}, if you like. ${Cap(mine(x, s))}. ${He(s)} did not like it, and signed with a cross.`,
  (x, s, m) => m === '' && `${Cap(mine(x, s))} was ${mark('', s.name)}. It does not mean anything. One hears it across a field, that is the main thing.`,
];

/** What can be seen in the sky. */
export const STARS: Partial<Record<ConceptId, readonly (Say | ((x: X) => Say | false))[]>> = {
  sun: ['When it goes down behind the shed it is winter, and when it goes down beside it, it is not.'],
  moon: ['There is a woman in it with a bucket. In the other language it is a man. I have looked again, it is a woman.'],
  star: ['They belong to people. When one falls you say: not mine.'],
  'wandering-star': [(x) => `There are ${number(x.own.tongues.planet.sky.wanderers.length)} that wander. The red one is a bad sign, and the ${x.own.tongues.planet.sky.wanderers[0]!.colour === 'red' ? 'other' : x.own.tongues.planet.sky.wanderers[0]!.colour} one a good one, and if both are there it is up to you.`],
  comet: ['My grandmother saw one. For a month it stood over the priest’s house, and he became quite friendly.'],
  dawn: ['There is one that comes with it. When my father saw that one he got up. We saw it as well, and kept our eyes shut.'],
  'full-moon': ['One can sew by it, white on white. Black one has to leave until there is a day.'],
  'new-moon': ['One cuts wood then, and hair, so that it does not grow. Wood does not grow in any case, I said. I was sent to bed.'],
  eclipse: ['One bangs on pots. I was seven, and it was the finest day of my life.'],
  night: ['One counts from that, not from the day. Three nights, one says, and then I shall come.'],
};
