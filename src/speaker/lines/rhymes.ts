/**
 * What is only said and means nothing any more: what children say while they wash their hands, how a herd is counted through a
 * gate, what the door is told at night. They give away words without a thought, but this is another matter: a grown person who
 * says a childhood rhyme aloud to somebody with a notebook. What it really is they do not know, and what they believe is here.
 */
import type { ConceptId } from '../../history/types.ts';
import type { Use } from '../rhymes.ts';
import { brusque, Cap, cheerful, dry, formal, gentle, he, He, him, many, sly, type Say, type Shelf, type X } from '../talk.ts';
import type { Relic } from '../types.ts';

/** The rhyme, for whoever has to put it into a line. */
export interface Rime {
  which: Relic;
  use: Use;
  /** How many lines it has, and how many beats. */
  n: number;
  beats: number;
  /** A line, as it is said. What a scene asks for here has been heard in it. */
  l(k: number): string;
  /** One beat by itself. */
  beat(k: number): string;
  /** As much of the phrase as one hears through a door. */
  readonly some: string;
  /** How often it has been said slowly already. */
  asked: number;
  /** What is counted through the gate here. */
  beast?: ConceptId;
}

/** A living word that is heard in it. */
export interface Heard {
  it: string;
  en: string;
  a: string;
}

type Of<A extends unknown[] = []> = (x: X, r: Rime, ...a: A) => Say | false | undefined | null | 0;

/** What is told of it afterwards: what they think it is. */
export const SAYS: Record<Use, string> = {
  washing: 'What one says while one washes one’s hands. It is as long as the washing has to be.',
  hiding: 'What one says with one’s face to the wall while the others hide.',
  choosing: 'What one says to find out who has to go.',
  skipping: 'What one jumps to.',
  herd: 'How a herd is counted through the gate. They are numbers, and good for nothing else.',
  stitches: 'How stitches are counted. They are numbers, and good for nothing else.',
  sacks: 'How sacks are counted from the cart. They are numbers, and good for nothing else.',
  locking: 'What one says when the door is locked. It means good night.',
  leaving: 'What one says to somebody who goes out into the dark. It means good night.',
  lamp: 'What one says when the lamp is put out. It means good night.',
};

// -- How it comes up ---------------------------------------------------------------------------------------------------------

