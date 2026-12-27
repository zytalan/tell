/**
 * One line a week from the foreman of each team's work. He has dug for thirty years: what he says of earth, walls and ash is
 * what lies in the trench, and what he picks out of it has come up that week. Of writing he knows nothing and says so freely; what
 * he takes a text for he judges by the thing it stands on, so his guess tells nothing. He does not like to say the same thing twice.
 */
import type { Find, Layer } from '../ruin/types.ts';
import { words } from '../text/english.ts';
import type { Support } from '../text/types.ts';
import { goesOn, thingsIn } from './dig.ts';
import { layerAt } from './layers.ts';
import { ON_THE_SURFACE } from './rules.ts';
import type { State, TeamState } from './state.ts';
import type { Table } from './table.ts';
import type { TeamReport } from './types.ts';

const ROAD = [
  'On the road. The mules eat better than we do.', 'Still on the way. Two of the men know a shorter road, so it will be longer.', 'We go tomorrow and arrive when we arrive.', 'Tents down, tents up. Nothing dug.', 'The carts have arrived. The tea has not.',
  'On the road. The wheelbarrows are being carried.', 'We are somewhere between the two. I can see neither of them.', 'Moved. It takes a day to find the tent pegs and two to find who packed them.', 'Nobody digs on a road. We have thought of it.',
  'I have counted the spades twice and got two answers. We go on with the larger one.', 'Under way. The cook sits on the only cart that has springs.', 'Packed, carried, unpacked. The kettle has a new dent.', 'A week of feet.', 'Still walking. The youngest has asked how one gets my job.', 'We have moved. The mules know it by now and stop by themselves.',
];
const CLEARING_ = ['Trees first. Every root has its own opinion.', 'We cut, we burn, we cut. Below that there will be a mound.', 'Three days of thorns. The square is clear.', 'Axes this week. The spades are on holiday.', 'A tree stood exactly in the corner of the square. They always do.'];
const NOTHING = [
  'Earth, and under it earth.', 'A clean week. Nobody lost a tool and nobody found one.', 'It goes down well when there is nothing in it.', 'My brother in law dug a well once that had more in it.', 'Quiet ground. We made good depth.',
  'If you want to know what a week looks like, look into the hole.', 'Earth. I have looked at it from all sides.', 'Nothing that one could hold up. The sieve agrees.', 'The men have told each other everything by now.', 'A great deal has been moved from here to there.',
];
const SILT = ['Silt. The river was here and nobody else.', 'Water laid this down. You can see each spring in it, if you kneel.', 'Mud from the river, fine as flour.', 'River mud, and not a thing in it. It came in without knocking and stayed.'];
const SAND = ['Sand. We dig a square and by morning it is a bowl.', 'Blown sand, and it keeps on blowing.', 'Sand again. It does not count as digging.', 'Sand in the tea, sand in the beds. The rest of it is in the square.'];
const WASH = ['Slope wash. It has come down from up there, so nothing in it is where it was.', 'Rain has carried this here, a bit every winter.', 'This belongs farther up. It has been coming down for a long time and we carry it off.', 'Earth from the top of the mound, on its way to the bottom.'];
const ASHFALL = ['Grey, and light in the hand. This fell out of the sky in one day.', 'Ash, but no fire here. It came from a mountain.'];
const SEA = ['Sand with shells in it. The sea was here.', 'The sea has been over this. It left its floor behind.'];
const BURNT = [
  'Black, and red clay in it. The roof came down burning.', 'Ash everywhere, and under it the floor as they left it.', 'Fire. The men have stopped singing.', 'Charcoal. One can still see which way the beams lay.',
  'Ash. It has been cold for a long time, and still one puts a hand on it first.', 'Red and black, and it comes off on everything. The cook lets us eat outside.', 'Burnt, all of it. When we wet the earth one can smell it.', 'This was over in one night. We have been at it for a week.',
];
const FALLEN = ['Walls that fell and stayed where they fell. Nobody came to clear them.', 'Rubble. Somebody lived beside this and did not mind.', 'The walls lie on their faces. They did not come down one by one.', 'Fallen walls, and nobody cleared up. In a house that is never a good sign.', 'We carry out what they had no strength to carry out.'];
const FLOORS = [
  'Floors, one on the other, like the skins of an onion.', 'They swept this floor and laid the next one on it. Many times.', 'A good floor. I would live on it.', 'Floor after floor. We go slowly here.', 'People lived here for a long time and were tidy.',
  'They never moved out. They only moved up.', 'More floors. The men have begun to wipe their feet.', 'Each of these was new once, and somebody was told not to walk on it yet.', 'We take them off one at a time, like wet paper.', 'Floor, dirt, floor, dirt. They swept, and it did not help.',
  'House on house. Nobody carried the old one away, they trod it flat and went on.', 'One floor a day, if nobody sneezes.', 'A room, and under it the same room when it was younger.', 'I have stopped counting the floors aloud. It makes the men sad.',
];
const GREAT = [
  'Walls as thick as I am tall. Not a farmer.', 'Good walls, straight, with corners. Somebody paid for them.', 'This was something large.', 'One does not build like this for oneself.', 'A wall that one could drive a cart along.', 'Somebody had other people to carry for him.',
  'I have paced it out. The wall is wider than my tent.', 'Thick walls. Either they were afraid or they were rich.', 'Big rooms. The men have lowered their voices, I do not know why.',
];
const RUBBISH = [
  'A rubbish heap. It smells, after all that time.', 'They threw it here, year after year. So do we, at home.', 'What nobody wanted, all of it. This is where I would look, if I were you.', 'Bones, ash, broken pots. The men say it is like visiting relatives.', 'A heap on a heap. They had no better idea than we have where to put it.',
  'One learns more about people here than in their houses, and has to wash after it.', 'Rubbish. The sieve has more work with this than with a palace.',
];
const GRAVES = [
  'Graves. We work with brushes now and nobody talks.', 'People lie here. The men have taken their hats off.', 'Another grave. The men have asked for a day off and I have given it.', 'They were laid down with care. We do the same, the other way round.', 'Graves. We cover them at night. There is no need for it, and nobody has said so.',
  'One of the men has put flowers on the edge of the square. I did not ask for whom.', 'It goes slowly here, and I do not say anything about it.',
];
const GROUND = [
  'This is ground nobody has touched. There is nothing under it but more of it.', 'The end. Below this there were only animals.', 'Clean ground. We are through the whole of it, top to bottom.', 'This is the bottom. Somebody stood here once and said: here.', 'We are through. Below this you would need a man who digs wells.',
  'That is the ground as they found it. It is good ground. I would have stopped here too.', 'No more pots. One never quite believes it, so we went another hand deeper. No more pots.', 'Nothing, and under it nothing. This time that is good news: we are at the bottom.', 'Down to where there was nothing yet. The men have eaten their bread there, at the very beginning.',
  'The last basket was only earth. I have written the day on the side of the hole.', 'We have arrived before everybody else. There is not much to see.',
];
/** The same with what he has counted on the way: `{k}` layers in `{m}` of earth. */
const THROUGH = [
  '{k} layers in {m}, and now the ground. That was the whole of it.', 'Clean ground at {m}. I have counted {k} layers on the way. You will get another number.', 'At {m} there is nobody left. Above that they lay {k} deep.', '{m}, {k} layers, and below them only earth. I have stood on it.',
  'We are through, at {m}. {k} layers, and every one of them was the last for somebody.', '{m} to the bottom, and {k} layers. Each of them was the top once.',
  'The ladder stands on the ground now, at {m}. {k} layers on the way down, and I have said good day in every one of them.', '{m}, {k} layers, and then ground that nobody has trodden. We have swept it, out of habit.',
];
/** `{f}` floors in a layer that has been dug through. */
const COUNTED = ['{f} floors, if I have counted right, and the last of them laid as carefully as the first.', 'We have come through {f} floors. At home we have one, and it is crooked.', '{f} floors, one for every time somebody said: now it will do.', '{f} floors in this one layer. The boy who counts them has asked for a second hand.'];
const GOAL = [
  'That is as deep as you wanted it.', 'We are down where you said. Tell me what comes next.', 'Done as ordered. I would have gone on, but it is your money.', 'So deep and no deeper. We have drawn a line in the earth, so that you believe it.', 'Ordered and dug. The ladder is two rungs short.', 'As deep as the paper says. I have signed for it.',
  'That was the depth. The men are leaning on their spades and looking at you.', 'We have stopped where you said. It was the middle of a sentence, if you ask me.',
];
const WALKED = [
  'We have walked all of it, in lines, like people who have lost a ring.', 'You see the walls best in the evening, when the sun is low. I have drawn what I saw.', 'Walked and drawn. The goats helped.', 'Some of these lines are walls. Some are only where the sheep go.',
  'I have drawn the walls where the grass is thin. Where it is thick I have drawn grass.', 'Walked, all of it. The men would rather dig. A spade is something to lean on.', 'One sees more when one has nothing in one’s hands.', 'I know it now as one knows a field: I know where one trips.', 'We went up one side and down the other with a string. The string was the easy part.', 'Drawn, twice. The second time I turned the paper the right way round.',
];
const WASHED = ['The rain has had the earth off there since we last came.', 'In a gully, and the gully is new. Rain works for nothing.', 'The winter has dug there before us.', 'Washed out. Another few winters and the river would have had everything.', 'There was only grass there the last time. I should have fallen over it.'];
const FOREST = ['Under these trees one sees one tree at a time. I have drawn what there was.', 'Roots, moss, and now and then a stone that is too straight.', 'We walked it with our hands in front of our faces.'];
/** What he sees and no more: whose they were he would not know. */
const BENCHES = ['Benches of clay along the walls, and too low for grown men. I sat down on one. It took two people to get me up.', 'A room with a bench all round it, no higher than my knee. Too low for grown men. My nephew fits.', 'There are benches here for people half as high as we are.', 'Low benches along the walls. The men have tried every one of them and none was made for them.', 'Somebody has built benches and forgotten that people have legs.', 'Benches again, knee high. Whoever sat there had to look up at somebody.'];
const FIRE_AND_ARROWS = ['Ash, and bent points in it. I have sent the youngest one for water.', 'Fire, and arrowheads. Nobody whistles this week.', 'Arrowheads in the ash. I have stopped asking what happened here.', 'Points, bent ones. They were shot, not dropped.', 'Ash with arrowheads in it. That is not one for the letter home.', 'Arrows, and then fire. Two of my men were soldiers, and they have gone for a walk.', 'More points in the ash. We put them in a tin, and the tin is getting heavy.'];

