/**
 * What there is to say about any word of which something is known: that it was taken from neighbours, that an older one was
 * avoided, that one hears two others in it, that it has a twin. What is said here is what somebody can know who has never
 * studied anything; what was really the case goes into the notes behind the scene.
 */
import type { ConceptId } from '../../history/types.ts';
import { codeHas } from '../../tongue/phon/features.ts';
import type { Form } from '../../tongue/types.ts';
import { pos, type Entry, type Facts } from '../own.ts';
import { brusque, Cap, cheerful, dry, formal, gentle, he, his, mark, many, nameOf, number, sly, type Say, type Shelf, type Telling, type WordRemark, type X } from '../talk.ts';

const of = (e: { concept: ConceptId; form: Form }): string => mark(e.concept, e.form);
const lender = (x: X, f: Facts): string => x.own.called({ t: 'people', id: f.loan!.comm });
const thing = (f: Facts): boolean => pos(f.concept) === 'n';
const en = (c: ConceptId): string => nameOf(c);

// -- Taken from neighbours -----------------------------------------------------------------------------------------------------

const LOAN: Shelf<WordRemark> = [
  (x, f) => thing(f) && `That is not ours. The ${lender(x, f)} had it, and we had the hands.`,
  (x, f) => `That is a word of the ${lender(x, f)}. My father made a face when he said it, and he said it every day.`,
  (x, f) => thing(f) && `From the ${lender(x, f)}. They brought the thing, and the word was tied to it.`,
  (x, f) => `The ${lender(x, f)} had that first. Nobody has come to ask for it back.`,
  (x, f) => `That one belongs to the ${lender(x, f)}. My grandmother said it with her chin up.`,
  (x, f) => `When I was small people still said: the ${lender(x, f)} say it like that. Now I say it like that.`,
  (x, f) => f.older && `${lender(x, f)}. The old word is ${x.say(f.older)}. ${Cap(x.my(x.old))} used that one when ${he(x.old)} was angry.`,
  (x, f) => !f.older && `That is from the ${lender(x, f)}. What we said before, I asked that once. They said: before, we did not need it.`,
  dry((x, f) => `Borrowed from the ${lender(x, f)}. Like the axe.`),
  sly((x, f) => `From the ${lender(x, f)}. We do not say so when they are listening. They have not been listening for a while.`),
  brusque((x, f) => `Not ours. ${lender(x, f)}. Write it down anyway, we paid for it.`),
  formal((x, f) => `I must tell you that this is a word of the ${lender(x, f)}. One used it, but one knew.`),
  cheerful((x, f) => `That is a ${lender(x, f)} word. We took their songs too, but we lost those.`),
];

// -- The word one did not say -----------------------------------------------------------------------------------------------------

const outside = (x: X): string => (x.land.sea ? 'in the boat' : x.land.forest ? 'in the forest' : x.land.hills ? 'on the hill' : 'outside');
const BEASTS = new Set<ConceptId>(['wolf', 'bear', 'fox', 'snake', 'lion', 'boar', 'deer', 'hare', 'crow', 'owl', 'eagle', 'jackal', 'crocodile', 'whale', 'mouse', 'fish', 'ghost', 'demon', 'fever', 'die', 'death', 'fire', 'storm', 'thunder']);
const OLDER: Shelf<WordRemark> = [
  (x, f) => BEASTS.has(f.concept) && `There is an older one, ${x.say(f.older!)}. You did not say that ${outside(x)}. He hears it and he comes.`,
  (x, f) => BEASTS.has(f.concept) && [`Before that it was ${x.say(f.older!)}.`, '~ It is said quietly, and with a look at the door.', 'It is all right. It is only the wind. One gets used to not saying it.'],
  (x, f) => BEASTS.has(f.concept) && `First one did not say ${x.say(f.older!)} after dark. Then not by day either. So now it is this one, and I suppose that one will be used up too.`,
  (x, f) => BEASTS.has(f.concept) && `My grandfather said ${x.say(f.older!)} once, at table, and my grandmother put her hand over the salt.`,
  (x, f) => !BEASTS.has(f.concept) && `The old ones said ${x.say(f.older!)}. I would not have used it, it was a word for old women. I suppose that I could now.`,
  (x, f) => !BEASTS.has(f.concept) && `There is ${x.say(f.older!)} too. That is the same, with a hat on.`,
  (x, f) => !BEASTS.has(f.concept) && `${Cap(x.my(x.old))} said ${x.say(f.older!)}. We said it like that when we wanted to make them laugh.`,
  (x, f) => !BEASTS.has(f.concept) && `Or ${x.say(f.older!)}. That is older. In prayers you say the older one, in case.`,
  formal((x, f) => !BEASTS.has(f.concept) && `If you want to be polite you say ${x.say(f.older!)}. I do not know to whom you would be polite.`),
];

// -- Two words in one ----------------------------------------------------------------------------------------------------------------