export const COMES: Record<Use, Shelf<Of>> = {
  washing: [
    (_, r) => ['~ There is soot on your hands from the stove, and a basin on the chair. While you wash, something is said behind you, quite fast.', `${r.l(0)}. ${r.l(1)}.`, '> What was that?', 'That was for the hands. You stopped too early. It is as long as the washing has to be.'],
    (_, r) => [`Somebody always stood behind us when we washed, until we had said it. ${r.l(0)}. ${r.l(1)}. And so on. It is as long as the washing has to be.`, '> And what is it?', 'It is for washing.'],
    (x, r) => x.sib && [`${Cap(x.my(x.sib))} and I had one basin. One washed and the other said it, because one cannot rub and talk. ${r.l(0)}. ${r.l(1)}. ${He(x.sib)} said it so fast that I was never clean behind the thumb.`, 'It goes on. It is as long as the washing has to be.'],
    (x, r) => ['~ In the next room water runs, and then it does not.', `That was not long enough. One has to say this: ${r.l(0)}. ${r.l(1)}. And on like that. ${x.young.called} says that at school they count to twenty.`],
    dry((_, r) => [`The nurse has hung up a picture of how one washes one’s hands. There are six hands on it. We had this: ${r.l(0)}. ${r.l(1)}. When one is through with it they are clean.`, '> And what does it mean?', 'That one has hands.']),
  ],
  hiding: [
    (x, r) => [`Whoever had to look for the others stood with ${x.f ? 'her' : 'his'} face to the barn and said it. ${r.l(0)}. ${r.l(1)}. And so on, to the end. Then one could turn round. It is as long as it takes to hide.`, '> Did you not count?', 'One counts things. This was only so that it took time.'],
    (x, r) => x.lost && `${Cap(x.my(x.lost))} always hid behind the woodpile. All of us knew it. One said the thing to the end all the same, ${r.l(0)}, ${r.l(1)}, and so on, and then one looked everywhere else first.`,
    (_, r) => ['> What did you play?', `Hiding. The others ran, and one stood at the well with one’s eyes shut and said ${r.l(0)}. ${r.l(1)}. And on like that.`, '> And what does it mean?', 'It means that one is not looking.'],
    sly((_, r) => `There is a thing that one said with one’s face to the wall while the others ran. ${r.l(0)}. ${r.l(1)}. It has a place where one can leave something out, and nobody notices. They never found out why I was so good at it.`),
  ],
  choosing: [
    (_, r) => [`If somebody had to go to the well in the dark we stood in a ring, and one went round with the finger. ${r.l(0)}. ${r.l(1)}. It goes on for a while, and whoever it stops at has to go.`, 'It always stopped at the smallest. I found out much later that it depends on where one begins.'],
    (x, r) => [`~ There is one dumpling left in the bowl. A finger goes from you to ${x.f ? 'her' : 'his'} own chest and back, a step for every syllable.`, `${r.l(0)}. ${r.l(1)}.`, '> Then it is yours.', 'It goes on. But if it goes on it is yours.'],
    (x, r) => x.sib && `Who had to begin, that was settled like this: ${r.l(0)}. ${r.l(1)}. And so on. ${Cap(x.my(x.sib))} could see beforehand where it would stop, and changed places. We thought that ${he(x.sib)} was lucky.`,
    brusque((_, r) => ['> Who begins tonight, you or I?', `${r.l(0)}. ${r.l(1)}.`, '> What is that?', 'You.']),
  ],
  skipping: [
    (x, r) => `We had a rope, from the ${x.land.sea ? 'boat' : 'well'}. Two turned it and one jumped, and everybody said it: ${r.l(0)}. ${r.l(1)}. And on like that, and faster. Whoever got to the end was sick.`,
    (_, r) => ['~ Under the table a heel has begun to beat time.', `${r.l(0)}. ${r.l(1)}.`, '> What is that?', 'We jumped to it. The knees still know it. I could do it now. Once.'],
    (x, r) => x.land.wet && ['~ It drips into the pot under the leak, quite evenly. After a while something is said to it.', `${r.l(0)}. ${r.l(1)}.`, '> Is that a song?', 'No. One jumped to it. It has no tune, it only has legs.'],
    (_, r) => `The bigger ones had the rope, and we had to turn it. ${r.l(0)}. ${r.l(1)}. And so on. I must have said that more often than my own name, and I have jumped to it perhaps four times.`,
  ],
  herd: [
    (_, r) => r.beast && [`~ Outside the ${many(r.beast)} are let in for the night. One hears the gate, and in here somebody’s lips are moving.`, `${r.l(0)}.`, '> Those are not the numbers that you gave me.', `No. Those are for money. These are for ${many(r.beast)}.`],
    (x, r) => r.beast && x.has('two') && `${x.gramps ? 'My grandfather' : 'My father'} counted the ${many(r.beast)} differently. ${r.l(0)}. That is not how we count. That is only for ${many(r.beast)}. If you take the other numbers, he said, one of them dies.`,
    (x, r) => r.beast && ['> How many are there, outside?', `~ ${x.She} looks through the window, and ${x.hers} chin moves a little for each of them.`, `${r.l(0)}.`, '> And in the ordinary numbers?', 'Then I should have to begin again.'],
  ],
  stitches: [
    (_, r) => ['~ The needles have stopped. The lips go on a little longer.', '> What are you counting?', 'Stitches.', '> Could you do it aloud?', `${r.l(0)}.`, 'That is only for wool. If you bought eggs with it you would not get any.'],
    (_, r) => `My mother had other numbers for the wool. ${r.l(0)}. Everything else she counted as one counts. I believed for a long time that this was what the stitches were called.`,
    (x, r) => [`~ ${x.She} has a sock in ${x.hers} hands and holds it up against the lamp.`, `${r.l(0)}. There. One has run away.`, '> Were those numbers?', 'For stitches. Not for people.'],
  ],
  sacks: [
    (_, r) => `When the cart came from the mill one of us stood beside it and said what went into the house. ${r.l(0)}. And on like that. The man from the mill could not do it. He had to use his fingers.`,
    (_, r) => ['~ Wood is being stacked beside the stove, and at every piece something is said.', `${r.l(0)}.`, '> Are those numbers?', 'For sacks. And for wood, if nobody is listening.'],
  ],
  locking: [
    (_, r) => ['~ The key is turned behind you, and then the bolt goes across. After that something is said, quite low, and to the door.', `${r.some}.`, '~ There is more of it, but there is a door in between.'],
    (_, r) => ['~ You have forgotten your gloves, and go back. It is locked already. On the other side somebody says something that is not meant for you.', `${r.some}.`],
  ],
  leaving: [
    (_, r) => ['~ It is dark outside. When you are at the gate something is called after you.', `${r.some}.`, '> What?', 'Nothing. That is what one says.'],
    (_, r) => [`Take the lamp. ${r.some}.`, '> Pardon?', 'If somebody goes out into the dark one says that. It is not for you. It is for the dark.'],
  ],
  lamp: [
    (_, r) => ['~ The lamp is put out before you have found the second shoe. In the dark something is said.', `${r.some}.`, '> Did you say something?', 'To the lamp.'],
    (_, r) => ['~ The wick is turned down. While it goes out there is time for a few words.', `${r.some}.`, '~ Then one cannot see anything, and the rest of it is lost under a chair that you walk into.'],
  ],
};