/**
 * Things out of the trench, by what they are and how they lie, for one of them and for several. `{n}` is how many have come up of
 * them. He says it only of what he has in his hand, and once of each layer in a square.
 */
const THINGS: Record<string, readonly [one: readonly string[], several: readonly string[]]> = {
  'hearth/in place': [
    ['A hearth. One of the men has held his hands over it.', 'A fireplace where a fireplace belongs. One knows at once where the grandmother sat.'],
    ['Hearths, {n} of them. We boil our tea in one. It draws.', '{n} hearths. Whoever lived here, they were not cold.', '{n} hearths in one square. That is a great deal of soup.'],
  ],
  'quern/worn out': [['A grindstone, worn hollow. That was somebody’s knees.'], ['{n} grindstones, worn hollow. The one who did that had a back like my mother.', 'Grindstones, {n}, thrown out when there was no stone left in them. We use one to hold the door of the tent.']],
  'quern/in place': [['A grindstone, standing ready. One only has to bring the grain.'], ['{n} grindstones, each where somebody knelt at it.']],
  'spindle/lost': [['A spindle whorl, under everything. My mother would have turned the house over for it.', 'Somebody lost a whorl here and blamed the children.'], ['{n} spindle whorls. They spun while they talked, and then they lost them.', 'Whorls, {n} of them. Nobody here ever swept under anything.']],
  'needle/lost': [['We have found a needle. In a mound. Nobody at home will believe it.'], ['{n} needles. My eyes are not what they were, the sieve found them.']],
  'bead/lost': [['One bead. The whole team has looked for the second.'], ['Beads, {n}, trodden into the floor. One can hear the scolding.', '{n} beads. A string broke, and somebody crawled about here on her knees. Now we do.']],
  'bone/scattered': [['A bone. Dinner.'], ['Bones, {n} so far. They ate well and threw it behind them.', 'Bones from the kitchen, {n} of them. A dog has joined us and does not want any wages.', 'Bones, {n}. Nobody here left anything on the plate.']],
  'lamp/worn out': [['A lamp with a black nose. It burned until somebody was sick of it.'], ['Lamps, {n}, and all of them black at the lip. People sat up late here.', '{n} old lamps. I have cleaned one, and it holds oil. We have read the newspaper by it.']],
  'image/buried': [['A small person of clay. Broken first and then buried, and not the other way round. Make sense of that.'], ['{n} small people of clay, broken, and put away under the floor as if one might need them again.', '{n} clay figures, and each of them lacks something. The men have laid them in a row and do not like to be alone with them.']],
  'foundation/buried': [['Under the corner of the wall there is a box with a copper peg in it. Builders. We put in a coin.', 'A box and a copper peg, under the corner. That is how one asks a wall to stay.'], ['{n} boxes under the corners, with a copper peg in each. They built it again and again, and asked every time.']],
  'jar/smashed': [['A jar, in more pieces than it is worth.'], ['Broken jars. I say {n}. The cook has laid out the pieces and says that I cannot count.', '{n} jars, all of them broken. Somebody will have been shouted at.']],
  'jar/stacked': [['A jar, standing there as if the ship were late.'], ['{n} jars, stacked, as if the ship were late.']],
  'jar/burnt': [['A jar that has been through the fire. It rings when you knock at it.'], ['{n} jars, burnt where they stood.']],
  'jar/in place': [['A jar, standing. One looks into it before one can stop oneself.'], ['{n} jars, standing. Every one of us has looked into them.']],
  'weight/lost': [['A weight. I have put it against ours, and they do not agree.'], ['{n} weights, lost. Somebody was short of them, or somebody else was.']],
  'weight/in place': [['A weight, on the floor beside the wall.'], ['A set of weights, {n} of them, small to large. He had only gone out for a moment.']],
  'kiln/worn out': [['A kiln, burnt out. The potter gave up on it before we did.'], ['{n} kilns, one worse than the other.']],
  'mould/worn out': [['A mould, used until it cracked.'], ['Moulds, {n}. They made the same thing until nobody could look at it any more.']],
  'charcoal/scattered': [['Charcoal, and no fire that anybody ran away from. They worked here.'], ['Charcoal everywhere, and no fire that anybody ran away from. They worked here.']],
  'loom/burnt': [['The weights of a loom, still in their row. The loom has burnt and they have not been told.'], ['{n} looms, or rather their weights, still in their rows.']],
  'loom/in place': [['The weights of a loom, still in their row. The loom is gone and they have not been told.'], ['{n} looms, or rather their weights, still in their rows.']],
  'loom/crushed': [['The weights of a loom, still in their row, and a wall on top of them.'], ['{n} looms, or rather their weights, in rows, and the wall on top of them.']],
  'grain/burnt': [['Grain, burnt black. It still looks like grain. The mules were not deceived.'], ['Burnt grain, heaps of it. That was a winter.']],
  'corpse/in place': [['Somebody lies where one sleeps. No ash, no arrow. We have covered him for the night.'], ['They lie where one sleeps, {n} of them. No ash, no arrows. Nobody has eaten much today.']],
  'corpse/crushed': [['Somebody lies under the wall. We took it off stone by stone, and then we wished that we had been slower.'], ['{n} people under the walls. It will have been at night, or they would have got out.']],
  'corpse/scattered': [['Somebody lies there as he fell. Nobody came back for him. We shall see to it when you have drawn him.'], ['{n} people, lying as they fell. Nobody came back for them. We shall see to it when you have drawn them.']],
  'altar/in place': [['A table of clay, too high to sit at and too good to cook on.'], ['{n} tables of clay, too high to sit at and too good to cook on.']],
  'net/worn out': [['A net. That is to say, the weights. The rest of a net is holes in any case.'], ['Nets, {n}. That is to say, the weights. The rest of a net is holes in any case.']],
  'mouse/scattered': [['A mouse. Small bones. Where there is a mouse there was grain.'], ['Mice, {n} at least. Where there are mice there was grain.']],
  'shell/scattered': [['A shell, emptied. Somebody was pleased with himself that day.'], ['Shells, {n}, all emptied. The cook has taken it as a hint.']],
  'knife/unfinished': [['A knife that nobody finished. All of us have looked at the door.'], ['{n} knives, and not one of them finished. All of us have looked at the door.']],
  'hammer/in place': [['A hammer. One picks it up without thinking, and it fits.'], ['{n} hammers, lying where they were put down.']],
  'stone/scattered': [['A round stone, like an egg. It was for a sling.'], ['Round stones, like eggs, {n} of them. For slings. My nephew has one in his pocket and thinks that I do not know.']],
  'wall/crushed': [['A whole wall, lying flat, in one piece. It did not crumble, it lay down.'], ['{n} walls, lying flat. They did not crumble, they lay down.']],
};

