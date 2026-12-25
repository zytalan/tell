/**
 * What somebody sees in the drawings of clerks who have been dead for two thousand years. Which thing it is, the drawing alone
 * decides (`showing.ts`); here stands what is said about it, by what it is taken for and by how much of it is left.
 *
 * A remark follows on the word ("{it}. A goat. ..."); one that begins with "=" says the word where it wants it. `{it}` is the
 * word, `{a}` is "a goat", `{many}` "goats" and `{or}` "a chair", the next best likeness: a line with it is only for drawings that have one. What is
 * said about the drawing itself has to be so for the thing as it is drawn in this world (`glyphs --sheet`): an ox is a head with
 * horns, a cow stands there from the side.
 */
import type { ConceptId } from '../../history/types.ts';
import { brusque, Cap, cheerful, dry, formal, gentle, nameOf, number, sly, type Say, type Shelf, type X } from '../talk.ts';

export type Kind = 'beast' | 'bird' | 'small' | 'fish' | 'plant' | 'body' | 'person' | 'pot' | 'food' | 'cloth' | 'tool' | 'weapon' | 'house' | 'sky' | 'land' | 'boat' | 'metal' | 'other';

export interface Seen {
  /** Name of the drawing that it is most like. */
  thing: string;
  concept: ConceptId;
  kind: Kind;
  /** 2: anybody would see it. 1: whoever knows the thing sees it. 0: one has to want it. */
  clear: 0 | 1 | 2;
  strokes: number;
}

export type SeenRemark = (x: X, s: Seen) => Say | false | undefined | null | 0;

const good = (say: Say): SeenRemark => (_, s) => s.clear === 2 && say;
const fair = (say: Say): SeenRemark => (_, s) => s.clear >= 1 && say;
const worn = (say: Say): SeenRemark => (_, s) => s.clear === 0 && say;
const herdless = (x: X, c: ConceptId): boolean => !x.herd(c);