/** Pairs that say something of their own. The order is the order in the word. */
const PAIRS: Record<string, string | ((x: X) => string | false)> = {
  'thief+sheep': 'Sheep and thief. That is not a name, it is a complaint.',
  'sheep+thief': 'Sheep and thief. That is not a name, it is a complaint.',
  'water+breast': 'Water of the breast. That is what it is.',
  'go-out+nose': 'What goes out by the nose. I have sat beside it. It does.',
  'name+two': 'Two names. That was the whole trouble with them.',
  'singer+water': 'A singer in the water. He cannot sing.',
  'water+singer': 'A singer in the water. He cannot sing.',
  'stone+fruit': 'The stone of a fruit. A child could have made that, and I think one did.',
  'two+hand': 'Two on the other hand. You will see it when you hold them up.',
  'bad+sun': 'A bad sun. It is when somebody stands in yours.',
  'sun+bad': 'A bad sun. It is when somebody stands in yours.',
  'woman+orphan': 'An orphan woman. She has a mother, she has ten cousins. It does not count.',
  'small+pot': 'A small pot. We were not a people who wasted words.',
  'dust+sky': 'Dust of the sky. You see that they had it dry.',
  'give-back+word': 'You give the word back. You need not have used it.',
  'hill+water': 'Water hill. Whoever made that one could not swim.',
  'water+hill': 'Water hill. Whoever made that one could not swim.',
  'far+person': 'Far person. You were one until you had soup.',
  'near+person': 'Near person. There are weeks when that is putting it mildly.',
  'bad+eagle': 'A bad eagle. He knows it, too. Look how he walks.',
  'red+louse': 'Red louse. They are not pleased about it either.',
  'open+heart': 'To open the heart. With my aunt it was mostly the mouth.',
  'say+father': 'You say father. Then you say what you want.',
  'bush+fish': 'Fish and bush. Both have them, and both when you are in a hurry.',
  'boat+ox': 'An ox boat. We had boats first, you see, and then somebody showed us an ox.',
  'body+sea': 'The sea in the body. It is salt. I have tried it.',
  'sea+lion': 'There is a sea in it and a lion. There is neither in the snake. I have looked at one for a long time.',
  'night+sun': 'The sun for at night. That was enough for us.',
  'return+sun': 'The sun comes back. You wait for it and you are a year older.',
  'sky+star': 'Sky and star. It is written up there, they say. You would have to ask somebody who can read.',
  'one+hand': 'One hand. Look. There it is.',
  'two+ten': 'Two tens. After that my father took his boots off.',
  'open+mouth': 'To open the mouth. That is not the same as having something to say, and it does not claim to be.',
  'wheel+box': 'A box on wheels. It was not more than that, either.',
  'grass+thread': 'A grass thread. We made them of that as children, and married each other all summer.',
};
/** Two numbers in a third are not always put beside each other. */
const TIMES: Record<string, string> = { 'eight=four+two': 'four taken twice', 'eight=two+four': 'two fours', 'six=three+two': 'three taken twice', 'six=two+three': 'two threes', 'ten=five+two': 'five taken twice', 'ten=two+five': 'two fives', 'nine=three+three': 'three threes' };
const both = (f: Facts): string => TIMES[`${f.concept}=${f.parts![0]!.concept}+${f.parts![1]!.concept}`] ?? `${en(f.parts![0]!.concept)} and ${en(f.parts![1]!.concept)}`;
const PARTS: Shelf<WordRemark> = [
  (x, f) => `That is ${of(f.parts![0]!)} and ${of(f.parts![1]!)}, ${both(f)}. I never noticed until I was ${number(x.num('noticed', 34, 52))}, on the way to the well.`,
  (_, f) => `Listen: ${of(f.parts![0]!)}, ${of(f.parts![1]!)}. ${Cap(en(f.parts![0]!.concept))}, ${en(f.parts![1]!.concept)}. Somebody thought that this was clear.`,
  (_, f) => `It is only ${of(f.parts![0]!)} and ${of(f.parts![1]!)}, ${both(f)}${both(f).includes(' and ') ? ', put together' : ''}. We were poor.`,
  (_, f) => `${of(f.parts![0]!)} is ${en(f.parts![0]!.concept)} and ${of(f.parts![1]!)} is ${en(f.parts![1]!.concept)}. Do not ask me.`,
  (_, f) => [`${Cap(en(f.parts![0]!.concept))} and ${en(f.parts![1]!.concept)}, if you look: ${of(f.parts![0]!)}, ${of(f.parts![1]!)}.`, '> Why?', 'Why. It has never fallen apart, so nobody looked.'],
  (_, f) => `The teacher laughed at that one. ${Cap(en(f.parts![0]!.concept))} and ${en(f.parts![1]!.concept)}, ${of(f.parts![0]!)} and ${of(f.parts![1]!)}, he said. I asked him what it was in his. It was just a noise.`,
  (_, f) => `You take it apart and you have ${of(f.parts![0]!)}, ${en(f.parts![0]!.concept)}, and ${of(f.parts![1]!)}, ${en(f.parts![1]!.concept)}. Now put it back.`,
  cheerful((_, f) => `There is ${of(f.parts![0]!)} in it, ${en(f.parts![0]!.concept)}, and ${of(f.parts![1]!)}, ${en(f.parts![1]!.concept)}. That makes three words for one. You see that I am not mean.`),
  dry((_, f) => `${Cap(en(f.parts![0]!.concept))}, ${en(f.parts![1]!.concept)}. ${of(f.parts![0]!)}, ${of(f.parts![1]!)}. It will have been late when they made that.`),
  formal((_, f) => `It consists of ${of(f.parts![0]!)}, ${en(f.parts![0]!.concept)}, and ${of(f.parts![1]!)}, ${en(f.parts![1]!.concept)}. My grandfather showed me that with two spoons.`),
];

// -- The same word for two things ---------------------------------------------------------------------------------------------------------

const SAME: Record<string, string> = {
  'father+god': 'The same word as god. They were both out most of the time.',
  'god+father': 'It is the word for father. Nobody thinks of that. I did, once, when mine was angry.',
  'son+child': 'It is the word for a child as well. For girls one had to say more.',
  'bee+fly': 'The same word as fly. You find out which.',
  'fly+bee': 'A bee is that too. One waits and sees.',
  'mouth+door': 'The same as for a door. Shut it goes for both.',
  'door+mouth': 'The house has one and you have one.',
  'underworld+net': 'It is also a net. The fishermen did not like to hear that.',
  'net+underworld': 'It is also the place where the dead are. So one said: the thing with the holes.',
  'water+rain': 'Rain is the same. It is only a question of where you are standing.',
  'rain+water': 'The same as water. You could tell from the hat.',
  'eye+sun': 'The sun is that too. It looks at you, so.',
  'sun+eye': 'It is the word for an eye. That is why you do not look into it, she looks first.',
  'horn+power': 'Power is the same. Look at the ox.',
  'power+horn': 'It is the same word as horn. Look at the ox.',
  'marriage+bed': 'The same word as bed. The priest used another one, and coughed.',
  'bed+marriage': 'It is the word for a marriage too. In both you lie as you have made it.',
  'speak+pray': 'It is the same as praying. The other one just does not get a word in.',
  'pray+speak': 'It is the same as speaking. The other one just does not get a word in.',
  'day+sun': 'The day and the sun are one word. If it is not there it is still day, that is a thing the other language is better at.',
  'dog+wolf': 'The same word as wolf. One of them lives in houses.',
  'wolf+dog': 'The same word as dog. You notice which when it does not come.',
  'weak+left': 'The same as left. I am left-handed. I got the small spoon.',
  'left+weak': 'Weak is the same. I am left-handed. I got the small spoon.',
  'bless+thank': 'It is also thank you. So one was careful with it.',
  'green+blue': 'And blue. It is the same. The nurse held up two cards, and I said yes.',
  'blue+green': 'It is green as well. The nurse held up two cards, and I said yes.',
  'tongue+language': 'The same word as for what we are doing here.',
  'language+tongue': 'The same as tongue. The thing in the mouth.',
};
const ALSO: Shelf<WordRemark> = [
  (_, f) => `That is also ${en(f.also[0]!)}. One knows which from the face.`,
  (_, f) => `The same as ${en(f.also[0]!)}. We never mixed them up. Well. Once.`,
  (_, f) => [`That is ${en(f.also[0]!)} too.`, '> And how do you know which?', 'I know what I want to say.'],
  (_, f) => `It does for ${en(f.also[0]!)} as well. The teacher found that untidy.`,
  (_, f) => `${Cap(en(f.also[0]!))} is the same word. There was a riddle about it, and I have only the answer.`,
];

// -- Twins: words that differ in one sound ---------------------------------------------------------------------------------------------------

