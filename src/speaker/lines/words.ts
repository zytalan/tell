/**
 * What there is to say about single words. Every remark stands under the conditions in which it can be true: no goat on a
 * roof where these people keep no goats. A remark follows on the word itself ("Pot. {0}. ..."); one that begins with "="
 * says the word where it wants it.
 */
import type { ConceptId } from '../../history/types.ts';
import { do_, you } from '../../text/say.ts';
import { c, cl } from '../../tongue/meaning.ts';
import { brusque, cheerful, formal, gentle, Cap, He, he, many, nameOf, number, type Shelf, type WordRemark, type X } from '../talk.ts';
import type { Soul } from '../life.ts';

const grown = (q: Soul | undefined): q is Soul => q !== undefined;
/** Somebody who drowned, burned, and so on, the nearest first. */
const by = (x: X, how: Soul['how']): Soul | undefined => x.me.souls.find((q) => q.died > 0 && q.how === how && q.died > x.me.born + 4 && q.role !== 'neighbour');
const cattle = (x: X): string => nameOf(x.beasts.find((q) => q !== 'hen' && q !== 'goose') ?? 'dog');
const herdOf = (x: X): string => many(x.beasts.find((q) => q !== 'hen' && q !== 'goose') ?? 'dog');
const poultry = (x: X): ConceptId | undefined => (x.herd('hen') ? 'hen' : x.herd('goose') ? 'goose' : undefined);