/** By what it is written on, and always the same prejudice: he has never been right about one of them. */
const WRITTEN: Partial<Record<Support, string[]>> = {
  tablet: [
    'Clay with scratches. A prayer, if you ask me. Small writing is always prayers.', 'More of the little clay cushions. Somebody was praying a great deal.', 'A piece of clay with hen tracks on it. I have put it in your box.', 'Clay with scratches. The cook took it for a biscuit.', 'Another clay cushion. Whoever prays as small as that wants something.',
    'Hen tracks on clay again. I have blown the dust off and it did not help.',
  ],
  potsherd: [
    'A sherd with writing. The potter signed it.', 'Somebody wrote on a broken pot. My uncle did that too, when he was drunk.', 'Writing on a sherd. A receipt for the pot, I suppose.', 'A scratched sherd. If every potter here had to sign, there was not much trust.', 'Somebody had no paper and no patience.', 'A sherd with scratches. It cut my thumb, so I remember it.',
    'A bit of pot, written on. I had thrown it away already and have fetched it back.',
  ],
  vessel: ['A jar with writing round it. It says what was in it, surely. Honey.', 'Writing on a pot. A present for a wedding.', 'A pot with scratches round it. It says: put it back.', 'Writing on a jar. The name of his wife, so that he did not forget it.'],
  stela: [
    'A stone with writing. A king, with stones it is always a king.', 'A big stone, written all over. Laws, I would say.', 'A written stone. He had nobody at home to tell it to.', 'A stone with letters. A boundary, and behind it a quarrel.', 'Another king, or the same one. They cannot leave a stone alone.', 'A stone with writing. We have turned its face to the tent, so that it sees something.',
  ],
  wall: ['Letters on a building stone. The mason could not keep it to himself.', 'A block with writing. The name of the mason.', 'Writing on a block. It says: this side up.', 'A written block. We had been sitting on it at noon.'],
  rock: ['Writing on the living rock. A shepherd did that.'],
  statue: ['Somebody in stone, with writing on him. His tailor.', 'A piece of a stone person, and somebody has written on it. One should not lend out statues.', 'A bit of a stone man, with scratches. Those were his debts.', 'Part of somebody in stone. Written on, like a parcel.'],
  seal: ['A little stone with a hole and pictures. A bead for a child.', 'A bead with scratches. My daughter has nicer ones.', 'A small stone with pictures cut into it the wrong way round. A beginner.'],
  bronze: ['A bronze thing with writing. The price, I think.', 'Bronze, and letters on it. So that it could be sent back if it was lost.'],
  lead: ['Lead, with scratches. I have washed my hands. One does not open these.', 'Folded lead. Folded means that it is not for us.'],
  coin: ['A coin. It was in the sieve, not in my pocket.', 'A coin. We have tossed it for who makes the tea.'],
  cylinder: ['A clay barrel, written all round. A calendar.', 'Another clay barrel. One has to walk round it to read it, so they had time.'],
  ring: ['A ring with letters on it. Everybody has tried it on, and it goes over nobody’s knuckle.', 'A ring, with scratches. It says whom to ask for it.'],
  bone: ['A bone, and somebody has written on it. After dinner, I would say.', 'A bone with scratches. The dog looked at me as if it were his.', 'Another written bone. In my family one uses them for soup.', 'Scratches on a bone. Somebody could not wait until there was paper.'],
};
const ANYTHING = ['Something with writing. It is in your box.', 'Writing again, and on something that falls apart if one looks at it. We look at it as little as we can.'];
/** So many of one kind in a week are no longer a single thing to be wrong about. */
const HEAP = 4;
const HEAPS: Partial<Record<Support, string[]>> = {
  potsherd: ['{n} sherds with writing in one week. That is not a potter any more, that is a habit.', 'They lie about in here like nutshells, {n} of them, and every one is scratched.', '{n} broken pots, and somebody could not leave one of them in peace.', '{n} sherds with scratches. If these are signatures, they were very proud of their pots.', 'Sherds with writing, {n} of them. It is a good thing that they did not have paper, we should have found nothing.'],
  tablet: ['{n} of the little clay cushions. They prayed a great deal here, if you ask me.', 'Clay with scratches, {n} pieces. We have run out of cotton wool and use socks.', '{n} pieces of clay with hen tracks. The hen was busy.', '{n} more prayers in clay. Whatever it was that they wanted, they wanted it badly.'],
  stela: ['{n} stones with writing. So many kings, and not one of them could sweep.', '{n} written stones in a week. One stumbles over them.', '{n} stones, and every one of them has something to say. It is like a meeting.', '{n} more stones with writing. We have run out of places to put a tent.'],
  vessel: ['{n} jars with writing round them. A great deal of honey.', 'Writing on pots, {n} of them. One wedding after the other.'],
  wall: ['{n} blocks with letters. He was paid by the letter, that mason.', 'Written blocks, {n} of them. The wall must have been worth reading.'],
  statue: ['{n} pieces of stone people, all written on. I have asked the men not to put them together in fun.', '{n} bits of stone people. How many people that makes I would not like to say.'],
  bone: ['{n} bones with writing. That was a large dinner and a dull one.'],
};
/** That scratches are the same he can see like anybody else. */
const ALIKE = ['{n} of them begin with the same scratches. I have laid them side by side for you.', 'The same scratches at the head of {n} of them. Either there was much to say about it or little else.', 'And {n} begin alike, scratch for scratch. I looked twice.', '{n} of them start in the same way. As if somebody had been told to do it again.'];