/** Things that somebody has something to say about. */
export const OF: Partial<Record<string, Shelf<SeenRemark>>> = {
  // -- Beasts of the house -----------------------------------------------------------------------------------------------
  cow: [
    fair('From the side one would know whose. From the front they all look like that.'),
    (x) => x.herd('cow') && 'Ours holds her head like that when the bucket comes and there is nothing in it.',
    worn('=A cow that has walked into a door. {it}.'),
    worn('=That is {it}. She has been standing in the rain since they drew her.'),
    (x) => herdless(x, 'cow') && 'We have none. I have looked at one at the market. She looked back exactly like that.',
    good('And in calf. No. That is only how he draws.'),
  ],
  ox: [
    fair('Only the head. The rest you know when you have paid.'),
    '=One sees that he has given up, so it is not a bull. {it}.',
    worn('=Two horns and a debt. {it}.'),
    worn('=You are holding a pitchfork. No, leave it like that. {it}. An ox.'),
    good('He looks as if he had been told the price.'),
  ],
  calf: ['It wants something and does not know what. That is well seen.', worn('={it}. It has not got up yet. They take an hour.')],
  sheep: [
    worn('=A cloud with feet. {it}. What else has feet.'),
    (x) => x.herd('sheep') && 'Not one of ours. Ours look cleverer, and that is not saying much.',
    fair('She is about to follow somebody.'),
    worn('=That is {it}. Somebody has begun to shear it and gone to eat.'),
    good('One sees that he has counted a good many. In the end one draws them asleep.'),
  ],
  ram: ['He looks at one like that before he does it.', 'If you put that on the floor I shall walk round it.', worn('=Two snails that cannot stand each other. {it}. Him I know.')],
  goat: [
    worn('=A goat that has had bad news. {it}.'),
    (x) => x.herd('goat') && 'There is one outside with the same face. That one ate the washing line.',
    worn('=You think that it is a chair. {it}. Look how it stands. It is thinking about the roof.'),
    fair('Her mouth is shut, so it is not finished.'),
    fair('Of all the beasts they could have drawn. Well. Somebody has to keep count of them.'),
    good('That one I would not buy. She has already sold her last people.'),
  ],
  pig: [
    fair('With the tail. Somebody was fond of that one. Or hungry, one draws them the same.'),
    worn('=A pig that has been sat on. {it}.'),
    (x) => x.herd('pig') && 'Do not let ours see it. He thinks that he is the only one.',
    (x) => herdless(x, 'pig') && 'I know them from other people.',
  ],
  dog: [
    fair('He has done something. Look at the tail.'),
    (x) => x.dog && `${x.dogName.called} is lying under the table and has not looked up. He does not see himself in it.`,
    worn('=Either it is {it} or it is a bench. A bench does not look guilty.'),
  ],
  horse: [
    fair('He left the legs away. Nobody can do the legs. An honest man.'),
    'It has not made up its mind about you.',
    worn('=A boot. No. {it}. A boot does not show its teeth.'),
  ],
  ass: [
    fair('The ears are right. With the ears right one can do what one likes with the rest.'),
    (x) => x.herd('donkey') && 'I should not load him today.',
    worn('=A hare that has had to carry wood. {it}. A donkey.'),
  ],
  camel: ['It is looking down at you. That is how one knows.', worn('=A hill that has got up. {it}.')],
  cat: [fair('She is sitting, so she has been fed or she is about to be.'), (x) => x.cat && 'Do not leave it there. That is where she sits.', worn('=That is {it}. She has seen us and is pretending to be a jar.')],
  // -- Beasts outside ----------------------------------------------------------------------------------------------------
  lion: ['I have never seen one. But he looks as if he had asked for the drawing himself.', worn('=That is {it}. He has slept on that side.')],
  wolf: ['=That is {it}. A dog would not be looking up.', (x) => x.wild('wolf') && 'Thin. It was a winter like this one.'],
  bear: ['Then one goes another way.', (x) => x.soul('uncle') && '=My uncle in his coat. No. {it}. A bear.'],
  deer: ['It has heard us.', worn('=Somebody has stuck a branch into a potato. {it}. I have seen worse ones, in the wood, at evening.')],
  hare: ['Two ears and a bad conscience.', worn('=That is {it}, and it is gone already. That is why there is so little of it.')],
  fox: ['The tail is the fox. The rest is there to carry it.', (x) => x.herd('hen') && 'If that is a list, he will know where they went.'],
  mouse: ['One draws them small, and in the morning they are inside the flour.', worn('=A spot. No. {it}. A spot has no tail.')],
  elephant: ['The word I have from my grandmother. The beast I have from a tin of tea.'],
  monkey: ['=We had a mayor like that. {it}.'],
  // -- Birds and what creeps ---------------------------------------------------------------------------------------------
  bird: ['It would rather walk.', (x) => x.cat && 'It has seen the cat.', worn('=That is {it}. It has flown into something.')],
  'flying-bird': ['That is away before one has the pencil out. He did it from memory.', worn('=An eyebrow. No, {it}.')],
  eagle: [(x) => x.herd('hen') && 'He is counting our hens.', 'He looks like somebody from an office.'],
  duck: ['She is about to say something.', (x) => x.herd('goose') && 'Show that to ours and you will not get out of the yard.'],
  owl: ['She looks as if she had told us so.', worn('=Two plates on a shelf. {it}. They blink.')],
  cock: ['She has just remembered something.', (x) => x.herd('hen') && 'That is the one that lays away. Behind the wood. I know her.', worn('=A glove. No. {it}. It has got a beak.')],
  nest: ['And nobody at home. They come back and then there is shouting.'],
  crane: ['Standing on one leg, so as not to get up twice.'],
  fish: [
    fair('Everybody can draw a fish, and so nobody takes trouble.'),
    'That one is dead. A live one has a bend in it.',
    worn('=A leaf. No, {it}. A leaf has no eye.'),
    (x) => x.me.trade === 'fisherman' && 'That size one threw back.',
    (x) => x.land.sea && 'What he is called I can only tell you if you tell me what colour he was.',
    (x) => !x.land.sea && !x.land.river && 'It has come a long way to be drawn here.',
  ],
  snake: ['=A rope or {it}. One does not pick it up to find out.', worn('=That is {it}. It has been run over by a cart, but it is still {it}.')],
  scorpion: ['Take it off the table. I know that it is paper.'],
  frog: ['It has just sat down in something.'],
  worm: ['And for that somebody wetted his pen.'],
  bee: ['One flaps at it, and then there are two.', worn('=There, that is {it}. Keep still.')],
  fly: ['=There is a fly on this one. Wait. That is the drawing. {it}.'],
  ant: ['On its way somewhere. That is how they are.'],
  spider: ['There is one in the corner behind you as well. She has been there since autumn. We do not talk.'],
  butterfly: ['That one did not have to count anything. That one had a free afternoon.'],
  locust: ['One is a picture. When there are two I should look at the field.'],
  // -- What grows ----------------------------------------------------------------------------------------------------------
  'grain-ear': [
    fair('One could grind it.'),
    (x) => x.me.trade === 'farmer' && 'Ripe. In four days it will be lying on the ground, if he goes on drawing.',
    worn('=A feather. No. {it}. A feather has no beard.'),
    worn('=That is {it}. It has hailed on it.'),
    good('He has drawn every grain. That was before the tax, then.'),
    (x) => x.corn && `Here it would be ${nameOf(x.corn)}. What it was there I do not see from the hair.`,
  ],
  sheaf: ['Badly tied. That one falls over behind your back.', worn('=An old broom, or {it}. For a broom it stands too straight.')],
  tree: [fair('A child draws it like that, and the child is right.'), worn('=A fork. Turn it round. {it}. A tree.'), 'No leaves. So he was sitting there in winter, and cold.'],
  branch: ['Somebody has broken it off. One does that in thinking.'],
  leaf: ['One. That is little, for a goat.'],
  log: ['And who splits it? He has not drawn that.', worn('=Drum, I would have said. {it}. A drum is not lying down.')],
  reed: ['Where that stands you get wet feet.'],
  flower: ['For whom, that is not written on it.'],
  vine: ['It wants a wall. Without a wall it is a rope with ideas.'],
  grape: ['He began at the top with every one of them, and at the bottom he was thirsty.', worn('=Eggs, I thought, on a heap. {it}. They have a stalk.')],
  olive: ['Little ones. Little ones are better, say those who have little ones.'],
  fruit: ['With the leaf still on it. Then it is from today.', 'That one has a worm. I do not see it, I know it.'],
  onion: ['I can smell it.', (x) => x.grows('onion') && 'Ours are hanging behind you.', worn('=A lamp, or {it}. Give it here. {it}. A lamp does not make me cry.')],
  pomegranate: ['One needs a bath after it.'],
  pod: ['Four in it. There are always four.'],
  // -- What one has at home ---------------------------------------------------------------------------------------------
  jar: [
    fair('The foot is too small. It falls over, and then nobody has been near it.'),
    worn('=A woman without a head. No. {it}. A jar.'),
    (x) => x.me.trade === 'potter' && 'I have made four thousand of those. That one would have gone back into the clay.',
    fair('Empty. If there were something in it he would have drawn a cloth over it.'),
    worn('=That is {it}. It has had a fall and nobody has owned up.'),
    good('And straight. He must have had a thing to draw round.'),
  ],
  jug: [fair('The handle is the right size. Mostly it is too small, and one burns oneself.'), worn('=An ear, or {it}. For an ear it is too well washed.'), 'One lifts it to see whether there is still something in it. There never is.'],
  bowl: ['And no spoon.', worn('=Half a moon. No. {it}. Somebody has eaten from it.'), 'For how many? That should stand beside it. With a bowl one always asks for how many.'],
  cup: [
    (x) => ['And here you sit without one.', `~ ${x.She} gets up and pours.`],
    'On such a high foot. That one was for people who sit straight.',
    worn('=That is {it}. One sees through it, it is so thin.'),
  ],
  cauldron: ['With that one one cooks for a wedding, or for soldiers.', worn('=A hedgehog. No, {it}. On the fire. Those are the flames, or those are its legs.')],
  'spouted-jar': ['It drips. Those all drip.'],
  basket: [
    (x) => `${Cap(x.my(x.old))} made better ones, and talked while doing it.`,
    worn('=A fence round nothing. {it}. One carries that in the other hand.'),
    fair('The bottom goes first. He has drawn it whole, so it is new.'),
  ],
  sack: [fair('A full one. An empty one lies down.'), worn('=A belly, and no man to it. {it}.'), 'And tied by somebody who has done it before.'],
  bucket: [(x) => x.f && 'I have carried that one. Not that one. But I have carried it.', 'Halfway is where it is full. That is all one learns.'],
  quern: ['My back knows that one without looking.', worn('=A plate with a stone in it. {it}. That is the whole invention.')],
  bread: [
    fair('Three cuts in it, so that it does not tear. My mother made two.'),
    worn('=A shoe, or {it}. When it has lain a week there is no difference.'),
    good('That one I should like to have. Ours is from yesterday.'),
  ],
  meat: ['With the bone. The bone is weighed as well, they always say that it is not.'],
  egg: ['=That is {it}, or somebody was in a hurry.', worn('=A stone, I would say, if I were not hungry. {it}.')],
  cheese: ['The holes are weighed as well.'],
  honeycomb: ['And the bees? He will have drawn that from some way off.', worn('=That is a floor, in a rich house. No, {it}. It drips there.')],
  'beer-jar': ['With the straws in it. Then nobody has to wash up.', worn('=A hedgehog in a pot. {it}. I have seen it the morning after, it looks like that then.')],
  'wine-jar': ['Do not ask me how I know.', 'Two handles. One for him and one for his friend.'],
  lamp: ['No oil. It is always like that when one looks.'],
  bed: [fair('There is somebody in it. Let us speak more quietly.'), 'A thing like that you should show me more often.'],
  stool: ['It folds. Then you sit on the floor and everybody looks at you.'],
  table: ['There is too much on it. So it is a real one.'],
  chest: ['Locked. So there is nothing in it, or the key is under the mat.'],
  throne: ['Hard. One sees that nobody sits on it for long.'],
  cloth: [fair('With a fringe. The fringe is where one has stopped, and wants it to look as if one had meant it.'), (x) => x.me.trade === 'weaver' && 'The pattern is wrong in the second row. He did not know. I do.', worn('=A gate with its teeth out. {it}. That is the fringe.')],
  robe: [fair('Hung up by the sleeves. Then it gets wings, my mother said, and nobody wants to wear them.'), worn('=Somebody short, with his arms out. No, there is nobody in it. {it}.')],
  'bundle-of-wool': [fair('And the end is hanging out. Where is the cat?'), worn('=A head of cabbage. {it}. I have wound enough of it, it does not get round before the evening.')],
  belt: ['One hole more every winter. Now it goes the other way.'],
  sandal: ['The left one. The other is in the river, it always is.', worn('=A bean. {it}. A bean has no strap.')],
  hat: ['He did not mean a hat for work.'],
  crown: ['That keeps no rain off.', worn('=A bit of fence. {it}. For a fence it thinks too much of itself.')],
  hide: ['Somebody was in it.', worn('=That is {it}. The rest was eaten.')],
  necklace: ['She did not buy that one herself.'],
  ring: ['With a stone in it. A stone one has to talk about.', worn('=A sausage that bites itself, or {it}.')],
  bead: ['Out of a string of them. The others are under the cupboard.'],
  comb: ['Two teeth are missing. They are missing from all of them, one wonders where they go.'],
  mirror: ['=You hold it up and there I am. {it}. No. There I am not.'],
  mask: ['=I know him. {it}. We put one on for the children, until one of them bit it.'],
  // -- Tools and weapons ------------------------------------------------------------------------------------------------
  axe: ['The head is loose. I see that from here.', (x) => x.me.trade === 'carpenter' && 'The handle is too short for the wood and too long for the nails.', worn('=A flag, or {it}. Nobody hangs up a flag like that in weather like that.')],
  hammer: ['On the thumb. That is what it is for, if you ask my thumb.'],
  knife: ['Blunt. They are always drawn sharp.', worn('=A feather, or {it}. It depends on which end one takes.')],
  plough: ['There ought to be somebody behind it who swears.', worn('=A nose. No, {it}. The nose is behind it, in the wind.')],
  sickle: [worn('=The moon, or {it}. The moon has no handle. {it}.'), 'My shoulder says good evening.'],
  net: [(x) => x.me.trade === 'fisherman' && 'The holes are too big. With that one catches the big ones and is hungry.', worn('=That is {it}. It was in the boat over winter, one sees that.'), 'Dry. So it is hanging there and he is asleep.'],
  hook: ['Somewhere there is a fish that has seen that from the other side.'],
  needle: ['And somebody has already threaded it. For that alone.'],
  spindle: ['It turns when you do not look at it. When you look it is a stick with wool.'],
  loom: [(x) => x.me.trade === 'weaver' && 'That is the wrong way round. I should have to stand in the wall.', 'Eleven threads. It must be for a very thin person.', worn('=A fence with the washing on it. {it}.')],
  saw: ['It always wants to go somewhere else than you do.'],
  bow: ['Without the arrow. The arrow is in somebody.'],
  arrow: ['It points at you. Nothing is meant by it.'],
  spear: ['One end is for you and one for the other one. That is all there is to know.', worn('=A leaf on a long stalk. {it}. I would not smell it.')],
  sword: ['Nobody has ever cut bread with that.'],
  shield: ['Nice. One sees that it has not been used.'],
  helmet: ['One could boil an egg in it. They did that.'],
  armour: ['And how did he scratch himself?'],
  chariot: ['Two wheels. That is one too few or two too few, if you ask me.'],
  whip: ['The one who drew that has not been at the other end.'],
  // -- Going somewhere ---------------------------------------------------------------------------------------------------
  boat: [fair('And who is rowing? It is adrift.'), worn('=A bowl with people in it. {it}. That is what a boat is.'), (x) => x.me.trade === 'sailor' && 'I should bail first and draw afterwards.'],
  ship: ['That one does not come up our river.', worn('=A hat, upside down. {it}. If it were the right way up they would all be wet.')],
  wheel: ['It wants grease. I hear it from here.', worn('=That is {it}. Eggs would not survive it.')],
  cart: ['There is no beast in front of it. Then it is furniture.', worn('=Two eyes under a bed. {it}. A cart.')],
  sail: ['There is wind in it. That is easy to draw, and hard to have.'],
  oar: ['The second one he has lost. Now he goes in a circle.'],
  anchor: ['Without that one drifts off while one is talking.'],
  scales: ['One pan is his thumb.', worn('=Somebody who does not know what to say, with his arms like that. {it}.'), 'Straight. You will not see that at the market.'],
  weight: ['Stone, or they say that it is one.', worn('=A bell that makes no noise. {it}.')],
  ingot: ['Heavy. You carry that once and then you believe the other people.', worn('=Three loaves, but nobody would chew them. {it}.')],
  seal: ['It has rolled over something and left its feet there.'],
  // -- Houses --------------------------------------------------------------------------------------------------------------
  house: [fair('No smoke. They are out, or they have heard us coming.'), worn('=That is {it}. The people in it do not talk to each other any more.'), (x) => `${Cap(x.my(x.old))} would have asked who sweeps the roof.`],
  hut: ['One bends down to go in. That does people good.'],
  tent: ['And in the morning there is a brown spot in the grass, and a bone.'],
  door: ['Shut. Then we shall not disturb them.'],
  gate: ['For whom was that so high? They cannot all have been so tall.'],
  wall: ['Somebody has built that well and got nothing for it.'],
  tower: ['One sees far from there, and has to go down again to eat.'],
  temple: ['So many steps. Then the old ones were rid of us before we got to the top.'],
  tomb: [(x) => `I have had mine looked at. ${x.f ? 'It is a nice place.' : 'It is a dry place.'} There is a wasp living there.`],
  well: ['Do not lean over. That is what one says, and then one leans over.'],
  granary: ['One mouse is always inside when you shut it.'],
  // -- Up there, out there ---------------------------------------------------------------------------------------------
  sun: [fair('With hair. The children give it a face as well.'), worn('=A spider, or {it}. When it comes up I shall know.')],
  'moon-crescent': ['Lying on its back. Then it holds the water, they say, and does not give any.', worn('=Somebody has bitten something off. {it}.')],
  'full-moon': ['=A plate, or {it}. {it}. Nobody draws an empty plate.'],
  star: ['One. With one star you find nobody.', worn('=Somebody has sat on a spider. No, {it}. A star.')],
  cloud: ['That one brings nothing. The ones that bring something have no edge.', worn('=A sheep without feet. {it}, then.')],
  rain: ['He has drawn every drop, and it did not stop.'],
  snow: ['Six arms. Who has had one keep still for so long?'],
  lightning: ['Now count until it bangs.'],
  wind: ['That nobody has seen. He has drawn what it did to him.'],
  water: [fair('Three lines of it. Four would be a flood.'), worn('=That is {it}. It has stood too long.'), 'It looks cold. I do not know how he did that.'],
  river: ['It knows where it is going, one sees that.', (x) => x.land.river && 'Not ours. Ours has a bend in it, there, where the willows were.'],
  mountain: ['From the village one sees the other side, and there it has a dent.', worn('=Teeth. {it}. There is snow in between, that is why it looks so clean.')],
  field: ['Four of them, and four brothers, and no two of them on speaking terms.', worn('=A window. No, {it}. Behind a window there is something.')],
  road: ['It goes round something. So somebody rich lived there.'],
  fire: ['Wet wood. Look how it pulls.', worn('=An onion. {it}. It is warm, if one holds the hand over it.')],
  smoke: ['And under it somebody who burns what he should not.'],
  stone: ['I have thrown that one.', worn('=A potato, or {it}. You bite it and then you know.')],
  brick: ['I know that weight. Four on each arm, for a wall that is not there any more.'],
  // -- People ------------------------------------------------------------------------------------------------------------
  man: [
    fair('He has been told to stand there.'),
    worn('=Two sticks that have met. {it}. A man.'),
    'And nothing in his hands. So it is a feast day, or he has drunk his tools.',
    fair('I have been trying to think who it is. He has no face, that makes it more difficult.'),
  ],
  woman: [
    fair('She has heard that before. One sees it by the arms.'),
    worn('=A bell with a head. {it}. She has only put her good skirt on.'),
    fair('And she is not carrying anything. That is not from life.'),
  ],
  child: ['Both arms up. One is to come and pick it up.', worn('=A mushroom with arms. {it}. Leave it, in two years it is a person.')],
  'old-person': ['=That is me. {it}. With the stick.', 'He bends, but he looks where he wants to go.'],
  king: ['=A man with two hats. {it}. That comes to the same.', 'He is holding on to the stick. If one took it away he would be somebody with a hat.'],
  priest: ['He has his arms up. So he is not going to help with the washing up.'],
  warrior: ['They have drawn what he carries, and forgotten him.'],
  captive: ['=That is {it}. His hands are behind him. Nobody stands like that because he likes it.', 'That one I do not want on the table. Turn him over.'],
  'pregnant-woman': [(x) => x.me.trade === 'midwife' && 'Six weeks. And it is lying the right way.', 'She ought to sit down.'],
  couple: ['They are holding hands, and one sees who began.'],
  dancer: ['Of those there was one in every family, and somebody had to go and get him.'],
  corpse: ['He is lying too straight. He has not had a wife, or he has had a good one.'],
  crowd: ['And at the back stands one who does not know what it is about.'],
  god: ['One sees it by the arms. An ordinary person has two.', 'If it is one, then he is not listening. They look at you when they listen.'],
  ghost: ['=That one I do not say loudly. {it}. It has bird’s feet, look.'],
  sleeper: ['Then I will say it quietly.'],
  'kneeling-person': ['He has lost something under the table, or he wants something from somebody.'],
  rider: ['And the horse does the work.'],
  swimmer: ['He waves. I hope that he is waving.'],
  shepherd: ['With the stick. The sheep have gone, but the stick he has.'],
  archer: ['He has one eye shut. That is what one has a second one for.'],
  scribe: ['=That is one of yours. {it}. Look how he sits.'],
  eat: ['He is eating, and does not offer.'],
  drink: ['Like a calf. My mother would have said something.'],
  // -- What one is made of --------------------------------------------------------------------------------------------
  head: ['It looks away. I should do that too, if somebody drew me.', worn('=A boot with a nose. {it}. That is somebody’s head.')],
  face: ['We had one of those in the family. He never said what he thought of the soup.'],
  eye: [fair('It has not slept.'), worn('=A fish without a tail. No. {it}. It is looking.')],
  ear: ['Good. One is all I have left as well, on that side.', worn('=A question. No, {it}.')],
  mouth: ['Shut. That is how I like them.'],
  tooth: ['With the root. Then it has been out. My mouth remembers that.'],
  hand: [fair('It wants something. An open hand always wants something.'), worn('=A rake, or {it}. I would have to see what it does.'), 'I have counted the fingers. One has to, with people who draw.'],
  'open-hand': ['Stop, it says. Or five.'],
  foot: ['Without a shoe. That was somebody like us.', worn('=The foot of a bed. {it}. There are toes on it.')],
  leg: ['It has a bend where I have one, but its bend works.'],
  heart: ['That is what butchers know about, and girls.'],
  bone: ['The dog should not see that.', worn('=Two onions on a stick. {it}. The dog would have seen it at once.')],
  horn: ['Once there was somebody on the other end.'],
  feather: ['Somebody is missing that.'],
  wing: ['One. Then it goes round in a circle.'],
};