// -- Asked for ---------------------------------------------------------------------------------------------------------------

/** What the visitor says, the first time, the second, the third. Visitors may repeat themselves. */
export const ASKS: Record<Use, (r: Rime) => readonly string[]> = {
  washing: () => ['> The thing for the hands. Could I hear it again, slowly?', '> Could you say once more what one says while washing?', '> The one at the basin.'],
  hiding: () => ['> What one said with one’s face to the wall. Could I hear it again, slowly?', '> The one for hiding. Could you say it once more?', '> The thing at the wall.'],
  choosing: () => ['> The one for who has to go. Could I hear it again, slowly?', '> Could you go round with the finger once more?', '> The one with the finger.'],
  skipping: () => ['> What you jumped to. Could I hear it again, slowly?', '> The one for the rope. Could you say it once more?', '> The one for the knees.'],
  herd: (r) => [`> How the ${r.beast ? many(r.beast) : 'beasts'} are counted. Could I hear it again, slowly?`, '> The numbers for the gate. Could you say them once more?'],
  stitches: () => ['> The numbers for the wool. Could I hear them again, slowly?', '> How do you count stitches?'],
  sacks: () => ['> The numbers for the sacks. Could I hear them again, slowly?', '> How were the sacks counted?'],
  locking: () => ['> What is it that you say to the door?', '> Could you say again what one says when one locks up?'],
  leaving: () => ['> What is it that you call after me?', '> Could you say again what one says to somebody who goes?'],
  lamp: () => ['> What is it that you say to the lamp?', '> Could you say again what one says when it is put out?'],
};