/** What lies on the grass, as somebody calls it who cannot read it. */
const CALLED: Partial<Record<Support, readonly [string, string]>> = {
  tablet: ['a lump of clay', 'lumps of clay'], cylinder: ['a clay barrel', 'clay barrels'], potsherd: ['a sherd', 'sherds'], vessel: ['a pot', 'pots'], stela: ['a stone', 'stones'], wall: ['a building stone', 'building stones'], statue: ['a bit of a stone man', 'bits of stone men'],
  seal: ['a bead', 'beads'], bronze: ['a bit of bronze', 'bits of bronze'], lead: ['a bit of lead', 'bits of lead'], coin: ['a coin', 'coins'], ring: ['a ring', 'rings'], bone: ['a bone', 'bones'],
};
const LYING = ['{x} with scratches, lying about for anybody.', 'On the grass lay {x} with scratches.', 'I nearly trod on {x} with scratches.', 'We picked up {x} that somebody had written on.', '{x} with writing. The sheep had been standing there.', 'And there lay {x} with scratches, face up, as if one had only to bend down.'];
const ROCK = ['There is writing on the rock itself. That stays where it is.', 'Somebody has scratched the living rock. A shepherd, they have the time.', 'The rock is written on. I have drawn it, since nobody can carry it.'];
const ROCKS = ['There is writing on the rock itself, in {n} places. That stays where it is.', 'Somebody has scratched the living rock, in {n} places. Shepherds, they have the time.', 'The rock is written on, in {n} places. I have drawn it, since nobody can carry it.', '{n} writings on the rock. One does that if one has no wall at home.'];
/** Not a floor of anybody's: a fire that was made on the finished mound. */
const SHEPHERDS = ['A few stones and a black spot, close under the grass. Shepherds, and they did not stay.', 'Somebody has made a fire on top of all this, and gone on in the morning.'];