/** What can be said about anything of a kind. */
export const KINDS: Partial<Record<Kind, Shelf<SeenRemark>>> = {
  beast: [
    worn('=That is {it}. It has been to the market and nobody wanted it.'),
    worn('=First I thought {or}. But {or} does not smell. {it}. This does.'),
    worn('=A beast. Give me a moment. It is lying down in a bad way. {it}.'),
    fair('One sees that it was drawn by somebody who had to clean up behind it.'),
    worn('=There is only so much one can do to {a}. It is {it}, all the same.'),
  ],
  bird: [worn('=Something with feathers that is cross. {it}.')],
  small: ['Nobody has asked for that. But that is how they come.'],
  pot: [
    worn('=Whatever it was, there was something in it. {it}.'),
    worn('=That is {it}. It leaks, but it is {it}.'),
    fair('I have washed that, more often than I have used it.'),
  ],
  food: [worn('=One could eat it. More I do not say. {it}.'), 'You always bring that when I have not eaten yet.'],
  plant: [worn('=That is {it}, after somebody has asked it to stand in the sun for a year.'), 'That comes up by itself, one does not have to draw it.'],
  cloth: [worn('=One could still make a rag out of it. {it}.')],
  tool: [worn('=You take hold of it there, and then you know what it is. {it}.'), 'Lent out, and it never came back. That is how one knows it.'],
  weapon: ['We did not have such things. We had a stick, and people knew it.'],
  person: [worn('=It has a head, so it wants something. {it}.'), worn('=That is {it}. He has had to stand still for too long, and now he runs.'), 'Whoever that was, somebody had to cook for him.'],
  body: ['And the rest of him?', worn('=A piece of somebody. {it}, if you ask me. My knee says no.')],
  house: [worn('=The roof is off. {it}, before that.')],
  sky: ['That one still hangs there. So you can compare.'],
  land: [worn('=You must stand further off. Further. There. {it}.')],
  boat: ['With that one gets away. That is all I ever wanted to know about it.'],
  metal: ['If it were a real one you would not leave it lying on the table.'],
};