/** What they say to that. */
export const SLOWLY: Record<Relic, Shelf<Of>> = {
  row: [
    ['Now?', '> If you like.', 'It does not go slowly. It was not made for it.'],
    (x) => ['That is for children.', '> I know.', 'And you are going to write it down.', '> Yes.', `~ ${x.She} looks whether the door is shut.`],
    (x) => x.kids.length > 0 && 'My own never wanted to hear it. One does not know beforehand what one will be visited for.',
    (x) => `~ ${x.She} puts down what ${x.she} has in ${x.hers} hands, and does not know where to look.`,
    (_, r) => r.asked > 0 && ['You have it already.', '> I should like to compare.', 'With what?'],
    (_, r) => r.asked > 0 && ['Did you practise it?', '> A little.', 'Then you begin.', '~ You begin. After the fourth syllable you are overtaken.'],
    (_, r) => r.asked === 1 && 'You are the first person who has asked for it twice.',
    (_, r) => r.asked > 1 && '~ It has begun before you have sat down.',
    (_, r) => r.asked > 1 && ['Again?', '> Again.', 'In summer I said it to the wall, so as not to be out of practice.'],
    dry((_, r) => r.asked === 0 && 'You come all that way, and then you want that.'),
    dry((_, r) => r.asked > 0 && 'If I had known that I should have to do it every winter I would have learnt a shorter one.'),
    gentle((_, r) => r.asked === 0 && 'You must not laugh. No, you may. We laughed.'),
    brusque((_, r) => r.asked === 0 && 'Once.'),
    brusque((_, r) => r.asked === 1 && 'I said once.'),
    formal((_, r) => r.asked === 0 && ['I do not think that it will be of any use to you. It is not our language. It is not anything.', '> Please.', 'As you wish.']),
    cheerful((x, r) => r.asked === 0 && ['Wait. For that I have to stand up.', `~ ${x.She} stands up, takes hold of the table, and begins.`]),
    sly((_, r) => r.asked === 0 && ['What do I get for it?', '> What do you want?', 'That you say it with me. I want to see your face.']),
  ],
  count: [
    ['There is nothing here to count.', '> Then count me.', 'You are only one. That is soon done.'],
    (_, r) => r.beast && `Without the ${many(r.beast)} it is difficult. One has to see something go past.`,
    (_, r) => r.asked > 0 && ['They are the same as last time.', '> I should like to be sure.', 'So did the dealer.'],
    (_, r) => r.asked > 0 && '~ A handful of beans is put on the table, and they are pushed over the edge into the bowl, one after the other.',
    (x) => `~ ${x.She} looks for something to do it with, and takes the buttons.`,
    dry('For that you will want a new page. It is a short one.'),
    brusque('Watch the fingers. I am not going to do it four times.'),
    gentle('Come here to the window, then I can show you where the gate was.'),
  ],
  door: [
    ['One does not say that in the middle of the evening.', '> Could you make an exception?', 'Then somebody has to go to the door.', '~ You go to the door, and stand there.'],
    ['Do I say something?', '> Yes. Every evening.', 'Then you know it already.'],
    (_, r) => r.asked > 0 && 'It has not got any longer.',
    (_, r) => r.asked > 0 && ['> I still have not got all of it.', 'I have not either.'],
    (x) => `~ ${x.She} has to think. ${x.She} gets up, goes to where ${x.she} says it, and then it comes.`,
    dry('It is not worth a pencil.'),
    formal('It is nothing. It belongs to the house, like the step.'),
    gentle('That is only for the night. But if you want it by day.'),
  ],
};

/** Between two lines. */
export const BETWEEN: Record<Relic, Shelf<Of>> = {
  row: [
    '~ The pencil has got as far as the second one. The mouth stays open, so as not to lose the place.',
    'Slowly it is worse.',
    'Here one drew breath.',
    ['> Was that one word or two?', 'It is not words.'],
    '~ It is said to the table, not to you.',
    'Do not look at me while I do it.',
    ['Wait. If I stop I have to go back.', '~ The beginning is gone over once more under the breath, at the old speed, until the place comes.'],
    ['> Could you do that one again?', '~ It comes again, and it is the same to the breath.'],
    '~ Somebody goes past outside. It is not continued until the steps are gone.',
    'That one I never liked. It has corners.',
    (x) => x.sib && `Here ${x.sib.called} always said something else, on purpose. I still hear ${him(x.sib)} do it.`,
    'You write that as if it were something.',
    '~ One hand beats time on the knee. Nobody has told it to.',
    (x) => `~ ${x.young.called} stands in the door, listens to a line of it, looks at you, and goes away again.`,
    'That one is pretty, as long as one does not listen.',
    ['> Is it always the same?', 'If it were not always the same one would have to think.'],
    '~ The voice has gone up. It is the voice of somebody who can just see over the edge of the table.',
    'Here the smaller ones only moved their lips.',
    ['> Do you know that you are nodding?', 'I am not nodding.', '~ It is nodded.'],
    (_, r) => r.use === 'washing' && '~ The hands have begun to wash each other, dry, above the tablecloth.',
    (_, r) => r.use === 'washing' && 'Here one came to the thumbs.',
    (_, r) => r.use === 'washing' && 'By now the water was cold.',
    (x, r) => r.use === 'hiding' && `~ ${x.Hers} eyes are shut. They were shut at the first line.`,
    (_, r) => r.use === 'hiding' && 'Here one heard the last of them run.',
    (_, r) => r.use === 'hiding' && 'Until here one had to be honest.',
    (_, r) => r.use === 'choosing' && '~ The finger goes round, from you to the stove to the lamp and back.',
    (_, r) => r.use === 'choosing' && 'Whoever was quick could see by now who it was going to be, and began to cry.',
    (_, r) => r.use === 'skipping' && 'Here one had to come down on both feet.',
    (_, r) => r.use === 'skipping' && '~ At the end of the line a foot leaves the floor.',
    (_, r) => r.use === 'skipping' && 'From here on the rope went faster.',
  ],
  count: [
    (x, r) => r.beast && x.has('three', 'egg') && r.beats > 4 && [`> So ${r.beat(2)} is three?`, `Three ${many(r.beast)}.`, '> And three eggs?', `Three eggs are ${x.w('three')}. Eggs do not walk.`],
    '~ With each of them a finger goes down, the small one first.',
    ['> Why not the ordinary ones?', 'With the ordinary ones one counts what one sells.'],
    'The teacher asked me on the first day how far I could count, and I gave him these. I stood in the corner for it.',
    (x, r) => r.beats > 4 && ['> Could you say the fourth again?', `~ To get there ${x.she} has to begin at the front.`, `${r.beat(3)}.`],
    ['> Are they words?', 'They are numbers. You cannot do anything else with them.'],
    (_, r) => r.beats > 4 && [`> Is ${r.beat(4)} five?`, '~ A whole hand is held up.'],
  ],
  door: [
    ['> Where does the one stop and the next begin?', 'It does not stop. It is one breath.'],
    (_, r) => r.use === 'locking' && ['> A little slower?', 'Then the door is open for too long.'],
    (_, r) => r.use === 'leaving' && ['> A little slower?', 'Then you catch cold.'],
    (_, r) => r.use === 'lamp' && ['> A little slower?', 'Then it is light for too long.'],
    '~ You ask for it a word at a time. It does not come a word at a time.',
    ['> Is that how your mother said it?', 'My mother said it through her nose. She always had a cold.'],
  ],
};