/** How many of these pieces begin with the same three signs, as far as one can see them: the largest such lot. */
function alike(t: Table, finds: readonly Find[]): number {
  const by = new Map<string, number>();
  for (const f of finds) {
    const head = t.ruins.signs(f).filter((x) => x.version === 0 && x.line === 0 && x.nth < 3);
    if (head.length < 3 || head.some((x) => x.legible < 0.5)) continue;
    const key = head.map((x) => x.token.sign).join();
    by.set(key, (by.get(key) ?? 0) + 1);
  }
  return Math.max(0, ...by.values());
}

const isGreat = (t: Table, mound: number, l: Layer): boolean => {
  const q = l.quarter < 0 ? undefined : t.mound(mound).at.plan.quarters[l.quarter]!.kind;
  return q === 'palace' || q === 'temple' || q === 'archive' || q === 'wall' || q === 'gate';
};

const Cap = (x: string): string => x.replace(/^./, (c) => c.toUpperCase());
const counted = (line: string, n: number): string => Cap((n === 2 ? line.replace(/\ball (?=of them|emptied)/, 'both ') : line).replace('{n}', words(n)));
/** "Another grave" is not the first one. */
const TAKES_UP = /^(?:More|Another|\{n\} more)\b|^[A-Z][a-z ]* again\b/;