/** What can be said about any drawing, by how much of it is left. */
export const GOOD: Shelf<SeenRemark> = [
  'Good. That one could do it.',
  '=Everybody sees that. {it}.',
  ['> And this one?', '{it}. For that you did not have to come to me.'],
  'Whoever drew that had one standing in front of him.',
  '=That is {it}. That is no art. Next.',
  'I should hang that up.',
  dry('Two thousand years, you say. And still {a}.'),
  sly('That was an easy one. You want to see whether I am awake.'),
  brusque('=Yes. {it}. What did you think?'),
  cheerful('Look at that. As if it were going to get up.'),
  formal('A careful hand. One does not see that any more.'),
  gentle('He took his time. Somebody let him have the time.'),
];

export const FAIR: Shelf<SeenRemark> = [
  '=One has to want it a little. {it}.',
  'There is something missing, but I do not miss it.',
  '=For a moment it was {or}. Now it is {it}, and it stays that.',
  ['> Are you sure?', '=I know {a} when I see one. {it}.'],
  '=He has begun well and then somebody called him. {it}.',
  '=If one holds it like this, {it}. Do not hold it like that.',
  dry('The one who paid for that will have said something.'),
  sly('=I will say {it}, and you look as if you had known.'),
  brusque('=It is not good. But it is {it}.'),
  cheerful('=Wait. Wait. I have it. {it}.'),
  formal('=I should say {it}. I should say it in court as well.'),
  gentle('=One must not look at it so hard, then it comes. {it}.'),
];