export const BY_CONCEPT: Partial<Record<ConceptId, Shelf<WordRemark>>> = {
  // -- Water -------------------------------------------------------------------------------------------------------------
  river: [
    (x) => x.land.river && `It has a name too, ${x.land.river.called}. Nobody uses it. There is only the one.`,
    (x) => x.land.river && 'You wash above the neighbours. They wash above theirs. The people at the mouth have to be very friendly.',
    (x) => !x.land.river && 'We would have liked one.',
  ],
  water: [
    (x) => `That was the first one ${x.young.called} had from me. ${He(x.young)} was two. ${He(x.young)} still says it as if ${he(x.young)} were two.`,
    'You ask for it like that, with nothing around it. If you say please they think you are ill.',
    (x) => x.f && 'Two buckets, forty steps there and sixty back.',
  ],
  flow: ['Of water. Of a nose. Of people going home from a wedding.', (x) => x.land.river && 'It does that all night. Guests complain.'],
  flood: [
    (x) => x.land.river && x.herd('pig') && `We had one when I was ${number(x.num('flood', 7, 13))}. A pig house came past with the pig on the roof. He looked annoyed.`,
    (x) => x.land.river && 'It came into the house once and took the shoes. Not all of them. The left ones.',
    (x) => !x.land.river && 'I have never seen one. My grandmother talked about one as if she had made it herself.',
  ],
  ford: ['You go in above the big stone, not at the big stone. Strangers go in at the stone, and then there is something to look at.', (x) => x.land.river && 'It moves. Every spring somebody has to find it again. That was a job for boys.'],
  bank: ['There are two, and the grass is on the other one.', (x) => x.land.river && `${Cap(herdOf(x))} go down it by themselves. Up is another matter.`],
  spring: ['So cold that it hurts the teeth. I had teeth.', 'Behind the house of the rich ones. They found it, they said. It was there.'],
  mouth: [
    (_, f) => f.also.includes('door') && 'The same as for a door. Shut it goes for both.',
    'The teacher wanted it shut, and the tooth doctor wants it open.',
  ],
  deep: ['Of water. In the other language they say it of people as well. I have met a few, one could stand in all of them.'],
  swift: ['My father said it of the doctor when he was going away.'],
  fish: [
    (x) => x.land.sea && `I do not like it. ${Cap(number(x.age))} years beside the sea and I do not like it.`,
    (x) => x.land.sea && 'That is all of them together. Each one has a name of its own. How long have you got?',
    (x) => !x.land.sea && 'Small ones, with bones. You are longer about it than it is worth.',
  ],
  boat: [
    (x) => x.soul('uncle') && (x.land.sea || !!x.land.river) && poultry(x) && `My uncle had one. It is lying behind the shed, upside down, and the ${many(poultry(x)!)} are in it. It has never been so dry.`,
    (x) => (x.land.sea || !!x.land.river) && 'You do not say that yours is good. You say it is still holding.',
  ],
  drown: [
    (x) => {
      const q = by(x, 'water');
      return q && `${Cap(x.my(q))} did, when I was ${x.at(q.died)}. ${He(q)} was a good swimmer. The others stayed out of the water.`;
    },
    'It is quiet. People think that one shouts.',
  ],
  bridge: [
    (x) => x.land.river && `There was none until I was ${number(x.num('bridge', 15, 24))}. Before that we were wet and sooner there.`,
    (x) => x.land.river && 'They built it where the engineer had his tent. That is not where anybody goes.',
  ],

  // -- The sea --------------------------------------------------------------------------------------------------------------
  sea: ['You do not turn your back on it. That is not wisdom. You get wet.', (x) => x.land.sea && 'You hear it in here, behind the stove. After a while you hear only when it stops.'],
  wave: ['Every seventh is a big one, they say. I counted once, for a whole afternoon. It is not so.'],
  shore: ['What lies there belongs to the one who sees it first. There are two families that have not spoken since a barrel.'],
  island: ['That is a place where everybody knows what you had for supper.'],
  ship: ['That is a large one, with people on it who do not greet.', 'They go past out there. We used to wave.'],
  sail: [(x) => x.land.sea && 'They were sewn in the kitchen. For a week in winter you could not get to the stove.', 'If it is patched it is somebody from here.'],
  harbour: ['Two posts and a smell. But that is the word.'],
  salt: [
    (x) => poultry(x) && `Two eggs for a cup of it, when I was small. Then three. I could tell you the year by the price.`,
    'The box had a lid with a hook. The honey stood open.',
    'You do not lend it. You give it, and then you talk about it.',
  ],
  storm: [(x) => x.grows('bean') && 'It put the neighbours’ roof into our beans. They wanted it back.', 'One sits in the middle of the house and nobody says anything, and then somebody says it is less.'],
  sailor: ['They came home with money for three days.'],
  net: ['My fingers know that. I could make one now in the dark, and I could not tell you how.'],

  // -- Hills and heights ----------------------------------------------------------------------------------------------------
  mountain: [
    (x) => x.land.heights && 'Over there. You will see it when the weather is good. If you see it very well it is going to rain.',
    (x) => x.land.heights && `${x.land.heights.called}. When my grandmother said the mountain she meant that one, and when she said the other one she meant all the rest.`,
  ],
  hill: ['Whatever you have to stop on to get your breath. It used to be that one there. Now it is the step to the shed.'],
  stone: ['In the field, in the shoe, in the beans. We never sold one.', (x) => x.is('dry') && 'We have enough of those. Take one with you.'],
  valley: ['That is where the good land is, and the other people.'],
  snow: [(x) => x.land.snow && 'It is late this year. They said that when I was small as well.', (x) => x.land.snow && 'Eat it when it is new. Not beside the house, you know why.', 'I have seen it on the hills. I was content with that.'],
  peak: ['Nobody goes. What would you do there?'],
  cave: [(x) => cattle(x) !== 'dog' && `My father kept the ${herdOf(x)} in one when it rained. You smell it before you see it.`],
  cold: ['You say it when you come in, and then somebody says that it used to be colder.', (x) => x.land.snow && 'There is the cold in the nose and the cold in the feet. The one in the feet is the one to listen to.'],
  high: ['Prices, water, and my sister’s voice.'],
  pass: [(x) => x.land.snow && 'Shut from the first snow until the priest said it was open. He felt it in his knee.'],
  goat: [
    (x) => x.herd('goat') && 'There is no word for one that gets out. That is the word.',
    (x) => x.herd('goat') && 'Do not look at her when she is on the roof. She does it for that.',
    (x) => x.herd('goat') && 'I have known people I would have given for one.',
    (x) => !x.herd('goat') && 'We know the word. Nobody here keeps them. Nobody here is as patient as that.',
  ],
  eagle: [(x) => x.herd('sheep') && 'He takes lambs, they say. I saw a dog take one, and the eagle got the blame.', 'One looks up and then one counts the hens. Well, one did.'],
  path: ['If two can walk on it side by side and quarrel, it is a road.'],
  horn: ['One you drink from and one you blow. Do not mix them up, there was one who did.'],

  // -- The yard ---------------------------------------------------------------------------------------------------------------
  cow: [
    (x) => x.herd('cow') && 'Ours has a name. You do not call her by the word, or she looks round to see who is meant.',
    (x) => x.herd('cow') && 'You put your forehead against her. So early in the morning nobody else lets you.',
    (x) => x.herd('cow') && 'When she lies down in the middle of the field it will rain, or she is tired. My father said that this was how one knew.',
    (x) => !x.herd('cow') && 'They had them in the next village. We got the milk, and the talk about the milk.',
  ],
  ox: [
    'He was a bull once and does not remember. One wants him like that.',
    'They go in twos. If one of them died you did not have half a team. You had an ox that stood about.',
    (x) => x.pa.trade === 'farmer' && 'My father talked to his, out there. In the house he did not talk so much. We used to go and listen behind the wall.',
  ],
  bull: ['There was one for the whole village, and nobody wanted to have him.', 'He was fetched once a year, and always there was a new piece of fence to pay for.', gentle('He let himself be led by a girl of six, on a string. It was the string that he believed in.')],
  calf: [(x) => x.herd('cow') && 'If you stand still it sucks at your coat. I have had coats that were longer on one side.', 'One also says it of a big boy who has sat down on something.'],
  pig: [
    (x) => x.herd('pig') && 'He had a name until the autumn. From then on one said the pig.',
    (x) => x.herd('pig') && 'They know when the day has come. Everybody is so friendly.',
    (x) => !x.herd('pig') && 'Those who keep them say that they are clean. They say it while they are washing their hands.',
  ],
  donkey: [
    (x) => x.herd('donkey') && 'When he stops you can hit him or you can sit down. It takes the same time.',
    (x) => x.herd('donkey') && 'If you talked too long he went home without you. You met him at the gate, and he looked at you.',
    (x) => !x.herd('donkey') && 'We had the word and no donkey. The word was not lying idle.',
  ],
  ram: ['There was one who waited behind the wash house. Not every day. That was the bad thing about it.', (x) => x.herd('sheep') && 'For eleven months you can talk to him.'],
  ewe: [
    (x) => x.herd('sheep') && 'If she will not have the lamb you tie the skin of her dead one round it. Then she will. I was always sent out for that, and always looked through the crack.',
    'You say that when you are buying. Once she is at home she is a sheep.',
  ],
  kid: [(x) => x.herd('goat') && 'On the first day it stands on its mother, and on the second it stands on the table.', (x) => x.herd('goat') && 'You must not laugh at it. It does it again if you laugh.', 'You say it to children too, and they are proud until they have seen one.'],
  hen: [
    (x) => x.herd('hen') && 'If you want to find out where she lays you have to look as if you were looking for something else.',
    (x) => x.herd('hen') && 'She can count to one. You leave her one egg, and for her they are all there.',
    (x) => !x.herd('hen') && 'Too cold for them here, or they do not like us.',
  ],
  goose: [
    (x) => x.herd('goose') && 'Better than a dog. A dog you can give something.',
    (x) => x.herd('goose') && x.sib !== undefined && `${Cap(x.my(x.sib))} was bitten by one, and from then on ${he(x.sib)} could run.`,
    (x) => !x.herd('goose') && 'They fly over. When they fly over, my mother said, one counts the wood.',
  ],

  // -- The storeroom -----------------------------------------------------------------------------------------------------------
  barley: [
    (x) => x.grows('barley') && 'It pricks. You still have it in your shirt when it is snowing.',
    (x) => x.grows('barley') && 'The bread of it you have to eat today. Tomorrow you can build with it.',
    (x) => !x.grows('barley') && 'That came in sacks, for people with a weak stomach.',
  ],
  wheat: [
    (x) => x.grows('wheat') && 'You bite on a grain. If it cracks you may cut, and if it gives you go home again.',
    (x) => x.grows('wheat') && (x.grows('barley') || x.grows('millet')) && 'That one we sold. What we ate was the other.',
    (x) => !x.grows('wheat') && 'White bread. That was when somebody had died.',
  ],
  millet: [
    (x) => x.grows('millet') && 'The birds know the day better than you do. We stood there with pot lids, all the children, and hated it.',
    (x) => x.grows('millet') && x.herd('hen') && 'At weddings one threw it. So the hens came to every wedding.',
    (x) => !x.grows('millet') && 'The teacher’s wife had some for a bird in a cage. For people I have never seen it.',
  ],
  rice: [
    (x) => x.grows('rice') && 'Your feet are in the water and your head is in the sun, and between them is your back.',
    (x) => x.grows('rice') && 'If there was none of it you had not eaten. You had only had something.',
    (x) => !x.grows('rice') && 'It is sold in bags. The word is older than the bags, I do not know how that can be.',
  ],
  flour: ['The door of the cupboard always had my mother’s hand on it, in flour. One could see how tall she was.', 'One sifts it because of the beetles. If there are guests one says: because of the lumps.'],
  bean: [
    (x) => x.grows('bean') && 'They climb up everything that stands still. My grandfather did not sit in the garden for long.',
    'You put them in water the evening before. If you forgot, then there was no dinner, and everybody knew whose turn it had been.',
  ],
  wine: ['It is for guests, and the guests know where it stands.', 'My father took it for his stomach. His stomach was at its worst at weddings.'],
  jar: [
    (x) => x.me.trade === 'potter' && 'To pull it up takes one breath. Then you wait for nine days to see whether it cracks.',
    'The lid is always from another one.',
    'You carry it on the hip, and in time that hip is higher. Look at the old women when they stand and wait.',
  ],
  basket: ['With the bottom you quarrel until the third row. After that it makes itself.', 'There was one with a lid, for eggs and for the cat. The cat remembered it.'],
  sack: ['When it is worn out you make an apron of it. I went to school in one. One could still read what had been in it.', 'Two people carry it better than one, and both of them carry more than the other.'],
  cheese: [
    (x) => (x.herd('goat') || x.herd('sheep') || x.herd('cow')) && 'You turn it every day and say nothing while you do. Why, I do not know. One said nothing.',
    'The knife ought to come out clean. If it does not come out at all, it is from my aunt.',
  ],

  // -- Metals and weights ---------------------------------------------------------------------------------------------------------
  copper: [
    (x) => x.me.trade === 'smith' && 'That one is good-natured. It lets you take a thing back. Iron forgives nothing.',
    'We had a kettle of it. One saw oneself in it with a very big nose, and pulled faces, and then the milk boiled over.',
  ],
  bronze: ['The bell is of that. For a funeral it is a good bell. For a wedding it does what it can.', 'It is the same colour as the other one, only it knows more.'],
  tin: ['A man came round and put it into the pans. He slept in the shed and he sang, and after that we could eat out of them again.', 'It cries when you bend it. You did not know that. Bend some.'],
  iron: [
    (x) => x.me.trade === 'smith' && 'While it is red you may have opinions. After that you have what you have.',
    (x) => x.land.snow && 'Do not put your tongue on it in winter. Everybody has been told that, and everybody has done it.',
    'A nail was something. You pulled it out, you hit it straight, you put it in your pocket, and then you sat down.',
  ],
  lead: [
    (x) => (x.land.sea || !!x.land.river) && 'It hung on the nets, below. A boy from our row used to chew on it. He is a policeman now.',
    'You pour it into water when the year turns, and then it is a ship, or a man on a horse. It is always a lump.',
  ],
  pound: ['Ours was a stone by the door. When we bought, my mother took the other one.'],
  ounce: ['That is for medicine, and for people who sell gold. We had a pinch.'],
  cubit: [
    (x) => x.soul('uncle') && 'From here to the elbow. So one sent my uncle to buy cloth. He had the arms for it.',
    'Mine has got shorter. The door has not.',
  ],
  heavy: ['Of a sack. Of bread that has not risen. Of a child that has gone to sleep.', 'The way there it is not. On the way back it is.'],
  timber: [
    (x) => x.me.trade === 'carpenter' && 'It goes on working long after you have stopped. At night you hear it, up in the roof.',
    'As long as it stands there it is a tree. When somebody owes you money for it, it is this.',
  ],

  // -- Counting ----------------------------------------------------------------------------------------------------------------------
  one: ['When two people lift something, nobody lifts at that one.', 'When you call a child it is still nothing. At three it comes.'],
  two: ['Eyes, shoes, and the opinions in my sister’s house.'],
  three: ['At that one you lift. The guest lifts one too early, always.'],
  four: ['A table, a beast, a house. With one less it rocks.'],
  five: [(_, f) => f.also.includes('hand') && 'That is the hand as well. So far anybody can count.', 'For the next one you have to put down what you are holding.'],
  six: ['There it gets difficult, because the first hand is full.'],
  seven: ['We had a game with stones, and whoever had so many had to shut his eyes. I do not remember what for.'],
  eight: [(x) => x.sib !== undefined && `When we played at hiding, ${x.my(x.sib)} went straight from seven to nine. ${Cap(he(x.sib))} found everybody.`],
  ten: ['Then the fingers are used up, and one makes a mark on the door post. There are still some there, from my father. Nobody knows what of.'],
  twenty: ['Fingers and toes. For more you need a second person.'],

  // -- Sky and weather ------------------------------------------------------------------------------------------------------
  sky: [brusque('What about it? It is up there.'), 'You look at it in the morning. Then you look at the neighbour’s washing, whether she thinks the same.'],
  sun: ['My father took his hat off to it. In the evening he kept it on.', (x) => x.land.wet && 'I will tell you the word and you must imagine the rest.'],
  cloud: [(x) => x.land.heights && `There is a flat one that sits on ${x.land.heights.called}. We call it the lid. When the lid is on, take the washing in.`],
  wind: ['There is always somebody who has left the door open.', (x) => x.land.sea && 'From the sea it smells and from the land it brings dust into the butter. My mother liked neither.'],
  rain: [(x) => x.land.wet && 'My father counted it in shirts. One-shirt rain, two-shirt rain.', (x) => x.land.dry && 'When it comes everybody goes and stands in the door. Nobody says anything clever.', 'On the day the hay lies. Every year. It is nothing personal.'],
  lightning: ['It went in at the chimney at my aunt’s and out at the door, and it took the spoons.'],
  thunder: ['You count from the lightning on. My sister counted very fast, to be further away.'],
  shadow: ['You do not step on somebody else’s. We did nothing else for a whole summer.'],
  heat: [(x) => x.land.hot && 'You can also just say yes.', 'That is when the dogs lie down in the road and the cart goes round them.'],
  bright: ['A morning, a pot, and one boy in our school.'],

  // -- Night ----------------------------------------------------------------------------------------------------------------
  night: ['It is longer than it was. I have asked, they say no.'],
  moon: ['You do not point at it, your finger swells. I pointed at it once, and it did.', (_, f) => f.parts?.some((p) => p.concept === 'sun') && 'The sun for at night. That was enough for us.'],
  star: ['My father knew nine by name. The others, he said, were there to fill it up.'],
  dark: ['A child that is afraid of it is told to count. It does not help, but it takes time.'],
  'full-moon': ['Good for walking home. Bad for stealing.'],
  'new-moon': [(x) => (grown(x.soul('rival')) ? `Good for stealing. When one said that, one looked at the house of ${x.soul('rival')!.called}.` : 'Good for stealing, people said, and then they did not look at anybody.')],
  month: ['They all have names. Ask me for them on another evening, it is a list.'],
  sleep: ['I do that by day now. At night I listen to the roof.'],
  dream: ['One tells it before breakfast or not at all. My aunt told hers through the whole breakfast.'],
  evening: ['When you come it is that. When you go it is late.'],
  dawn: ['Old people see it every day. It is not worth getting up for, but one is up.'],
  ghost: ['I do not believe in them. I leave the lamp on for other reasons.', 'There was one in the mill. All he did was move the sacks. The miller said so when there was one too few.'],

  // -- The year ---------------------------------------------------------------------------------------------------------------
  year: [(x) => x.herd('cow') && `The paper says I am ${number(x.age)}. My mother said I was born in the year with the two calves. That is another year.`, 'You say how many you have, and then the other one says how many he has. That is a conversation.'],
  winter: [(x) => x.land.snow && cattle(x) !== 'dog' && `You count a person in winters. A ${cattle(x)} in summers.`, (x) => x.land.hot && 'It rains more, that is all. The word had to have something to do.'],
  summer: [(x) => x.land.summer < 14 && 'We had one when I was nine.', (x) => x.land.hot && 'All of it, more or less.', 'Everybody says they like it, and then they sit in the cellar.'],
  springtime: ['Everything is thin then. The beasts are thin and the store is empty. Nobody here ever sang about it.'],
  autumn: [(x) => x.herd('pig') && 'You kill the pig and are sorry and eat well.', 'That is for mending things you were going to mend in spring.'],
  season: ['People say there are four. It depends on what you have to do.'],
  harvest: ['Everybody quarrels then. The rest of the year there is no time.'],
  feast: ['You eat until it is work.'],
  day: ['How many have you got left? Here, I mean.'],
  old: ['Of a coat it is a complaint. Of a person you say it as if he had learned it.', cheerful('They used to say it of others.')],
  new: ['Boots are that until the evening.'],

  // -- Fire and kitchen ---------------------------------------------------------------------------------------------------------
  fire: [(x) => grown(x.sib) && `You do not shout it for fun. ${Cap(x.my(x.sib!))} did, once. The whole village came with buckets, and they did not go home with full ones.`, 'It has to be asked in the evening and thanked in the morning. My grandmother did. I just put wood on.'],
  smoke: ['It goes to where the guest sits.'],
  ash: ['You keep it. For the path, for the soap, for the hens to roll in.'],
  burn: ['Porridge, hair, a letter.'],
  hearth: ['You do not spit in it. You are not even supposed to want to.'],
  charcoal: [(x) => x.land.forest && 'The people who made it came down twice a year. They were quite black and very polite.'],
  light: [(x) => `${x.young.called} says it comes on at six. I have the lamp, that comes on when I want.`],
  lamp: [(x) => `${x.young.called} says switch it on. We lit ours. I say it to both of them.`],
  warm: [(x) => x.herd('cat') && 'Of bread, of the stove, of the place where the cat has been.'],
  cook: ['What is there to say. You stand there.', (x) => grown(x.mate) && !x.f && `${x.mate!.called} could. I can boil things.`],
  pot: ['=My mother said {it} as if it were already broken. Pot.', 'One was for milk and one was for the rest, and if you mixed them up you heard about it until harvest.'],
  house: [(x) => cattle(x) !== 'dog' && `Whatever is under the roof is that. So the ${cattle(x)} counts too.`, 'You say the name of whoever built it. This one is still called after a man I never saw.'],
  bread: ['Yesterday’s is better. With milk on it.', 'Never upside down. If it lies upside down somebody at the table is lying. We turned it over behind my uncle’s back.'],
  meat: ['Twice a month, and when something died.'],
  milk: [(x) => x.me.souls.some((q) => q.key.startsWith('younger')) && 'The skin on it was for the youngest. I had it for two years, and then there was a new one.', 'If it turns you say nothing and make cheese.'],
  oil: ['You put it on hinges, on salad and on the dead. Not from the same jug.', 'It finds the hole in the jar before you do.'],
  eat: [
    (x) => `You say that to a guest before he sits down. ${x.phrase('Eat.', do_('eat'))}. You do not ask him if he is hungry. What is he to say?`,
    'It is not the same as having supper. For supper there was an order.',
  ],
  drink: [(x) => grown(x.soul('uncle')) && 'My uncle did.', 'Water, mostly. I am told there are countries.'],
  grind: ['Every morning before it was light. I woke up by that sound. Then there was a mill, and we all came late.'],
  bowl: ['Each had his own. My father had the one with the chip. He said he did not mind, and then he minded.'],
  knife: ['You do not hand it to anybody. You put it down and he takes it up.'],
  honey: ['For a bad throat. I had a great many bad throats.'],
  beer: ['The women made it and the men talked about it.'],
  sweet: ['An apple, a child asleep, and what the shopkeeper’s wife is to customers.'],

  // -- The body ---------------------------------------------------------------------------------------------------------------
  head: ['You pat a dog on it. Not a child, or it stops growing. My cousin was patted.'],
  eye: ['This one is good. That one sees that you are there.'],
  ear: ['If they burn somebody is talking about you. Mine have been cool for years.'],
  nose: [(x) => `My father’s. ${x.young.called} has it too, the poor thing. It comes in with it first.`],
  tooth: ['I have nine. The smith has the rest.', 'Two of mine meet.'],
  tongue: [(_, f) => f.also.includes('language') && 'The same word as for what we are doing here.', 'The nurse wants to see it. I have never been told what she sees.'],
  hand: ['Show me yours. Well. You have never milked anything.'],
  foot: ['If they are warm you can sleep. All the rest is talk.'],
  leg: ['The left one knows the weather. The right one knows nothing.'],
  heart: ['The doctor says mine is too large. He did not mean it as praise.', 'It is for soup, too. Write that down, people throw it away.'],
  belly: ['That is not a rude word. In the other language they look at the floor. With us you ask after it.'],
  back: [(x) => `That goes first. I was ${number(x.num('back', 38, 47))}, and it was a sack of somebody else’s.`],
  blood: [(x) => x.herd('pig') && 'With onion and barley, in the gut. You are writing? That is worth writing.', 'You bend the head forward. Everybody bends it back.'],
  bone: [(x) => x.dog && 'He has a good one buried, and he has forgotten where. I saw it. I know where.', 'The one in the elbow is the one that tells you things.'],

  // -- Sickness -----------------------------------------------------------------------------------------------------------------
  sick: [(x) => grown(x.soul('aunt')) && 'First you are that, then you are difficult, then you are dead. My aunt was difficult for eleven years.', (x) => cattle(x) !== 'dog' && `When the ${cattle(x)} was, somebody sat up with her. When we were, we had the day off.`],
  heal: ['It does that by itself. The skill is in taking the money before.'],
  fever: [
    (x) => {
      const q = by(x, 'fever');
      return q && `That is what ${x.my(q)} had. When I was ${x.at(q.died)}.`;
    },
  ],
  wound: ['You put spit on it, and a cobweb. If it was deep, the smith.'],
  die: ['There is a polite way as well. I am giving you this one.', (x) => cattle(x) !== 'dog' && `One says it of a ${cattle(x)}. Of people one says that he is over there now. My father said it of everybody.`],
  herb: ['My grandmother knew all of them. What she knew was that it is bitter and so it helps.'],
  physician: ['There was one in the town. You got better on the way, or you did not.'],
  pain: [cheerful('Where, they ask me. It would be quicker to say where not.'), 'You get up with it and see how far it goes with you.'],
  blind: ['My grandmother was, at the end. She knew each of us by how we shut the door.'],
  weak: [(_, f) => f.also.includes('left') && 'The same as left. I am left-handed. I got the small spoon.', 'Of tea.'],
  'give-birth': [(x) => x.herd('cow') && 'A cow does it better. She does not invite anybody.'],

  // -- Family --------------------------------------------------------------------------------------------------------------------
  mother: [(x) => x.ma.died > 0 && `She has been dead for ${number(x.ago(x.ma.died))} years. I still put the honey behind the flour.`],
  father: ['He had about ten words a day. By noon they were gone.', (_, f) => f.also.includes('god') && 'The same word as god. They were both out most of the time.'],
  son: [
    (x) => {
      const q = x.kids.find((k) => k.sex === 'm');
      return q ? (q.left !== undefined ? `I have one in the town. ${q.called}. He brings me lamps. I have five lamps.` : `Mine is called ${q.called}. He is going to mend the roof.`) : 'I have none. I know the word.';
    },
    (_, f) => f.also.includes('child') && 'It is the word for a child as well. For girls one had to say more.',
  ],
  daughter: [
    (x) => {
      const q = x.kids.find((k) => k.sex === 'f');
      return q ? (q.left !== undefined ? `${q.called} is mine. She telephones when there is a feast, and we tell each other the weather.` : `${q.called} is mine. She understands all of it. She says that the ${x.f ? 'stove' : 'wall'} understands it as well.`) : 'I have none. The word is still good.';
    },
  ],
  brother: [(x) => x.has('elder-brother', 'younger-brother') && x.own.form('elder-brother') !== x.own.form('younger-brother') && x.own.form('elder-brother') !== x.own.form('brother') && `If he is older he is ${x.w('elder-brother')}, and if he is younger he is ${x.w('younger-brother')}. If you only say that, people ask what he has done.`, 'You can have too many of them.'],
  sister: [(x) => grown(x.soul('sibling0')) && 'They remember what you said. Word for word, and the day.', 'She got the comb and I got the water to carry.'],
  husband: [(x) => x.f && grown(x.mate) && !x.mate!.spoke && 'Mine snored in the other language.', (x) => x.f && grown(x.mate) && `${x.mate!.called}. He was tidy. You would not think that this was much.`, (x) => x.f && !x.mate && 'I was asked twice. Both times it was raining.'],
  wife: [(x) => !x.f && grown(x.mate) && !x.mate!.spoke && 'Mine swore in the other language. I did not always know what I had done.', (x) => !x.f && !x.mate && 'I asked once. She said she would think about it. She moved to the coast, and I suppose she is thinking.'],
  child: ['They are that until they carry water. After that they are you there.'],
  grandfather: ['You say it to any old man, so that he moves over.'],
  grandmother: ['She had one tooth and used it for thread.'],
  uncle: [(x) => x.has('mothers-brother') && x.own.form('mothers-brother') !== x.own.form('uncle') && `That is on the father’s side. The mother’s brother is ${x.w('mothers-brother')}. The one you ask for money.`],
  widow: ['After a year they ask you what you want to do with the field.', (x) => x.f && grown(x.mate) && x.mate!.died > 0 && 'There were four of us in the row, by the wall. It was the best place, out of the wind.'],

  // -- Birth and childhood ---------------------------------------------------------------------------------------------------------
  baby: ['For seven days it has no name. One does not call it before one knows that it is staying.'],
  beget: ['That is for priests and for bulls. Of people one says there is another one.'],
  name: ['I have two. The other one is on the papers.'],
  grow: ['Boys do it at night. You could hear the bed.'],
  play: ['We had a bone and a tin. When we had a second tin it was another game.'],
  twin: ['There were two in the village. One of them was beaten for both.'],
  young: ['Whoever gets up from the floor in one go.'],

  // -- Weddings ---------------------------------------------------------------------------------------------------------------------
  marry: ['It took three days. One for eating, one for quarrelling and one for finding the shoes.'],
  bride: ['She must not smile. It would look as if she wanted to go.'],
  dowry: [
    (x) => x.f && grown(x.mate) && cattle(x) !== 'dog' && `Mine was a ${cattle(x)} and a bed. The ${cattle(x)} was the better of the two.`,
    (x) => !x.f && grown(x.mate) && cattle(x) !== 'dog' && `With ${x.mate!.called} came a ${cattle(x)} and her aunt. The ${cattle(x)} died.`,
  ],
  dance: ['I was good at it. You can ask anybody. No, you cannot.'],
  ring: [(x) => grown(x.mate) && 'The nurse tried it with soap. It does not come off.'],
  gift: ['You give one back within the year, a little larger. That goes on until one of you cannot.'],
  song: ['There are some for work and some for weddings. The ones for weddings one does not sing to visitors.'],

  // -- The dead -----------------------------------------------------------------------------------------------------------------------
  grave: [(x) => x.herd('goat') && 'The goats keep the grass down. Nobody minds. Some of them kept goats.', 'You dig it a hand too short, always, and then one has to dig again while everybody looks somewhere else.'],
  bury: [
    (x) => x.burial === 'jar' && 'In a jar, knees up. You have to be quick, after a day they do not bend. My uncle did that. He was always asked to supper afterwards and never on the day.',
    (x) => x.burial === 'mound' && 'You bring earth, everybody a basket. For some people the baskets were not very full.',
    (x) => x.burial === 'inhumation' && 'On the side, the way one sleeps. Then there is soup.',
    (x) => x.burial === 'cremation' && 'It takes a night and a great deal of wood. Poor people had to be thin.',
  ],
  soul: ['It goes out by the window, so you open the window. Then you have a dead man and a cold.'],
  weep: ['There were women who did it for payment. They were good. You wept yourself.'],
  ancestor: ['You give them something, so that they keep out of it.'],
  underworld: ['You get there by the well, they said. We were not allowed to lean over.'],
  offering: [(x) => (x.dog || x.herd('cat')) && `It stands there overnight, and in the morning it is gone, and the ${x.dog ? 'dog' : 'cat'} sleeps until noon.`],

  // -- The house -----------------------------------------------------------------------------------------------------------------------
  door: ['Here you do not knock. You cough.', 'It sticks. You have to lift it and mean it.'],
  wall: ['The one on that side is wet. It was wet when my father built it. He said it would dry.'],
  roof: ['Look up. There, over the bed. Now you know why the bed stands crooked.'],
  build: ['You never finish it. If the house is finished somebody dies. So there is always one board missing.'],
  bed: ['Four of us in one. The one at the wall was cold, and that was me.'],
  room: ['We had the one.'],
  brick: ['You make them on a good day and it rains on them.'],
  wood: ['You do not count it before winter. If you count it, it is not enough.', (x) => (x.land.fuel === 'dung' || x.land.fuel === 'driftwood') && 'For the door and the bed and the boat. Nobody here would have burned it.'],
  sweep: ['Not after dark. You sweep the luck out. It also means that nobody has to sweep after dark.'],

  // -- The village ----------------------------------------------------------------------------------------------------------------------
  elder: ['For thirty years I was the youngest of them. Then one winter I was the oldest.'],
  neighbour: ['You know everything about him except what he has got.', (_, f) => f.parts?.some((p) => p.concept === 'near') && 'That is one who is near. Often it is too near.'],
  smith: ['He did teeth as well. The same tongs.'],
  potter: ['She lived on our being clumsy.'],
  shepherd: ['They talk to them all day. After a while they talk to people in the same way.'],
  farmer: ['That was everybody. You did not say it. You do not say that somebody has a nose.', (x) => x.land.sea && 'People who are afraid of getting wet.'],
  stranger: ['You are one. It is not rude. First you give him water and then you wonder.'],
  guest: ['On the third day you give him a broom.'],
  poor: ['We were not. The house behind us was. They said the same of theirs.'],
  rich: [(x) => x.herd('cow') && 'There was one. He had two cows and a clock. He came out and told you the time.', 'There was one. He had a clock. He came out and told you the time.'],
  foolish: ['There are a great many words for that. I am giving you the one for the book.'],

  // -- The fields ------------------------------------------------------------------------------------------------------------------------
  field: ['Ours was the one with the stones. We carried them to the edge every spring, and my father said they walked back.'],
  sow: ['You throw it, and then you stand there and shout at the crows.'],
  plough: [(x) => x.herd('cow') && 'With a cow, if you had no ox. She looked at you the whole way.'],
  seed: [(x) => `You do not eat that. We ate it, when I was ${number(x.num('seed', 8, 12))}. The year after was worse.`],
  grain: ['In the chest, with the cat on top of it.'],
  sickle: ['It hangs behind the door. It is older than I am and in better order.'],
  dry: [(x) => x.land.wet && 'I know the word. We do not need it often.', (x) => x.land.dry && 'Like that. Look outside.'],
  furrow: ['Straight, or they talk about you.'],
  thresh: ['You cough until the feast.'],
  straw: ['In the bed, in the shoes, in the wall. We were stuffed with it.'],
  tree: [(x) => !x.land.forest && 'There is one behind the shed. There was another.', (x) => x.land.forest && 'You ask before you cut it. It does not answer, so you cut it.'],
  leaf: [(x) => x.has('to-smoke') && 'My father smoked them in bad years.', 'It turns before the others, that one by the gate. It is not ill. It is like that.'],
  root: ['You pull at it and it pulls at you.'],
  flower: ['My mother had no patience with them. You cannot eat it and it wants water.'],
  fruit: [(x) => grown(x.soul('rival')) && `Green, at night, from the tree of ${x.soul('rival')!.called}. We were all ill, and he went from bed to bed and asked how we were.`],
  grass: [(x) => x.herd('cow') && 'What the cow can eat and you cannot. Everything else has a name.'],
  forest: ['You do not whistle in it.'],
  branch: ['The one you are sitting on is the one people talk about.'],
  thorn: ['In the foot, and out with a needle, and nobody ever cried. I cried.'],

  // -- Beasts ---------------------------------------------------------------------------------------------------------------------------
  sheep: [(x) => x.herd('sheep', 'goat') && 'Stupid. But she stays off the roof.', (x) => x.herd('sheep') && 'One goes through the gap and then all of them have always wanted to.'],
  dog: [(x) => x.dog && 'He understands it. He does not do what I say, but he understands it.', (_, f) => f.also.includes('wolf') && 'The same as wolf. One of them lives here.'],
  wolf: [(x) => grown(x.gramps) && 'My grandfather saw one. After that he saw it every winter, and it grew.'],
  bear: [(x) => x.wild('bear') && 'He does not want anything from you. That is what one says to children, and then one walks in front.'],
  deer: [(x) => x.wild('deer') && 'They stand at the edge in the evening and look at the light. I look back. It is something to do.'],
  fox: ['He is not clever. Hens are stupid.'],
  snake: ['You say good day and go round.'],
  lamb: ['You must not give it a name. My cousin gave one a name, and then came the feast.'],
  shear: [(x) => x.herd('sheep') && 'You sit on her. There is no polite way.'],
  wool: ['It smells when it is wet. So does your coat.'],
  pasture: ['Up there from the first warm day until the first cold night. That was the only time one heard nothing from my mother.'],
  herd: [(x) => x.beasts.length > 0 && 'From five on. Below that they have names.'],
  fold: ['You count them in and you count them out. If it comes out right you have counted wrong.'],
  bird: ['If it is larger than a hand it has a name. If not, it is that.'],
  'to-hunt': [(x) => x.me.trade !== 'hunter' && 'You walk about all day and come home and say what it was like.'],
  trap: [(x) => grown(x.sib) && `${Cap(x.my(x.sib!))} had a finger in one. For the fox. The fox has all of his.`],
  skin: ['You rub it with brains. Every beast has just enough for its own.'],
  crow: [(x) => `They know every one of us by the face. They have something against ${x.young.called}.`],
  dove: [(x) => x.grows('bean') && 'With beans.'],
  owl: ['When it calls somebody dies. It calls every night, so it is always right.'],
  egg: [(x) => poultry(x) && 'You can pay with it. We paid the doctor so. Everybody did, and he could not look at one any more.'],
  feather: ['In the pillow, in the ear, in the pot of glue.'],
  bee: ['When somebody dies in the house you have to go and tell them, or they leave. I did not know in which language. I told them in both.', (_, f) => f.also.includes('fly') && 'The same word as fly. You find out which.'],
  fly: ['There is one in your milk. Leave it, it is nearly through.'],
  ant: ['They have a road through my kitchen. It is older than the kitchen.'],
  frog: ['In spring you could not hear the priest for them. Some people went for that.'],

  // -- Work ------------------------------------------------------------------------------------------------------------------------------
  make: ['Everything that is not buying.'],
  axe: [(x) => grown(x.soul('rival')) && `Ours is with the family of ${x.soul('rival')!.called}. Lent. In my father’s time.`],
  hammer: ['It is always at the neighbour’s.'],
  weave: [(x) => x.me.trade === 'weaver' && 'You are writing that down as if it were one word. It is eleven things, one after another, and you do them with the feet as well.'],
  thread: ['You bite it off. I have to ask now.'],
  clay: ['On your boots.'],
  rope: ['You spit on it. Then it is a knot.'],
  sew: ['I can still do that. The thread I can see. It is the hole that has got smaller.'],
  cloth: ['First it is a shirt, then it is a smaller shirt, then it is for the floor.'],
  carve: ['My father carved spoons. You could not eat with them. We ate with them.'],

  // -- Buying and selling -----------------------------------------------------------------------------------------------------------------
  buy: ['Twice a year. Iron and shoes. The rest one had or did not have.'],
  sell: ['You say you do not want to. Then you have to wait. My mother could wait until it was dark.'],
  price: ['He says it and you laugh. Then you say it and he laughs. Then it is the price.'],
  silver: ['We had one piece. It was in the wall. It is not there now, you need not look.', 'It goes black when nobody looks at it. My mother rubbed it once a year. Both spoons.'],
  weigh: ['With the thumb, if you are the shopkeeper.'],
  measure: ['Three fingers, a hand, an arm. My mother’s arm. After that the cloth got shorter.'],
  debt: ['You do not ask for it. You go and sit in his kitchen.'],
  deceive: [(x) => cattle(x) !== 'dog' && `With a ${cattle(x)} it is not called that. With a ${cattle(x)} it is called selling.`],
  gold: ['I have seen some. In a mouth.', 'If somebody says of you that you have a heart of it, he wants something carried.'],
  share: ['Whoever cuts takes last.'],

  // -- Counting ------------------------------------------------------------------------------------------------------------------------------
  hundred: ['We did not often get that far.'],
  'to-count': ['Stairs, stitches, pills. I do it in this one. The other numbers are for money.'],
  nine: [(x) => x.has('hen') && 'There were nine hens, and in the morning you said it before you looked.'],

  // -- The road ----------------------------------------------------------------------------------------------------------------------------------
  road: [(x) => `They made it when I was ${number(x.num('road', 21, 33))}. Everybody was glad. Then everybody left on it.`],
  go: ['You say it when you stand up. Then you sit for another hour.'],
  come: ['To a child, a dog and a hen you say it in different ways. That is the one for the child.'],
  walk: ['Everybody did. There was no need for the word.'],
  far: [(x) => grown(x.away) && `Where ${x.away!.called} lives. Two days, and then a stair.`],
  near: ['If you call and they answer.'],
  carry: ['The women on the head, the men on the back, the priest in front.'],
  cart: ['Ours had a wheel that sang. My mother heard it from the bend and put the soup on.'],
  horse: [
    (x) => x.has('horse') && 'I sat on one once. It noticed.',
    (x) => x.herd('horse') && 'You do not say that one is good while the owner is standing there. It gets dearer.',
    (x) => !x.herd('horse') && 'One came with the doctor. Later the doctor came without it. For us children that was a loss.',
  ],
  wander: ['Of people. Of a cow one says that she is looking for something.'],

  // -- War --------------------------------------------------------------------------------------------------------------------------------------
  war: ['It was somewhere else. They came for the horses, and then for the boys. The horses they wrote down.'],
  enemy: [(x) => (x.land.river ? 'The ones on the other side of the river. We married them.' : 'The ones in the next village. We married them.')],
  sword: ['There was one in the roof. My father cut the hedge with it.'],
  bow: ['Boys had them. After that the hens had holes.'],
  shield: ['I have the word. I have never seen the thing.'],
  kill: [(x) => poultry(x) && `One says it of a ${nameOf(poultry(x)!)}. Of a person one says that he has done something.`],
  flee: ['My uncle, when there was wood to be cut.'],
  captive: ['There is a song with one in it. He sings the whole time.'],
  victory: ['That is only in songs. I have never heard anybody say it who was sitting down.'],
  peace: ['After supper.'],
  arrow: ['You pull it through, not back. I do not know who told me that. I have never needed it.'],

  // -- Masters ----------------------------------------------------------------------------------------------------------------------------------
  lord: ['One said it to anybody who came in a car.'],
  servant: ['My mother was one, for two winters, in the town. She never told us what they ate. She told us what they threw away.'],
  'to-rule': [(x) => grown(x.soul('aunt')) && 'My aunt did. From the bed.'],
  obey: [(x) => x.dog && 'He knows this word as well.', 'Children and hens. You say it more often than you see it.'],

  // -- Gods -----------------------------------------------------------------------------------------------------------------------------------
  god: ['If you want the names, ask for them by themselves. One does not do them between the spoons.'],
  pray: ['My mother did it aloud, so that we could hear what she thought of us.', (_, f) => f.also.includes('speak') && 'It is the same as speaking. Only that one does not get a word in.'],
  holy: ['You do not sit on it.'],
  sacrifice: [(x) => x.herd('hen') && 'A hen. It was always the one that did not lay.'],
  priest: ['He came at mealtimes. He could smell a pot from the other side of the hill.'],
  vow: ['My father vowed to give up smoking. He did it every year. There was cake.'],
  curse: [
    (x) => x.has('worm', 'flesh') && `You want one? ${x.phrase('May worms eat your flesh.', cl('eat', { a: c('worm', { num: 'pl' }), p: c('flesh', { of: you }), mood: 'opt' }))}. May worms eat your flesh. My aunt said that to the stove.`,
    'In the other language it is only bad manners. In this one you had better look where they are standing.',
  ],
  bless: ['The boat, the bread, a new roof. Nobody ever came to bless an old one.'],
  fate: ['That is what you say when you have left the gate open.'],

  // -- Talk ---------------------------------------------------------------------------------------------------------------------------------
  word: ['That is one.'],
  say: ['You say it, and the other one says he never said it.'],
  speak: [formal('One thing at a time, and not while eating.'), 'It means somebody who does it well. Everybody else talks.'],
  story: [(x) => x.past.parts.size === 0 && 'I have one. It is long. You would have to ask for it.', 'A short one is a lie.'],
  true: ['You say that in front of something that is not.'],
  'to-lie': ['That is what one does when the nurse asks about salt.'],
  ask: ['You do a good deal of that.'],
  answer: ['And this is what I do.'],
  language: [(_, f) => f.also.includes('tongue') && 'The same as tongue. The thing in the mouth.', 'We did not have a name for ours. We said: speak properly.'],
  sign: ['Three cuts in a stick. That was the milk. If the shopkeeper had the other half of the stick it was true.'],
  forget: ['=Forget. Wait. {it}.'],
  remember: ['One is supposed to do it at my age. I remember the price of nails.'],

  // -- What one feels ---------------------------------------------------------------------------------------------------------------------------
  love: [(x) => cattle(x) !== 'dog' && `My father said that of the ${cattle(x)}. To my mother he said that the roof was tight.`],
  fear: ['In the knees. My mother said everybody has it somewhere else, and it is good to know where.'],
  anger: [(x) => x.has('liver') && `That sits in the ${x.w('liver')}, here, in the liver. If you press there it hurts, so you see.`],
  joy: ['That is loud. If it is quiet it has another word, and I will think of it.'],
  grief: ['You do not say that you have it. You say it of others, and quietly.'],
  shame: ['You have that for the whole house.'],
  laugh: ['My cousin did it with her hand in front of her mouth. She had good teeth. We never found out.', (_, f) => f.parts?.some((p) => p.concept === 'heart') && 'You open the heart. With my aunt it was mostly the mouth.'],
  hope: [(x) => x.land.dry && 'That is for rain. The rest comes or it does not come.', 'One does it with the hay.'],
  envy: ['When the neighbour’s cow has two.'],
  brave: ['Somebody who goes out to the privy at night in a wind.'],

  // -- How things look ------------------------------------------------------------------------------------------------------------------------
  white: ['A shirt on the first morning.'],
  black: ['The pot from below. That is the blackest there is.'],
  red: [(x) => x.past.threads.has('pencil') && 'The priest’s nose. The other colours he had from the shop, like everybody.', 'The nurse’s car.'],
  green: [(_, f) => f.also.includes('blue') && 'And blue. It is the same. The nurse held up two cards and I said yes.'],
  blue: ['The door of whoever had been to the coast.'],
  yellow: [(x) => x.past.threads.has('pencil') && 'The pencil was.', 'The young ones’ teeth, now that there is a shop.'],
  big: ['One says it slowly, then it is bigger.'],
  small: ['That is me, in the photograph. The one who moved.'],
  long: ['The evening, the priest, the road back.'],
  round: ['A cheese, the moon, the teacher.'],
  beautiful: ['Not of a child. If you say it of a child you have to spit, so that nobody hears.', gentle((x) => grown(x.mate) && `${x.mate!.called} said it of a gate, once. ${He(x.mate!)} was right, it was a good gate.`)],
  metal: ['You could hear from the sound what they were making.'],
  enter: ['You cough first.'],
};