/** In what two words differ that differ in one sound. */
function gap(a: Form, b: Form): 'tone' | 'long' | 'sound' {
  const at = [...a].findIndex((ch, i) => ch !== b[i]);
  const p = a.charCodeAt(at);
  const q = b.charCodeAt(at);
  if ((p & 0x7f) !== (q & 0x7f)) return 'sound';
  return codeHas(p, 'long') !== codeHas(q, 'long') ? 'long' : 'tone';
}
const TWIN: Shelf<WordRemark> = [
  (_, f) => [`Now you.`, `> ${of(f.twin!)}.`, `That is ${en(f.twin!.concept)}. Again.`, `> ${of(f)}.`, 'You see. Your mouth can do it, it only does not want to.'],
  (_, f) => [`And ${of(f.twin!)} is ${en(f.twin!.concept)}. Say both.`, `> ${of(f)}. ${of(f.twin!)}.`, 'The other way round.'],
  (_, f) => gap(f.form, f.twin!.form) === 'tone' && `Mind how the voice goes. If it goes the other way it is ${of(f.twin!)}, and that is ${en(f.twin!.concept)}.`,
  (_, f) => gap(f.form, f.twin!.form) === 'long' && [`Not so long. Not so short either. ${of(f.twin!)} is ${en(f.twin!.concept)}.`, `> ${of(f)}.`, 'Yes. As if you had somewhere to go.'],
  (_, f) => `Not ${of(f.twin!)}. That is ${en(f.twin!.concept)}. We had a priest from the town who never learned it. Funerals were the worst.`,
  (_, f) => pos(f.twin!.concept) === 'n' && pos(f.concept) === 'n' && `There was a man here from the railway who asked my mother for ${of(f.twin!)}. She looked at him for a while. That is ${en(f.twin!.concept)}.`,
  (_, f) => [`> ${of(f.twin!)}?`, `No. You have said ${en(f.twin!.concept)}. ${of(f)}. Look at my mouth.`, `> ${of(f)}.`, 'That was it. Do not do it again now, you will spoil it.'],
  (_, f) => pos(f.twin!.concept) === 'n' && [`Careful with that. ${of(f.twin!)} is ${en(f.twin!.concept)}.`, `~ You try. The one in the next room laughs, and turns the radio up.`],
  (_, f) => `It is not the same as ${of(f.twin!)}, ${en(f.twin!.concept)}. I can hear you thinking that it is the same.`,
  brusque((_, f) => [`${of(f)}. Not ${of(f.twin!)}.`, `> ${of(f.twin!)}.`, `That is ${en(f.twin!.concept)}, and you have said it twice.`]),
  sly((_, f) => [`Say it.`, `> ${of(f.twin!)}.`, `Good. Say that to the nurse tomorrow.`, `> What is it?`, `${Cap(en(f.twin!.concept))}.`]),
  gentle((_, f) => [`> ${of(f.twin!)}.`, `Nearly. That is ${en(f.twin!.concept)}. My cousin said it like that for years, and we let him.`]),
  cheerful((_, f) => [`If you say ${of(f.twin!)} you have said ${en(f.twin!.concept)}.`, `> ${of(f.twin!)}.`, '~ It takes a while before the evening can go on.']),
  formal((_, f) => [`> ${of(f.twin!)}.`, `I am sorry. That is ${en(f.twin!.concept)}. One would excuse it in a visitor.`]),
];

// -- What a thing of the town has become -------------------------------------------------------------------------------------------------------

/**
 * Where a word once meant something that these people have not had for two thousand years, a way of using it has sometimes
 * stayed behind that nobody can explain. The key is what it means now and what it meant.
 */