export const WORN: Shelf<SeenRemark> = [
  '=You think that it is nothing. It is {it}. One has to have owned one.',
  '={or}? No. {it}. With {or} I should have said so at once.',
  '=Turn it round. {it}. Turn it back. Still {it}.',
  '=First I had {or}, and then it moved. {it}.',
  '=That is {it}, drawn by somebody who had to go.',
  '=From memory. And a long time ago. {it}.',
  ['> Are you sure?', '=You asked me what it is. It is {it}.'],
  '=Somebody drew that from somebody who drew it from somebody. The first one will have looked like {a}. {it}.',
  ['=That is {it}.', '> I should have said {or}.', 'You are from the town.'],
  '=After the rain. {it}, after the rain.',
  ['> That one we could not make out at all.', '={it}. You have to look at it from where I am sitting.'],
  '=I see it. You need not see it. {it}.',
  '=That was once {it}, and then it had children, and those had children.',
  '=Do not laugh. {it}.',
  dry('=Poor thing. {it}. They have written it to death.'),
  dry(['> And this?', '{it}. If you had said that it was {or} I should have believed you too. But you asked.']),
  sly('={it}. If it is wrong, who is going to come and say so?'),
  sly('=I say {it}. What do they pay you for each one?'),
  brusque('={it}. Next.'),
  brusque(['> Is that not {or}?', '=Who is looking at it, you or I? {it}.']),
  cheerful('=Oh, that one. {it}. I should know it anywhere. Hold it a bit further away.'),
  cheerful('=It has lost a leg somewhere. {it}. We will not hold that against it.'),
  formal('=With all respect for whoever made this. It is {it}.'),
  formal('=I should not like to be shown to people in that state. {it}.'),
  gentle('=It has got tired, that is all. {it}.'),
  gentle('=One would like to put it by the stove. {it}.'),
];