/** A living word stands in the row. */
export const INSIDE: Shelf<Of<[w: Heard]>> = [
  (_x, _r, w) => `There is ${w.a} in it. ${w.it}. Nobody knows what for.`,
  (_x, _r, w) => `${w.it}, that is ${w.en}. As children we waited for that place, because there one understood something.`,
  (_x, _r, w) => [`> That was ${w.it}. ${Cap(w.en)}?`, 'Yes. It comes, and then it does not matter any more.'],
  (_x, _r, w) => `At ${w.it} one was allowed to shout. ${Cap(w.en)}. It has nothing to do with anything.`,
  (_x, _r, w) => `Now comes ${w.a}, ${w.it}. We always thought that it would turn out later what about it. It did not.`,
  (_x, _r, w) => `${w.it}. ${Cap(w.en)}. And then it is over with the sense again.`,
  (_x, _r, w) => [`> Why ${w.a}?`, `~ This has not been asked before.`, `Why not. ${Cap(w.a)}, ${w.it}. It has to be somewhere.`],
];

/** One line does not come. */
export const GAP: Shelf<Of> = [
  ['~ It stops. The lips go on for a little without a sound.', 'There is one in between. It is gone.', '> It does not matter.', 'It does. Leave room for it.'],
  (x) => ['No. There was one before that.', `~ ${x.She} begins at the top again, under ${x.hers} breath, and comes to the same hole.`, 'It will come when I am not looking for it.'],
  (x) => [`~ ${x.She} says it as far as this, and then once more as far as this, as one goes back for something and stands in the room and does not know what it was.`, 'One is missing. Go on. Write down that one is missing.'],
];

/** It has come back. */
export const FOUND_LINE: Shelf<Of> = [
  'Now comes the one that was gone. It came back by itself, on a Tuesday, when I was peeling something.',
  (x) => `~ This time it goes through. Where the hole was ${x.she} looks up at you, and goes on.`,
  ['Have you still got the room that you left?', '> Yes.', 'Then write.'],
];