const RELIC: Record<string, Say | ((x: X) => Say | false)> = {
  'cave<palace': 'When you look into one you say: is he in? I do not know who. It is what one says.',
  'ruin<palace': 'When somebody got above himself my grandmother said: he will build himself one of those. As if one could build them.',
  'mound<palace': 'When somebody got above himself my grandmother said: he will build himself one of those.',
  'mound<town': (x) => (x.beasts.length > 0 ? `One says: the people from the mound, when somebody shuts the door behind him with a key. There are only ${many(x.beasts[0]!)} up there.` : false),
  'ruin<town': 'If too many people talk at once my mother said it was like in the ruin. There is nobody in the ruin.',
  'cave<temple': 'One takes off one’s hat in there. You will hit your head, too. It may be because of that.',
  'ruin<temple': 'You take your shoes off in one. We always did. It is all thistles, it makes no sense.',
  'shrine<temple': 'It is as big as a hen-house. When it was to be painted they said: that will take a hundred men. One boy did it.',
  'cave<storehouse': 'If you went by one you said: how much is left? Children say it. Then you shout, and it says it back.',
  'mound<storehouse': 'My grandmother said, when the flour was finished: then we must go to the mound. There is nothing there. I have been.',
  'cave<prison': 'It was said to us as children: you will go in the cave, and somebody will bring you water.',
  'pit<prison': 'It was said to us as children: you will go in the pit, and somebody will bring you water. Once a day, they said. It was very exact.',
  'demon<overseer': 'He counts you. That is what he does. You must not let him see that you are tired.',
  'giant<overseer': 'He is large and he does nothing himself. He points.',
  'demon<commander': 'He shouts and everybody goes, and none of them knows why. That is how you know it is one.',
  'sacrifice<tribute': 'You grumbled when you gave it. That was part of it. If you did not grumble it did not count.',
  'loss<tribute': 'One said it comes every year. I thought that this was wrong, one does not lose something every year. But yes.',
  'fate<scales': 'They did it with their hands, up and down, like that. Like somebody buying fish.',
  'omen<crown': 'It is a ring round something. If it is not round it is not one, my grandmother said, it is only weather.',
  'halo<crown': 'Round the moon, that. Then somebody important is coming. It was the man about the taxes.',
  'horn<crown': 'He who has got the horns must not bend down. One says that. The ox bends down all day.',
  'omen<letter': 'Somebody brings it, you see. It does not just happen. It is brought.',
  'leaf<letter': 'If one blew in at the door my mother said: from whom? And turned it over.',
  'smoke<incense': 'My mother said it was good for the house and would not have the door open. We all coughed.',
  'stone<pound': 'Wool went by the stone. Two stones, three stones. Nobody had the stone any more. There were quarrels.',
  'bridge<dam': 'You must not take cattle over it when the water is high, or it bursts. That is what they said. I have never seen a bridge burst.',
  'wall<dam': 'You put your ear to it before you go to bed. My father did. A wall. I asked him what he heard, he said nothing, and that was good.',
  'mound<dam': 'Children must not dig in it or the water comes. There is no water there. There never was.',
  'road<street': 'You do not shout on it. You greet to both sides. There were three houses and a pond, and one greeted to both sides.',
  'valley<street': 'One greets to both sides when one goes through. There is nobody there. My mother did it with a sack on her head.',
  'pass<street': 'One keeps to the right there. There is no room for a left.',
  'road<market': 'When you come back from the road they ask you what it cost. They say it about any road.',
  'crossroads<market': 'You do not walk past there with empty hands. If you had nothing you took a twig.',
  'assembly<market': 'You bring something. You cannot come to that with nothing. My father always took an egg, and took it home again.',
  'stranger<merchant': 'You ask one what he has brought. Before you ask him to sit down. I do not know why, that is how it is done. You had brought a pencil.',
  'ghost<merchant': 'They come in the evening and want to know the price of something. You must not name one.',
  'thief<merchant': 'He comes in at the front and greets. The other sort has another word.',
  'lord<judge': 'When two were quarrelling my grandfather said: then go to him. There was nobody to go to. It meant: be quiet.',
  'old-man<judge': 'You do not sit on his left. That is where the one sits who did it.',
  'elder<judge': 'You do not sit on his left. That is where the one sits who did it. When there was no other chair one stood.',
  'ghost<judge': 'He asks you three questions. If you answer the first one you are lost. That is what one said. We practised.',
  'wife<queen': 'You do not call her that when she is there. You say: the one at home. The word is too large for the kitchen, my father said.',
  'goddess<queen': 'One stands up. Even for the word. My grandmother did, with her hand on the table.',
  'old-woman<queen': 'You let her go first through a door. Then she says no, and you say yes, and the soup gets cold.',
  'giant<king': 'He sits. All the stories have him sitting. If you are that large I suppose you sit.',
  'ghost<king': 'You do not turn your back on one. You go out backwards. So you fall over the step.',
  'god<king': 'You do not tell him what you want straight out. First you tell him that he is tall.',
  'hero<king': 'He never carries anything himself. In no story. I noticed that when I was six.',
  'hero<prince': 'He gets the best piece and he has not done anything yet. That is in all the stories.',
  'young-man<prince': 'He gets the best piece and does nothing for it. That is how you know him.',
  'pig<battering-ram': 'Head first, through everything. You do not stand behind a door when he is coming.',
  'boar<battering-ram': 'You do not stand behind a door when he is coming. My father said that. Which door, up there?',
  'ram<battering-ram': 'You do not stand behind a door when he is about. That is a thing one says to children. He has never done anything to a door.',
  'image<stela': 'It has to stand. If it lies on its back it is not one any more, and children may play on it.',
  'rock<stela': 'If it stands up it is that. If it lies down it is a stone.',
  'giant<stela': 'He stands out there and does not move and looks at you. That is all he does. We were very much afraid.',
  'pillar<stela': 'You do not lean on one. It is there to hold up the roof, and you must not lean on it.',
  'boundary-stone<stela': 'You go round it, on the right-hand side. You do not climb over it. The dog is allowed.',
  'sign<standard': 'You follow it. My grandfather said: that is what it is for. He did not say where to.',
  'stick<standard': 'You do not let one fall. If it falls you pick it up before you pick up the child.',
  'famine<siege': 'You shut the gate against it. We had no gate. We shut the door, and it helped as much.',
  'winter<siege': 'It sits down in front of the door. That is how one says it: it has sat down.',
  'fort<palace': 'Whoever lives in one does not get up to greet you. One said that of the fat ones.',
  'orphan<slave': 'He eats after the others and he carries the water. I am not saying that it was right. There was always one.',
  'orphan<vassal': 'He has to bring something every feast, to the uncle. An egg, a hen. Nobody could tell me why the orphan.',
  'stranger<slave': 'He eats after the others. You need not look like that, we are eating now.',
  'captive<slave': 'My aunt said it of herself when there was washing.',
  'servant<vassal': 'He stands in the door and waits until somebody says something. Then he says yes.',
  'fruit<profit': 'The shopkeeper, the old one, said it of money as well. He was the only one who had both.',
  'seed<profit': 'If you sold something well, people asked: and where is the seed? They meant the money.',
  'booty<profit': 'One divides it before one is home. There is always one who wants to divide it at home.',
  'crowd<army': 'When one came up the road my mother took in the washing and hid the hen. It was a wedding.',
  'locust<army': 'They come from over there. Always from over there, one says. They never come from here.',
  'boundary<town': 'A man without one, that is somebody who does not wash his hands. I never understood it.',
  'wall<town': 'He was born behind the wall, one says, when somebody will not get his feet dirty. Behind which wall? There is only the one, and it is wet.',
  'marriage<treaty': 'You swear it, and you eat, and afterwards both sides count the goats again.',
  'knot<treaty': 'There have to be two for it, and one pulls. If one does it alone it does not hold. One says so. I do my shoes alone.',
  'hero<soldier': 'That is somebody who walks a long way and is not paid.',
  'ghost<soldier': 'You put out bread and leave the shed open, then they do nothing to the girls. That is what my grandmother said about ghosts.',
  'robber<soldier': 'They come in fours. Two hold the horses. I never heard of one who came by himself.',
  'silver<coin': 'You bite it. I have seen my father bite a spoon.',
  'shell<coin': 'We played shop with them, and nobody had shown us. Ten small ones for a large one.',
  'bead<coin': 'You put one under the tongue of a dead man. Nobody knows what he should do with it. It is too small to suck.',
  'bead<seal': 'It has to be yours. If you lost it on the road you had to tell everybody that you had lost it, so that they knew. A bead.',
  'scar<seal': 'You show it when somebody does not believe you. You roll up your sleeve and say: there.',
  'footprint<seal': 'If somebody says he was never there, you show him that.',
  'flat-stone<table': 'You do not sit on one. My grandmother hit me off it. There was nothing on it.',
  'altar<table': 'You wipe it down with a wet cloth and put your elbows on it when nobody is looking.',
  'flat-stone<tablet': 'If a child found one it had to bring it to my grandmother. She turned it over, and looked, and said: no. Then the child could keep it.',
  'brick<tablet': 'You must not put a wet one down on its face. Nobody can tell you why. It has no face.',
  'sorcerer<scribe': 'He sits. He has ink on his fingers, they say, or soot. And he knows how much you owe.',
  'spider<scribe': 'She does it all day, line after line, and in the morning somebody sweeps it away. One leaves her alone. She has it from somewhere.',
  'diviner<scribe': 'He looks at the mud and tells you what your uncle owes you. That was the kind we wanted.',
  'reed<pen': 'You must not put one behind your ear. Then you will never do any work.',
  'thorn<pen': 'You must not put one behind your ear, my father said, or you will never do any work. A thorn. Who would?',
  'blood<ink': 'It does not come out. And it says who was there.',
  'mud<ink': 'On the fingers it means that somebody has been lazy. On the feet it is work.',
  'charcoal<ink': 'On the fingers it means that somebody has been lazy. On the feet it is work.',
  'prophesy<read': 'You do it with your finger. You go along with the finger and move your lips. That is how the old ones did it, over the ash.',
  'look<read': 'You do it with the finger as well. My grandmother went along the mountains with her finger and moved her lips.',
  'to-dream<read': 'My grandfather moved his finger when he did it. Along the blanket. And at the end of the blanket he began again on the other side.',
  'carve<write': 'You must not do it on a door that is not yours. Not even a small one.',
  'to-wound<write': 'If somebody had done it to you, one said: that will stay there, that will be read. I am only telling you what one said.',
  'paint<write': 'You begin at the edge. You have to begin at the edge, they said, or nobody will understand it. A fence.',
  'footprint<writing': 'My father could tell you from one who it was and what he was carrying and whether he was lying.',
  'line<writing': 'If you make one on the ground with a stick, nobody may step on it until it rains. Not even the priest.',
  'scar<writing': 'Everybody has one, and somebody who can tell you what it says. That is how one says it.',
  'line<inscription': 'If you make one on the ground with a stick, nobody may step on it until it rains.',
  'scar<inscription': 'Everybody has one, and one asks him what it says. That is how it is: not where it is from, what it says.',
  'line<list': 'If you stand in it you say your father’s name. Only that. At the shop too, when it was new. The shopkeeper laughed.',
  'story<list': 'There is one for falling asleep that is only names. Forty of them, and what each one has brought. It works.',
  'story<law': 'You must not change anything in it. If somebody changes something everybody says what comes next, aloud, together.',
  'custom<law': 'If you ask why, you have to pay something. That is what my father said. It was a joke, but he held out his hand.',
  'quarrel<lawsuit': 'One stands up for it. If you stay seated it is a talk. And one needs a third who has nothing to do.',
  'quarrel<rebellion': 'It begins with the bread. All of them begin with the bread, one says.',
  'disaster<rebellion': 'It begins with the bread, one says. The flood too. I do not know what the flood had to do with the bread.',
  'robber<rebel': 'He gives half of it to the poor. We waited for that. We were poor for a long time.',
  'fugitive<rebel': 'You give him bread and you have not seen him. Everybody knows that, and nobody has ever seen one.',
  'plague<tax': 'It comes in autumn and takes one in ten. One says that. It was more, and it was in spring.',
  'famine<tax': 'It comes in autumn. Every child knows that it comes in autumn. But in autumn there is something to eat.',
  'loss<tax': 'One in ten is nothing, one says. My mother said it about cups.',
  'loss<fine': 'You say it aloud and you look at the person. As if he had won.',
  'work<forced-labour': 'You take your own bread along. If they give you bread it is something else, then you are helping.',
  'pain<forced-labour': 'You take your own bread along to that. It is one of those things one says.',
  'pain<school': 'One learns something by it. One says that of the teeth, even.',
  'gift<wage': 'On the last day of the month. A present. My mother gave us an apple on the last day of the month, and counted the apples.',
  'procession<march': 'You keep in step. The priest never could.',
  'wander<march': 'One foot, the other foot, and somebody has to sing. If nobody sings one gets lost.',
  'messenger<interpreter': 'He must not laugh. Whatever he is told. That was the only thing that was asked of him.',
  'thunder<chariot': 'You take the children off the road. There is no road, they are in bed, and it is in the sky. But she always looked out.',
  'cart<chariot': 'You stand up in it, if you are somebody. My father sat.',
  'herd<troop': 'You count them morning and evening, and whoever is missing, somebody else is beaten for it.',
  'ice<glass': 'You do not touch it with your fingers, because of the marks. My mother said that about the pond.',
  'dew<glass': 'You do not touch it with your fingers, because of the marks.',
  'obsidian<glass': 'You can see yourself in it, but only the bad half.',
  'rainbow<aqueduct': 'There is water in it. It goes over there, inside, to the rich ones.',
  'ruin<aqueduct': 'There was water up there, on the top, they said. On the top. We nodded.',
  'bridge<aqueduct': 'The water goes over it and the people go under. My grandfather said that, and we laughed at him.',
  'valley<canal': 'It is straight. A real one is straight, they said. I have never seen a straight one.',
  'pit<canal': 'You have to clean it every spring, all together. Nobody ever did, but one said it.',
  'peak<tower': 'Somebody has to be up there at night. That is what one says. It is ice up there.',
  'cliff<tower': 'One said: he is on the cliff, when somebody was awake and all the others slept.',
  'cliff<stairs': 'You count them. My mother, on the way up, with the washing: one, two. There is nothing to count on it.',
  'pass<gate': 'Shut from evening until morning. We never kept to that, who should have shut it. But one said it.',
  'crossroads<gate': 'You sit there when you are old. You see who comes in. Nobody comes in, it goes on.',
  'underworld<kingdom': 'They pay there as well. You need not think that it is better.',
  'wilderness<kingdom': 'Everything up there belongs to somebody, one said, and one looked round before one picked up a stick.',
  'world<kingdom': 'It has a gate, they said. In the east. I should have liked to see who opens it.',
  'plain<province': 'If somebody was sent there it was a punishment.',
  'valley<province': 'If somebody was sent there it was a punishment. It is quite green.',
  'sleep<reign': 'You ask an old man how many years he has slept. That is how one says it. He tells you the number, and then what was built.',
  'rest<reign': 'You ask an old man how many years he has rested, and he tells you what was built.',
  'moment<dynasty': 'Five or six of them, and then come the bad ones. I was told that as a child. I thought of minutes.',
  'age<dynasty': 'The first one is good and the last one is stupid. One says that of ages.',
  'seat<throne': 'Nobody sits down in one while somebody else is still standing. It was a long business at our house, there were seven of us.',
  'rock<throne': 'You do not sit on it. I have sat on it. It is wet.',
  'thief<official': 'He writes something down. You can tell him by that. That is what my grandfather said, and he looked at the visitor.',
  'wolf<official': 'He comes when the harvest is in. Not before. He can wait, one says.',
  'ghost<official': 'He comes back if something is missing.',
  'old-woman<priestess': 'You put something in her hand before you ask. An egg. I am only telling you.',
  'sorcerer<priestess': 'It has to be a woman. The men who did it put on a skirt.',
  'boy<pupil': 'One hits him so that he remembers it. Not for anything he has done. For the thing he is to remember.',
  'bark<scroll': 'You can hear what is in it if you hold it to your ear. We all did.',
  'snake<scroll': 'You do not wake one. If it opens up you are in it, one said.',
  'cave<archive': 'It is dry and it does not say anything. That is what one says of somebody who can keep a thing to himself.',
  'mound<archive': 'The mound knows it. One says that when nobody knows it.',
};