/** A second drawing on the same evening in which the same thing is seen. */
export const TWICE: Shelf<SeenRemark> = [
  '=That is {it} again. What have you done with the first one?',
  '=Another one. {it}. Had they nothing else?',
  '=Nothing but {many}. {it}.',
  '=The same as before, only older. {it}.',
  ['> You said that of another one.', '=Then there were two. {it}.'],
  '={it}, once more. Now you only need one that walks behind them.',
  '=He has a brother. {it}.',
];

/** A drawing that has been on this table before. */
export const SHOWN_BEFORE: Shelf<SeenRemark> = [
  '=That one you have had. {it}. It does not become something else because it is another winter.',
  '=I have told you that. {it}. Did the others say something different?',
  '=That one I know by now. {it}. We are nearly related.',
  ['> We have had this one.', '=And? {it}. Did you think that I would change my mind?'],
  '=Still {it}.',
];

/** The same sign, in which they see something else today. */
export const SEEN_OTHERWISE: Shelf<(x: X, s: Seen, was: string) => Say | false> = [
  (_x, _s, was) => `=Last time I said ${was}. It was dark. {it}.`,
  (_x, _s, was) => [`> You took that one for ${was}.`, '=Did I. Then you have drawn it better. {it}.'],
  (_x, _s, was) => `=That was ${was}, I know. Today it is {it}. It does not lie on me.`,
];