// -- Rarer words ---------------------------------------------------------------------------------------------------------------

/** Words no list asks for, for an evening on which nothing is asked. The remark holds the word itself. */
export const RARE: Shelf = [
  (x) => x.has('gall') && `${x.w('gall')}, that is the gall. You cut it out whole, or you can throw the liver after it.`,
  (x) => x.has('chaff') && `${x.w('chaff')}. Chaff. It gets in everywhere. I found some in my ear when I was married.`,
  (x) => x.has('sieve') && `The thing with the holes, there on the nail, is a ${x.w('sieve')}. A sieve. You lend it and it comes back with other people’s flour in it.`,
  (x) => x.has('spittle') && `My mother cleaned our faces with ${x.w('spittle')}. Spit. In front of people. You could not hold your head still enough.`,
  (x) => x.has('navel') && `${x.w('navel')}, the navel. You must not pull at it. We believed that everything would come undone.`,
  (x) => x.has('dew') && `Go out early and your feet are wet, and it has not rained. That is ${x.w('dew')}. My grandmother washed her eyes with it. She went blind all the same.`,
  (x) => x.has('hailstone') && `A ${x.w('hailstone')}, a hailstone, killed a calf here. Everybody tells you as large as an egg. It was as large as a bean, and the calf was ill.`,
  (x) => x.has('spindle') && `She is standing with her legs like a ${x.w('spindle')}, one said. A spindle. That was not praise.`,
  (x) => x.has('nest') && `${x.w('nest')}. A nest. In the pocket of my father’s coat, on the hook, because he did not need it before autumn. He went about in his shirt until they had flown.`,
  (x) => x.has('bellows') && `The smith let us work the ${x.w('bellows')}. The bellows. If we did it too fast he said we were cooking his money.`,
  (x) => x.has('hem') && `The ${x.w('hem')} is the edge at the bottom, the hem. My mother let it down every year. You could read my age off it, like a tree.`,
  (x) => x.has('sherd') && `${x.w('sherd')}. That is a broken bit of pot. You throw it at the crows. The ground is full of them, and none is from our pots.`,
  (x) => x.has('mothers-brother') && x.own.form('mothers-brother') !== x.own.form('uncle') && `There is a word for the brother of the mother, ${x.w('mothers-brother')}. When he came one put on shoes.`,
  (x) => x.has('daughter-in-law') && `${x.w('daughter-in-law')}, that is the son’s wife. One says it with a small pause in front.`,
  (x) => x.has('spider') && `You do not kill a ${x.w('spider')}. A spider. She was here before the rent.`,
  (x) => x.has('fog') && `${x.w('fog')}. Fog. My father went out in it to the shed and came home the next morning from the other side. He said he had been to look at something.`,
  (x) => x.has('sinew') && `One sewed shoes with ${x.w('sinew')}. Sinew. The shoe wore out and the seam did not.`,
  (x) => x.has('yoke') && `If two people carried something we said they were in one ${x.w('yoke')}. A yoke. My parents were. She was taller.`,
  (x) => x.has('swallow-bird') && `The ${x.w('swallow-bird')} builds over the door, the swallow, and everything falls on whoever comes in. You leave it. It is luck, they say. Look at the step.`,
  (x) => x.has('claw') && `${x.w('claw')} is a claw. One also said it of my aunt’s hand when she had hold of your sleeve.`,
  (x) => x.has('scar') && `This here is a ${x.w('scar')}. A scar. From the sickle. I told people for years that it was a dog.`,
  (x) => x.has('thigh') && `${x.w('thigh')}, the thigh. That was the piece for guests. You can tell from the piece what they think of you.`,
  (x) => x.has('hoe') && `I had a ${x.w('hoe')} for forty years. A hoe. Two new blades and three handles, and it was always the same one.`,
  (x) => x.has('garlic') && `${x.w('garlic')} against ghosts, garlic, and against the priest. One could not tell which it was that worked.`,
  (x) => x.has('sweat') && `There is honest ${x.w('sweat')}, my father said, sweat, and then there is walking uphill in a coat because one wants to be seen in it.`,
  (x) => x.has('louse') && `You have not asked for ${x.w('louse')}. Louse. We had them all, the rich ones too. My mother cracked them with two nails and counted aloud.`,
  (x) => x.has('plaster') && `${x.w('plaster')}, what is on the wall there, plaster. Clay and chaff and dung. A week it smells, and then it is a house.`,
  (x) => x.has('tame') && x.herd('goose') && `Geese are ${x.w('tame')}. Tame. That means that they bite only strangers.`,
  (x) => x.has('barren') && `${x.w('barren')}. Barren. One says it of a field and of a cow, and one stops talking when a certain woman comes in.`,
  (x) => x.has('bundle') && `Whoever went away had a ${x.w('bundle')}. A bundle. There was always bread in it, and nobody ever said: that will be gone by the bridge.`,
  (x) => x.has('hem', 'needle') && `Never take a ${x.w('needle')} from somebody’s hand. A needle. You stick it in the table, and she pulls it out. Otherwise there is a quarrel. We did it right, and there was a quarrel.`,
  (x) => x.has('porridge') && `${x.w('porridge')}. Porridge. In the morning because it was morning, and in the evening because there was some left.`,
  (x) => x.has('lame') && `There was a man who was ${x.w('lame')}, lame, and he was always the first at a wedding. He started early.`,
  (x) => x.has('riddle') && x.has('egg') && `Do you know a ${x.w('riddle')}? A riddle. White house, no door. Well, an egg. They are all an egg.`,
  (x) => x.has('proverb') && `My uncle had a ${x.w('proverb')} for everything. A proverb. You told him the ox was dead, and he had one.`,
  (x) => x.has('basket') && `In the ${x.w('basket')} under the bed there are other baskets. A basket. One never throws one away, one puts it in a larger one.`,
  (x) => x.has('sandal') && `One ${x.w('sandal')}, a sandal, is worth nothing, and nobody will throw it out. I have three. They do not go together.`,
  (x) => x.has('comb') && `There was one ${x.w('comb')} in the house, a comb, and it was my grandmother’s, and you could see from the outside who had been allowed.`,
  (x) => x.has('chaff', 'winnow') && `To ${x.w('winnow')}, that is when you throw it up and let the wind take what is light. To winnow. You need a wind and somebody who does not talk.`,
  (x) => x.has('cough') && `You ${x.w('cough')} before you come in, you cough, and then whoever is inside says that nobody is at home.`,
  (x) => x.has('raw') && x.has('onion') && `My father ate onions ${x.w('raw')}, raw, like apples. The bed was the only one in the village with a window over it.`,
];