// -- Meanings that moved while people were watching ----------------------------------------------------------------------------------------------

const ONCE: Shelf<WordRemark> = [
  (x, f) => `${Cap(x.my(x.old))} still said it for ${en(f.once!.concept)}. When ${x.old.sex === 'f' ? 'she' : 'he'} asked for one ${x.old.sex === 'f' ? 'she' : 'he'} got the other.`,
  (_, f) => `The old ones meant ${en(f.once!.concept)} by that. You had to know how old somebody was.`,
  (_, f) => `That was ${en(f.once!.concept)}, before. I do not know when before. Before us.`,
];

// -- A word that is also a place ---------------------------------------------------------------------------------------------------------------------

const PLACES: Shelf<(x: X, f: Facts, place: { called: string; form: Form; what: string; km: number }) => Say | false> = [
  (_, _f, p) => `You have it in ${mark('', p.form)} too, ${p.what}. We did not have so many words that we could use each of them for only one thing.`,
  (_, _f, p) => `It is in ${mark('', p.form)}, if you listen. ${Cap(p.what)}. My father pointed it out to me on the way, so that I would stop asking how far it was.`,
  (_, _f, p) => `${mark('', p.form)} is called after that, ${p.what}. Or that after ${mark('', p.form)}. I was not there.`,
  (_, _f, p) => [`${Cap(p.what)} has it in the name. ${mark('', p.form)}.`, '> And is there one there?', 'No. I suppose somebody took it.'],
];

// -- Words that only one person said -------------------------------------------------------------------------------------------------------------------