/** What nobody could make anything of. Nothing is said for it, and that is written down as well. */
export const NOTHING_SEEN: Shelf<SeenRemark> = [
  'That is nothing. That is somebody who wanted to know whether the pen still writes.',
  'No. That one you have dropped somewhere.',
  'I see something in it, but nothing that one says to a visitor.',
  ['> And this?', 'That is how my knee looks from the inside. The doctor showed it to me.'],
  'Put that one by itself. Perhaps it will be better in the morning.',
  'For that there is no word. For that there is no thing.',
  (x) => [`~ ${x.She} turns the sheet round, and round again, and lays it down with the back up.`, 'Next.'],
  'My eyes are good. It is not my eyes.',
  'A fence that has given up. But they will not have counted that.',
  ['> What could this be?', 'You are asking me? You dug it up.'],
  'If I had to say something I should say that he sneezed.',
  (_, s) => s.strokes > 5 && 'There is much too much on it. One of them began and the next one went on.',
  (_, s) => s.strokes < 4 && 'That is too little for a thing. That is only the beginning of one.',
  dry('That is an invoice. One does not need to know what for.'),
  sly('That I know, but I will not say it. Next winter it costs a pound of coffee.'),
  brusque('Rubbish. Next.'),
  cheerful('That one is lovely. I have no idea.'),
  formal('There I must say that I do not know. I say it seldom enough.'),
  gentle('Poor man. He will have known what he meant.'),
];

/** How the drawings come onto the table: the first time, and later. */
export const SHOW_FIRST: Shelf = [
  ['> I have brought some drawings. They stand in the old texts, and they look like things.', 'And what do you want for them?', '> Nothing. I only want to know what you see.', 'Then give them here, one after the other.'],
  (x) => ['> We do not know what these are.', `~ ${x.She} wipes the table with ${x.hers} sleeve before the first sheet is put down.`, 'What do you need me for? One only has to look.'],
  ['> I should like to show you some pictures.', 'Of the family?', '> Of things. We think that they are things.', 'They will be things. What else is there.'],
  (x) => ['> These were drawn by the clerks. Tell me what you see. Do not think about it.', x.age > 74 ? 'I have not thought about anything since I turned seventy. Show me.' : 'I was not going to. Show me.'],
  dry(['> I have some pictures here that nobody can make out.', 'And there you thought of me.']),
  sly(['> I have some drawings here. What is this, what is that.', 'And if I say something wrong?', '> Then nobody will know.', 'Good. That is how I like to work.']),
  brusque(['> I have brought drawings.', 'I can see that. Put the lamp there. Not there. There.']),
  cheerful(['> I have brought some drawings.', 'Pictures. At last. All winter it has been words.']),
  formal(['> I should like to show you some drawings.', 'I shall need my glasses, then. For words one does not need them.']),
  gentle(['> I have brought some drawings. You only need to say what you see.', 'That I can do. That is what I do all day, by the window.']),
];