/** "Five and a half metres". */
function metres(x: number): string {
  const n = Math.round(2 * x) / 2, whole = Math.floor(n);
  return n === whole ? `${words(whole)} ${whole === 1 ? 'metre' : 'metres'}` : whole === 0 ? 'half a metre' : `${words(whole)} and a half metres`;
}

/** "Two sherds and a stone", or "seven things" where it would become a list. */
function heapOf(supports: readonly Support[]): string {
  const by = new Map<Support, number>();
  for (const x of supports) by.set(x, (by.get(x) ?? 0) + 1);
  const parts = [...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => (n === 1 ? (CALLED[k]?.[0] ?? 'something') : CALLED[k] ? `${words(n)} ${CALLED[k][1]}` : undefined));
  return parts.length > 3 || parts.includes(undefined) ? `${words(supports.length)} things` : parts.length < 2 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

export function foremanSays(t: Table, s: State, team: TeamState, r: TeamReport): string {
  /** When he said something last, by the number of things he has said since the first morning. */
  const last = (line: string): number => s.sayings.get(line) ?? -1;
  const note = (...lines: string[]): void => {
    s.sayings = new Map(s.sayings);
    const n = (s.sayings.get('') ?? 0) + 1;
    s.sayings.set('', n);
    for (const line of lines) s.sayings.set(line, n);
  };
  /** Of a list what he has not said yet, and when he has said all of it, what he has not said for longest. He begins anywhere. */
  const say = (list: readonly string[], key: string): string => {
    const from = t.rng.fork('foreman', key).int(list.length);
    const begun = list.some((l) => last(l) >= 0);
    const line = list.map((_, i) => list[(from + i) % list.length]!).filter((l) => begun || !TAKES_UP.test(l)).reduce((a, b) => (last(b) < last(a) ? b : a));
    note(line);
    return line;
  };
  if (team.how === 'walk') {
    if (!r.done) return say(ROAD, 'road');
    const supports = r.pieces.map((p) => t.ruins.find(s.pieces[p]!.find)!.support);
    const loose = supports.filter((x) => x !== 'rock'), rocks = supports.length - loose.length;
    // What lies deeper than the turf was under the earth when they first came here.
    const washed = r.pieces.some((p) => s.pieces[p]!.depth >= ON_THE_SURFACE);
    return [
      say(t.mound(team.mound).at.state === 'in-forest' ? [...FOREST, ...WALKED] : WALKED, 'walked'),
      ...(loose.length > 0 ? [Cap(say(LYING, 'lying').replace('{x}', heapOf(loose)))] : []),
      ...(washed ? [say(WASHED, 'washed')] : []),
      ...(rocks === 1 ? [say(ROCK, 'rock')] : rocks > 1 ? [counted(say(ROCKS, 'rocks'), rocks)] : []),
    ].join(' ');
  }
  if (r.contexts.length === 0) return team.clearing > 0 || r.to === undefined ? say(team.road > 0 || team.clearing <= 0 ? ROAD : CLEARING_, 'road') : say(NOTHING, 'nothing');
  const written = r.pieces.map((p) => t.ruins.find(s.pieces[p]!.find)!);
  const layers = r.contexts.map((c) => layerAt(t, s.contexts[c]!));
  // He says it once of a room, and before anything else.
  const low = r.contexts.filter((c) => !s.benches.includes(c) && thingsIn(t, s, s.contexts[c]!).some((x) => x.thing === 'seat'));
  s.benches = [...s.benches, ...low];
  const benches = low.length > 0 ? `${say(BENCHES, 'benches')} ` : '';
  // What he talks about is what was most of the week, but writing, fire and the dead come first.
  if (written.length > 0) {
    const lots = Object.entries(HEAPS).map(([support, lines]) => ({ support, lines, of: written.filter((f) => f.support === support) }));
    const heap = lots.reduce((a, b) => (b.of.length > a.of.length ? b : a));
    if (heap.of.length < HEAP) return benches + say(WRITTEN[written[0]!.support] ?? ANYTHING, `written ${written[0]!.support}`);
    const k = alike(t, heap.of);
    return `${benches}${counted(say(heap.lines, `heap ${heap.support}`), heap.of.length)}${k > 2 && k < heap.of.length ? ` ${counted(say(ALIKE, 'alike'), k)}` : ''}`;
  }
  if (benches !== '') return benches.trim();
  /** What he has in his hand: of the things that came up this week, one of which he has said nothing yet. `only` looks for one kind. */
  const held = (only?: string): string | undefined => {
    let best: { line: string; count: number; at: string } | undefined;
    r.contexts.forEach((c, i) => {
      for (const x of thingsIn(t, s, s.contexts[c]!)) {
        const at = `#${c}/${x.thing}/${x.state}`;
        const lines = layers[i]!.soil === 'topsoil' ? (x.thing === 'hearth' ? SHEPHERDS : undefined) : THINGS[`${x.thing}/${x.state}`]?.[x.count === 1 ? 0 : 1];
        if (!lines || s.sayings.has(at) || (only !== undefined && x.thing !== only)) continue;
        const from = t.rng.fork('foreman', at).int(lines.length);
        const line = lines.map((_, k) => lines[(from + k) % lines.length]!).find((l) => last(l) < 0);
        if (line !== undefined && (!best || t.rng.fork('hand', c, x.thing).chance(0.5))) best = { line, count: x.count, at };
      }
    });
    if (!best) return undefined;
    note(best.line, best.at);
    return counted(best.line, best.count);
  };
  const dead = held('corpse');
  if (dead) return dead;
  const chance = (what: string, p: number): boolean => t.rng.fork('foreman', what, s.year, s.week, team.team).chance(p);
  if (r.done && layers.at(-1)!.soil === 'virgin soil') {
    const k = s.contexts.filter((c) => c.mound === team.mound && c.square === r.square).length - 1;
    return k >= 3 && r.to! >= 1 && chance('count', 0.35) ? Cap(say(THROUGH, 'through').replace('{k}', words(k)).replace('{m}', metres(r.to!)).replace(/(?<=\. )[a-z]/, (c) => c.toUpperCase())) : say(GROUND, 'ground');
  }
  const arrows = layers.some((l) => l.ash > 0.25 && l.things.some((x) => x.thing === 'arrow'));
  // Of arrows he does not like to speak every week, and there are other things in the ash.
  const lately = Math.max(...FIRE_AND_ARROWS.map(last)) > (s.sayings.get('') ?? 0) - 12;
  if (arrows && !(lately && chance('arrows', 0.6))) return say(FIRE_AND_ARROWS, 'arrows');
  if (layers.some((l) => l.ash > 0.25)) return (chance('in the ash', 0.5) ? held() : undefined) ?? say(BURNT, 'burnt');
  const thick = layers.reduce((a, b) => (b.bottom - b.top > a.bottom - a.top ? b : a));
  const kind = thick.quarter < 0 ? undefined : t.mound(team.mound).at.plan.quarters[thick.quarter]!.kind;
  if (kind === 'cemetery') return say(GRAVES, 'graves');
  if (thick.soil === 'river silt') return say(SILT, 'silt');
  if (thick.soil === 'sea sand') return say(SEA, 'sea');
  if (thick.soil === 'blown sand') return say(SAND, 'sand');
  if (thick.soil === 'slope wash') return say(WASH, 'wash');
  if (thick.soil === 'volcanic ash') return say(ASHFALL, 'ashfall');
  // Which way great walls go on he knows only where the whole square is open.
  const goes = isGreat(t, team.mound, thick) && team.how === 'square' && r.to! >= thick.bottom - 1e-6 ? goesOn(t, team.mound, team.square, thick) : [];
  const further = goes.length > 0 ? ` ${goes.length === 1 && chance('wall', 0.4) ? `The wall runs on to the ${goes[0]}.` : `It goes on to the ${goes.length === 1 ? goes[0] : `${goes.slice(0, -1).join(', ')} and ${goes.at(-1)}`}.`}` : '';
  const hand = chance('hand', 0.6) ? held() : undefined;
  if (hand) return hand + further.replace(' It goes on', ' The big walls go on').replace(' The wall runs on', ' The big walls go on');
  if (r.done) return say(GOAL, 'goal') + further.replace(' It goes on', ' The big walls go on').replace(' The wall runs on', ' The big walls go on');
  if (kind === 'dump') return say(RUBBISH, 'rubbish');
  if (thick.soil === 'fallen walls' || thick.soil === 'rubble') return say(FALLEN, 'fallen');
  if (isGreat(t, team.mound, thick)) return say(GREAT, 'great') + further;
  if (thick.floors >= 6 && r.to! >= thick.bottom - 1e-6 && chance('floors', 0.4)) return Cap(say(COUNTED, 'counted').replace('{f}', words(thick.floors)));
  if (thick.floors > 0) return say(FLOORS, 'floors');
  return say(NOTHING, 'nothing');
}