const RARELY: Shelf<WordRemark> = [
  'I have only ever heard that from my mother. She said it into the stove.',
  (x) => `That is a word of ${x.ma.called}’s. My mother. I do not think that I have said it in forty years.`,
  (x) => x.gramps && `I have that from ${x.my(x.gramps)}. He said it when he thought we were asleep.`,
  'I did not know that I had that one. You asked, and it was there.',
  (x) => x.one('midwife') && `The midwife said that, ${x.one('midwife')!.called}, and nobody else. Perhaps she made it up.`,
  (x) => x.soul('uncle') && `My uncle had that word, and he used it for everything he could not find.`,
  (x) => x.one('singer') && `That comes in a song of ${x.one('singer')!.called}’s. Outside the song I have never needed it.`,
  'That is one of those that one knows and does not say. Like the price of a bed.',
];

// -- What people make of a word -----------------------------------------------------------------------------------------------------------------------------

const FOLK: Shelf<(x: X, f: Facts, a: Entry, b: Entry) => Say | false> = [
  (x, _f, a, b) => `That comes from ${of(a)}, ${en(a.concept)}, and ${of(b)}, ${en(b.concept)}. ${Cap(x.my(x.gramps ?? x.pa))} explained it to me. The explanation went as far as the mill and back.`,
  (_, _f, a, b) => `Do you hear it? ${of(a)}, ${of(b)}. ${Cap(en(a.concept))}, ${en(b.concept)}. Everybody here knows that. Well. Knew.`,
  (_, _f, a, b) => [`From ${of(a)} and ${of(b)}.`, '> Which is?', `${Cap(en(a.concept))} and ${en(b.concept)}. It is quite clear, if you do not think about it.`],
  (_, _f, a, b) => `My uncle said that there is ${of(a)} in it, ${en(a.concept)}, and ${of(b)}, ${en(b.concept)}. My mother said that he had better chop wood.`,
  (_, _f, a, b) => `The priest said it was ${of(a)} and ${of(b)}, ${en(a.concept)} and ${en(b.concept)}, and made a sermon of it. The next year he made it of two others.`,
  formal((_, _f, a, b) => `The derivation is ${of(a)}, ${en(a.concept)}, with ${of(b)}, ${en(b.concept)}. I have that from my grandfather, and he did not make things up. He forgot them.`),
];

// -- How it is to be said ----------------------------------------------------------------------------------------------------------------------------------------

/** What one is told about one's pronunciation, by what is really in the word. */
const MOUTH: Shelf<WordRemark> = [
  (x, f) => x.sounds(f.form, 'F') && [`> ${of(f)}?`, 'It falls. You leave it up there like a lamp.'],
  (x, f) => x.sounds(f.form, 'F') && 'The voice comes down at the end of that. Not as if you were tired. As if you had put something down.',
  (x, f) => x.sounds(f.form, 'H') && x.sounds(f.form, 'L') && ['Up, and then down. Do it with your hand if you must.', `~ You do it with your hand. ${x.She} looks at the hand.`],
  (x, f) => x.sounds(f.form, 'R') && 'It goes up. Like a question, but you know the answer.',
  (x, f) => x.sounds(f.form, 'long') && 'Longer. Longer than that. We had the time.',
  (x, f) => x.sounds(f.form, 'long') && [`> ${of(f)}.`, 'You have cut it off. It was still going.'],
  (x, f) => x.sounds(f.form, 'aspirated') && 'There is a breath after it. Hold a match in front of your mouth. If it goes out you have said it.',
  (x, f) => x.sounds(f.form, 'ejective') && 'It has to crack a little. Like a pea in the fire.',
  (x, f) => x.sounds(f.form, 'retroflex') && 'You curl the tongue back. Further. You must feel a little foolish, then it is right.',
  (x, f) => x.sounds(f.form, 'uvular') && 'Further back. Where you gargle.',
  (x, f) => x.sounds(f.form, 'dental') && 'Put the tongue between the teeth. If you have some. I do it with the gum now, and one hears it.',
  (x, f) => x.sounds(f.form, 'palatalized') && 'It is soft there. As if there were butter under it.',
  (x, f) => x.sounds(f.form, 'glottal') && [`> ${of(f)}.`, 'You ran over it. There is a small step in the middle, and you have to lift your foot.'],
  (x, f) => x.sounds(f.form, 'trill') && `It rolls. ${x.young.called} can do it, with sweets in ${his(x.young)} mouth.`,
  (_, f) => [`> ${of(f)}.`, 'You say that better than the priest did.', '> Was he from here?', 'No. He was from where you are from.'],
  (_, f) => [`> ${of(f)}.`, 'Yes. If you had a cold it would be perfect.'],
  (x, f) => x.gone && [`> ${of(f)}.`, `You say it like ${x.my(x.gone)} when ${x.gone.sex === 'f' ? 'she' : 'he'} came back.`],
  brusque((_, f) => [`> ${of(f)}.`, 'No.', `> ${of(f)}.`, 'No. Next.']),
  gentle((_, f) => [`> ${of(f)}.`, 'That is good. I understood it, and I was not even looking at you.']),
  cheerful((x, f) => [`> ${of(f)}.`, `~ ${x.She} asks you to say it again, for ${x.young.called}, who comes to the door to hear it.`]),
  sly((_, f) => [`> ${of(f)}.`, 'Very good. They say it like that on the other side of the hill, the ones who marry their cousins.']),
  dry((_, f) => [`> ${of(f)}.`, 'It is a word. It is not that one, but it is a word.']),
];

// -- Words that do not come ------------------------------------------------------------------------------------------------------------------------------------------------

export const BLANKS: Shelf<WordRemark> = [
  (_, f) => thing(f) && `${Cap(en(f.concept))} I will tell you tomorrow. I know there is a word. We had ${many(f.concept)}.`,
  (_, f) => `${Cap(en(f.concept))}. I had it this morning.`,
  (_, f) => `${Cap(en(f.concept))}. No. Do not help me. You cannot, can you.`,
  (_, f) => [`${Cap(en(f.concept))}.`, '~ The lips move. Nothing comes. The clock can be heard, and it is in the other room.', 'Go on with the next one.'],
  (_, f) => `${Cap(en(f.concept))}. I can see who said it, and the bucket in her hand. What she said I cannot hear. Go on.`,
  (x, f) => `${Cap(en(f.concept))}. The other word keeps coming, the one from the shop. It stands in front. ${x.young.called} says that one all day.`,
  (_, f) => `${Cap(en(f.concept))}. Ask me when I am not thinking about it.`,
  (x, f) => x.sib && `${Cap(en(f.concept))}. ${Cap(x.my(x.sib))} would know. Go on.`,
  (_, f) => `${Cap(en(f.concept))}. It will come at night. They come at night, and then I lie there with it and have to keep saying it until it is light.`,
  (x, f) => x.beasts[0] && `${Cap(en(f.concept))}. I said it to the ${en(x.beasts[0])} yesterday. So yesterday it was there.`,
  (_, f) => [`${Cap(en(f.concept))}.`, 'I know it is not long.', '> We can come back to it.', 'You can. I am here.'],
  (_, f) => `${Cap(en(f.concept))}. That one I have lost before. It comes back by itself, like the cat we had.`,
  (_, f) => [`> And ${en(f.concept)}?`, '~ No answer. A finger goes up and down on the table, as if it were on a key.', 'Not today.'],
  brusque((_, f) => `${Cap(en(f.concept))}. Next.`),
  dry((_, f) => `${Cap(en(f.concept))}. It is in the house somewhere.`),
  formal((_, f) => `${Cap(en(f.concept))}. You must excuse me. It has gone out.`),
  gentle((_, f) => `${Cap(en(f.concept))}. My mother would be ashamed of me. She would tell me, and then she would be ashamed.`),
  sly((_, f) => `${Cap(en(f.concept))}. That one costs extra. No. I do not know it.`),
  cheerful((_, f) => `${Cap(en(f.concept))}. Would you believe it. ${Cap(en(f.concept))}. Every day of my life.`),
];