export const SHOW_MORE: Shelf = [
  (x) => [...x.past.shown.values()].includes('goat') && ['> I have some more pictures.', 'Did the others help?', '> We do not know yet.', 'It was a goat. Whatever they say.'],
  ['> There are new drawings.', 'New ones. From two thousand years ago.'],
  ['> I have some more pictures.', 'Did the others help?', '> We do not know yet.', 'I did not say it to help. You asked.'],
  (x) => !x.past.evenings.some((e) => e.asked.t === 'show' && e.when.year === x.when.year) && ['> Some more of the drawings, if you like.', 'I have been looking at things all year, for practice.'],
  (x) => ['> More pictures.', `~ ${x.She} has already pushed the lamp to the middle of the table.`],
  dry(['> I have brought more drawings.', 'They must have had a good deal of time.']),
  brusque(['> More drawings.', 'And who draws them for you? He should wash his hands.']),
  cheerful(['> I have brought more pictures.', 'Give them here. I was good at this.']),
];

/** Between two of them, when there are beasts on the table and pots as well; and after a good many. */
export const SHOW_BETWEEN: Shelf<(x: X, kinds: ReadonlyMap<Kind, number>, sheets: number) => Say | false> = [
  (x, k) => (k.get('beast') ?? 0) >= 2 && ((k.get('pot') ?? 0) >= 1 || (k.get('food') ?? 0) >= 1) && `~ Without being asked ${x.she} has begun to lay the beasts on one side of the table and what one eats from on the other.`,
  (x, _, n) => n >= 6 && `~ ${x.She} has put those that ${x.she} likes under the edge of ${x.hers} plate.`,
  (_, k) => (k.get('beast') ?? 0) >= 3 && ['Beasts, beasts. Did they write down nothing else?', '> We think that these are the taxes.', 'Yes. That is what it looks like.'],
  (_, k) => (k.get('pot') ?? 0) >= 2 && ['A whole kitchen. And who washed up?', '> It does not say.', 'No. It never does.'],
  (x) => `~ ${Cap(x.young.called)} looks over ${x.hers} shoulder, says one word in the other language, and is sent out.`,
  (x, _, n) => n >= 5 && [`~ ${x.She} holds one of the sheets at arm’s length, then up to the lamp, as one looks at an egg.`],
];

/** At the end of such an evening: so many sheets, and what was seen on those on which there was something. */
export const SHOW_END: Shelf<(x: X, sheets: number, seen: readonly Seen[]) => Say | false> = [
  ['And what are they really?', '> We do not know.', 'You could have said that at the beginning. I would have said the same, but slower.'],
  (_, n, s) => s.length === n && n >= 6 && [`${Cap(number(n))}, and I knew them all. Write that down as well.`],
  (_, n, s) => s.length < n && s.length >= 4 && [`${Cap(number(s.length))} out of ${number(n)}. At school I should have got a stick of sugar for that.`],
  ['Did they all draw like that?', '> The ones who wrote.', 'Then the others will have had better things to do.'],
  (x) => [`~ When the sheets are put away ${x.she} keeps one back and leans it against the salt.`, 'That one stays until you come again.'],
  ['One should have asked them. One word under each, that would have been enough.', '> There is one. We cannot read it.', 'Oh.', '~ The stove has to be seen to.'],
  ['You could show me your letters as well. But those are not like anything.'],
  dry((_x, _n, s) => {
    const beast = s.find((q) => q.kind === 'beast' && q.clear < 2);
    const name = beast && nameOf(beast.concept);
    return beast !== undefined && [`That is how it goes, then. One draws something, and two thousand years later somebody comes and it is a ${name}.`, `> Was it a ${name}?`, 'It was one here.'];
  }),
  sly(['If you find out that I was wrong, you need not come all this way to tell me.']),
  cheerful(['Tomorrow I shall draw you something, and then you can guess.']),
];

/** "a goat", "bread": for things of which one does not say one. */
export const MASS: ReadonlySet<ConceptId> = new Set<ConceptId>([
  'grain', 'barley', 'wheat', 'rice', 'millet', 'wool', 'water', 'cloth', 'linen', 'bread', 'meat', 'honey', 'beer', 'wine', 'oil', 'salt', 'flour', 'milk', 'cheese', 'butter', 'fire', 'smoke', 'rain', 'snow', 'wind',
  'lightning', 'copper', 'bronze', 'silver', 'gold', 'iron', 'tin', 'lead', 'metal', 'leather', 'hair', 'blood', 'grass', 'wood', 'timber', 'incense', 'sleep', 'night', 'death', 'writing', 'garlic', 'flax', 'food', 'papyrus', 'straw', 'clay',
  'cattle', 'fodder', 'pasture', 'fat', 'flesh', 'silt', 'sand', 'mud', 'ice', 'light', 'darkness', 'people',
]);