/** When it has been said. */
export const AFTER: Record<Relic, Shelf<Of>> = {
  row: [
    'That is all. It has no end. One only stops.',
    ['> What does it mean?', 'Nothing. I asked that too, when I was small. They said: that is how it goes.'],
    'As a child I thought that it meant something, and that they would tell me when I was big.',
    (_, r) => r.asked === 0 && 'I had not had that in my mouth for a lifetime. It lay there like a spoon in a drawer.',
    'There is nobody now who could tell me whether that was right.',
    '~ Then it is quiet, and both of you look at what is on the page. It does not look like much.',
    (x) => x.kids.length > 0 && 'I said it to my own when they were small. They told me that there was a better one on the radio.',
    ['> Who taught it to you?', 'Nobody. The bigger ones could do it, and then one was one of the bigger ones.'],
    ['> Who made it up?', 'Children. Who else has time?'],
    'Nobody ever listened to that. One says it while one is doing something else.',
    (x) => [`~ In the next room somebody tries the first line of it, and laughs.`, `That is ${x.young.called}. Now ${he(x.young)} has the beginning. The rest ${he(x.young)} can make up.`],
    (_, r) => r.use === 'washing' && 'So. Now they are clean, and have not been wet.',
    (x, r) => r.use === 'hiding' && [`~ ${x.She} opens ${x.hers} eyes.`, 'And now I should have to look for you.'],
    (_, r) => r.use === 'choosing' && ['~ The finger stops at the stove.', 'Then it is the stove that has to go.'],
    (_, r) => r.use === 'skipping' && 'And whoever was still standing then had the next turn as well. I should like to see that now.',
    dry('So. Now it stands in a book. It will be surprised.'),
    dry(['> Thank you.', 'For that? You are welcome to it.']),
    sly('If anybody asks you, you have it from a wise old person.'),
    gentle((x) => [`${x.ma.called} could do it with three of us at once, one at each end of her and one in the basin.`]),
    brusque('And if you say that to somebody in the village, I never said it.'),
    formal('You will write beside it that it is for children. I should not like it to be misunderstood.'),
    cheerful([`~ It is said once more, quite fast, for nobody, because it is so well oiled now.`]),
  ],
  count: [
    'With these one cannot be cheated. Nobody else has them.',
    ['> Did others count like that?', 'The dealers did not. They stood beside it, and waited until we had finished praying.'],
    (x) => x.pa.died > x.me.born + 9 && 'My father did it with one hand on the gate. I always want to hold on to something when I say it.',
    (_, r) => ['> And how does it go on?', `After ${r.beat(r.beats - 1)} one puts a stone in one’s pocket and begins again.`],
    (_, r) => r.beast && `So many numbers, only for ${many(r.beast)}.`,
    (x) => x.kids.length > 0 && 'My children learnt the others. These ones they did not need. They wanted to go to the town, and there it goes by the ordinary ones.',
    dry('That was all of them. If there were more one was rich, and rich people have somebody who counts.'),
    gentle('When I cannot sleep I use these. It is no good. I always see the gate, and then I want to know whether it is shut.'),
  ],
  door: [
    ['> What does it mean?', 'Good night.', '> All of it?', 'One does not say it to half.'],
    'If my mother had forgotten it one of us said it. Somebody had to. Nobody knew what happened otherwise.',
    (x) => x.mate && x.mate.died > 0 && 'Since I am alone I say it more quietly. It is the same door.',
    ['> Did everybody say it?', 'One heard it from house to house in the evening, one after the other, like shutters.'],
    (_, r) => r.use === 'locking' && 'The priest asked me once whether it was a prayer. I said that it was against the draught.',
    (_, r) => r.use === 'leaving' && ['> And if nobody goes out?', 'Then one does not say it. That is why it is still like new.'],
    (_, r) => r.use === 'lamp' && 'With the electric light it is too long. It is dark at once, and one stands there and is still talking.',
    dry(['> And does it help?', `So far there has always been a morning.`]),
  ],
};

/** A word in the phrase that one can still understand. */
export const PLAIN: Shelf<Of<[w: Heard]>> = [
  (_x, _r, w) => [`> Is that ${w.it} in there? ${Cap(w.en)}?`, 'That one can hear. The rest only goes along with it.'],
  (_x, _r, w) => `There is ${w.it} in it. ${Cap(w.en)}. I have never thought about it until now. One does not listen to what one says to a door.`,
];

/** A name in it that nobody knows any more. */
export const WHO: Shelf<Of<[name: string]>> = [
  (_x, _r, n) => [`> And ${n}? What is that?`, 'That is only said.'],
  (_x, _r, n) => [`> And who is ${n}?`, '~ This is thought about for some time.', 'Nobody from here.'],
];