export const FOUND: Shelf<WordRemark> = [
  (_, f) => `${of(f)}. ${Cap(en(f.concept))}. Sit down, I had to say that first.`,
  (_, f) => `Before I forget it again: ${en(f.concept)}, ${of(f)}. It came while I was doing the beans.`,
  (x, f) => [`~ ${x.She} does not say good evening.`, `${of(f)}.`, '> What is that?', `${Cap(en(f.concept))}. You asked.`],
  (_, f) => `I woke up with ${of(f)}. That was your ${en(f.concept)}. I said it to the ceiling until it was light, so that it would not go.`,
  (_, f) => `I was looking for my glasses, and there was ${of(f)}. ${Cap(en(f.concept))}. The glasses I have not found.`,
  (x, f) => x.beasts[0] && `${Cap(en(f.concept))} is ${of(f)}. I was angry with the ${en(x.beasts[0])} and it came out by itself.`,
  (_, f) => `You wanted ${en(f.concept)}. ${of(f)}. It is so simple that I am not going to say how long it took.`,
  (x, f) => x.past.lessons > 0 && ['~ There is something in pencil on the wall beside the stove, four signs, not straight.', `That is ${en(f.concept)}. ${of(f)}. It came at night, and I had your signs. So I did not have to lie awake with it.`],
  (x, f) => `${of(f)}, ${en(f.concept)}. ${x.young.called} dropped a plate, and I said it. It has nothing to do with plates.`,
  (_, f) => `I have it. ${of(f)}. ${Cap(en(f.concept))}. My mother would have boxed my ears.`,
  (_, f) => [`${Cap(en(f.concept))}. Do you remember that I did not know it?`, '> Yes.', `${of(f)}. Now you know it and I know it.`],
  dry((_, f) => `${of(f)}. ${Cap(en(f.concept))}. It was under the others.`),
  brusque((_, f) => `${of(f)}. ${Cap(en(f.concept))}. Write.`),
  formal((_, f) => `I owe you a word. ${Cap(en(f.concept))}: ${of(f)}.`),
  gentle((_, f) => `${of(f)}. That is ${en(f.concept)}. I dreamed that my mother sent me to fetch one, and she used the word.`),
  sly((_, f) => `What do you give me for ${en(f.concept)}? Nothing. ${of(f)}. You have it for nothing.`),
  cheerful((_, f) => `${of(f)}. ${of(f)}. I have been saying it all day to everybody, and nobody knew what I wanted. ${Cap(en(f.concept))}.`),
];

// -- Words there are not -----------------------------------------------------------------------------------------------------------------------------------------------------------

export const NOT: Partial<Record<ConceptId, Shelf<WordRemark>>> = {
  sea: ['Sea? No. We have none. The radio has one.', (x) => `There is no word. I have seen it once, from the bus. I said ${x.around('sea')}. That is a big water. ${x.young.called} said: is that all?`],
  wave: ['Wave? On what?'],
  shore: ['No. That is where the sea stops, is it? We have where the field stops.'],
  ford: ['We have no such place. One is on this side.'],
  bank: ['We said the wet side and the dry side. That is not a word, that is what one saw.'],
  snow: ['Snow? I have seen it on a tin of milk.', (x) => `One would have to say ${x.around('snow')}, white rain. But nobody ever had to.`],
  pass: ['No. One goes round.'],
  vine: ['Wine comes in bottles. I do not know what it grows on.'],
  reed: ['That does not grow here. The baskets are grass.'],
  wine: ['No. What we had was made of plums, and one did not say what it was. One said: the bottle.'],
  rice: ['The shop has it. The shop has its own word for it.'],
  barley: ['We do not have that. Is that what they make the soup of?'],
  bronze: ['No. Whatever was brown we called copper, and there was no quarrel about it.'],
  copper: ['No. The kettle was the kettle. Nobody asked what it was of.'],
  tin: ['That is a box. One says the box.'],
  pound: ['We did not weigh. We said a hand, an armful, or enough.', 'There was one in the shop, and the shop had its own opinion of how heavy it was.'],
  ounce: ['What is so light that one needs a word for it? No.'],
  donkey: ['We carried it ourselves.'],
  forest: ['A forest. There is a tree behind the shed. There was another.', (x) => `That is many trees? One could say ${x.around('forest')}. My mother would have asked: whose?`],
  bear: ['No. I have seen one at a fair, with a ring in his nose. He looked as if his feet hurt.'],
  lion: ['What is that? A cat? How large? No.'],
  market: ['There is no word. One went to town, that was enough. What for, everybody could see from the hen.'],
  merchant: [(x) => `One said ${x.around('merchant')}. He was somebody from the road, and that was what one called him.`],
  king: ['There was none. If one comes up in a story, one says {it}. Big man. That does for the priest’s brother too.'],
  tribute: ['We paid. We had no special word for it. We said: they are here again.'],
  law: ['We had none. We had my grandmother.'],
  judge: ['No. There were the old men. They did not judge anything. They waited until you were tired.'],
  slave: ['There is no word. In the story there is one, and there one says {it}, and goes on quickly.'],
  palace: ['In the story he lives in {it}, a big house. So does the doctor.'],
  crown: ['On the head? What for? There is {it}, if you like, a ring for the head. It would fall in the soup.'],
  throne: ['A chair that nobody else may sit on. My father had one. It was called the chair.'],
  temple: ['We had a stone and a tree. A house for it, no. It would have been the only one with a good roof.'],
  write: [(x) => `No. The school had it, and the word came with it. One could say ${x.around('write')}, make signs. Nobody did. There was always somebody who could.`],
  read: ['No. The teacher read. We said that he was looking into the book.'],
  letter: ['They came in the other language, so one said it in the other language. My mother held them for a while and then she gave them to me.'],
  scribe: ['Somebody who only writes? And who gets the hay in?'],
  tablet: ['No. A flat thing of clay? We had plates.'],
  inscription: ['On a stone? What would one write on a stone? It knows that it is a stone.'],
  erase: ['Rub out. That was the teacher’s, he had a word for it and a rag.'],
  bolt: ['We put a stick across. That was called the stick.'],
  steppe: ['No. That is what is outside, it has no name.'],
};
export const NONE: Shelf<WordRemark> = [
  (_, f) => `${Cap(en(f.concept))}? No. There was none, and so nobody called it anything.`,
  (_, f) => `${Cap(en(f.concept))} there is not. You can say it in yours, I shall understand it.`,
  (_, f) => [`${Cap(en(f.concept))}.`, '> Yes?', 'I am thinking whether we had one. No.'],
  (_, f) => `For ${en(f.concept)} we took the word from the school. So that one you have already.`,
];

// -- Asked again ---------------------------------------------------------------------------------------------------------------------------------------------------------------------

export const AGAIN: Shelf = [
  'You have those. Has the book got wet?',
  'The same ones? They have not changed.',
  'You asked me that. I am the one who is old.',
  'I will say them once more, and you say them after me, and then we shall see who has forgotten what.',
  gentle('Again. Good. My mother also asked me twice.'),
  brusque('I gave you those. Here they are, without the trimmings.'),
  formal('We have had these. But you shall have them.'),
  dry('You could have written them down.'),
  cheerful('Those again. You like them.'),
  sly('You want to see whether I say the same. I shall say the same. Nearly.'),
];

// -- The rest of the list ------------------------------------------------------------------------------------------------------------------------------------------------

/** After the words about which there was something to say come the others. `n`: how many. */
export const LISTS: Shelf<(x: X, n: number) => Say> = [
  (_, n) => `~ Then the list. You read out, it is answered, you write. ${Cap(number(n))} words, and the tea is cold.`,
  (_, n) => `~ The rest goes without stories. ${Cap(number(n))} words, one after the other, as one shells beans.`,
  (_, n) => `~ ${Cap(number(n))} more, quickly. The pencil is slower than the mouth.`,
  (_, n) => `~ The list takes a page and a half, ${number(n)} words. Twice the answer comes before the question.`,
  (_, n) => `~ You ask, and it comes back at once, like a ball from a wall. ${Cap(number(n))} times.`,
  (_, n) => `~ Then only words, ${number(n)} of them. After the tenth you stop looking up.`,
  (x, n) => `~ ${Cap(number(n))} words. ${x.She} says each of them twice, the second time for the pencil.`,
  (_, n) => `~ You go down the list. At some there is a short nod first, as at people one has not met for a while. ${Cap(number(n))} words.`,
  (_, n) => `~ ${Cap(number(n))} words more. Between two of them the stove is fed.`,
  (x, n) => `~ The list to the end, ${number(n)} words. What you write wrong ${x.she} hears from the pencil, and says it again.`,
  (_, n) => `~ ${Cap(number(n))} words. Some of them have not been said in this kitchen for years.`,
  (_, n) => `~ The rest is work. ${Cap(number(n))} words, and nobody talks of anything else.`,
  (x, n) => `~ You read out, ${x.she} answers. It goes well tonight. ${Cap(number(n))} words, and the lamp has not been lit yet.`,
  (_, n) => `~ ${Cap(number(n))} words, down one side of the page and up the margin of the other.`,
  (_, n) => `~ Then ${number(n)} words from the list. For most of them the hands are quicker than the mouth.`,
  (x, n) => `~ ${Cap(number(n))} more. At the end ${x.she} takes the pencil out of your hand, because one can see that it hurts.`,
  (_, n) => `~ The list again, ${number(n)} words. One gets better at asking. One asks less.`,
  (x, n) => `~ ${Cap(number(n))} words, without a remark. That too is something ${x.she} can do.`,
  dry((_, n) => [`> Now only the list.`, `Only the list. As if the others had been on top of it.`, `~ ${Cap(number(n))} words.`]),
  gentle((_, n) => [`> May I read you the rest?`, `Read. I like to hear what you will ask.`, `~ ${Cap(number(n))} words.`]),
  sly((_, n) => [`> The rest of the list.`, `If I say one wrong, you will not know it.`, `~ ${Cap(number(n))} words. None was wrong, as far as you know.`]),
  brusque((_, n) => [`> And the list?`, `Go on, then. Fast.`, `~ ${Cap(number(n))} words, fast.`]),
  cheerful((_, n) => [`> And now the list.`, `All of it. Let us see who gets tired.`, `~ ${Cap(number(n))} words. You got tired.`]),
  formal((_, n) => [`> May we go through the list?`, `We may. One after the other, and you do not skip any.`, `~ ${Cap(number(n))} words. You do not skip any.`]),
];

// -- Which one is said ----------------------------------------------------------------------------------------------------------------------------------------------------------------------

const placeOf = (x: X, c: ConceptId): { called: string; form: Form; what: string; km: number } | undefined => {
  for (const m of x.land.marks) if (m.meaning?.clear && m.meaning.concepts.includes(c)) return { called: m.called, form: m.name, what: `the ${m.kind}`, km: m.km };
  for (const m of x.land.mounds) if (m.meaning?.clear && m.meaning.concepts.includes(c)) return { called: m.called, form: m.name, what: 'the mound', km: m.km };
  return undefined;
};

/** A remark from what is known about the word. `rare` is how seldom the word is used, from 0 to 1. */
export function byFacts(t: Telling, f: Facts, add: (say: Say) => boolean, rare: number): boolean {
  const { x } = t;
  const own = x.own;
  const say = (id: string, shelf: Shelf<WordRemark>): boolean => t.choose(id, shelf, (r) => r(x, f), add) !== undefined;
  const behind = (text: string): true => {
    t.behind(text);
    return true;
  };
  const origin = `${Cap(en(f.concept))}: ${own.truth(f.concept)}`;
  const relic = f.once && RELIC[`${f.concept}<${f.once.concept}`];
  if (relic) {
    const s = typeof relic === 'function' ? relic(x) : relic;
    if (s && add(s)) return behind(`Around ${f.once!.year} the word still meant "${en(f.once!.concept)}".`);
  }
  if (f.loan && say('loan', LOAN)) return behind(origin);
  if (f.parts) {
    const own2 = PAIRS[f.parts.map((p) => p.concept).join('+')];
    const s = typeof own2 === 'function' ? own2(x) : own2;
    if (s && add(s)) return behind(origin);
  }
  if (f.older && say('older', OLDER)) return behind(origin);
  for (const a of f.also) {
    const s = SAME[`${f.concept}+${a}`];
    if (s && add(s)) return true;
  }
  if (f.parts && say('parts', PARTS)) return behind(origin);
  if (f.once && x.year - f.once.year < 170 && say('once', ONCE)) return behind(`Around ${f.once.year} the word meant "${en(f.once.concept)}".`);
  const rng = x.rng.fork('facts', f.concept);
  if (f.twin && rng.fork('twin').chance(0.55) && say('twin', TWIN)) return true;
  if (f.also.length > 0 && say('also', ALSO)) return true;
  const place = placeOf(x, f.concept);
  if (place && t.choose('places', PLACES, (r) => r(x, f, place), add) !== undefined) return true;
  const folk = rng.fork('folk').chance(0.35) ? own.folk(f.concept) : undefined;
  if (folk && t.choose('folk', FOLK, (r) => r(x, f, folk.parts[0], folk.parts[1]), add) !== undefined) return behind(origin);
  if (rng.fork('rare').chance(rare) && say('rarely', RARELY)) return true;
  return rng.fork('mouth').chance(0.2) && say('mouth', MOUTH);
}
