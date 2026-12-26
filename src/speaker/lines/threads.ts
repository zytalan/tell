/**
 * What this person has to tell. A thread is told in steps, one of them on an evening and the next in another winter, so that
 * what was said comes back. Not everybody has every thread; whom it is about, and when it was, is taken from the life.
 */
import { clause } from './sentences.ts';
import type { ConceptId } from '../../history/types.ts';
import type { Soul } from '../life.ts';
import { Cap, He, he, him, his, many, mark, nameOf, number, type Remark, type Say, type X } from '../talk.ts';

export interface Thread {
  id: string;
  /** For what leads to it, and where it leads. */
  about: readonly string[];
  /** How many people in a hundred have this to tell. */
  odds?: number;
  /** How many evenings one has to have come before this is told. */
  after?: number;
  /** Only one thread of a group is told by one person. */
  group?: string;
  steps: readonly (Say | Remark)[];
}

/** How somebody died, as one says it here. */
export function went(x: X, s: Soul): string {
  switch (s.how) {
    case 'fever':
      return 'had the fever';
    case 'water':
      return x.land.sea ? 'stayed out at sea' : 'was in the water for two days before somebody found ' + him(s);
    case 'fall':
      return x.chance('fall/' + s.key, 0.5) ? 'fell off a roof' : 'fell off a cart that was standing still';
    case 'cough':
      return 'coughed until ' + he(s) + ' had finished';
    case 'cold':
      return 'sat down in the snow on the way home from a wedding';
    case 'birth':
      return 'died having a child';
    case 'snake':
      return 'put ' + his(s) + ' hand where a snake was';
    case 'heart':
      return 'fell over at table, and we thought that ' + he(s) + ' was joking';
    case 'fire':
      return 'went back into the house for something';
    case 'age':
      return x.chance('age/' + s.key, 0.5) ? 'went to sleep' : 'was simply finished';
  }
}
const years = (n: number): string => (n === 1 ? 'one year' : `${number(n)} years`);
const beast = (x: X): ConceptId | undefined => x.beasts.find((c) => c !== 'hen' && c !== 'goose');
/** The others who spoke it and of whom nothing else is told, for the houses at night. */
const others = (x: X): Soul[] => x.me.souls.filter((s) => s.role === 'neighbour' && s.died > x.me.born + 6);
const name = (s: Soul): string => mark('', s.name);

export const THREADS: readonly Thread[] = [
  // -- The visitor with the pencil ----------------------------------------------------------------------------------------------
  {
    id: 'pencil',
    about: ['visitor', 'child', 'words', 'things'],
    steps: [
      (x) => `When I was ${x.at(x.me.visit.year)} somebody came with a pencil. It was yellow and had teeth marks at the end. I do not remember the face. I remember that somebody could own a pencil and bite it.`,
      (x) =>
        x.me.visit.kept
          ? ['The one with the pencil, back then. You said that there is a book of it.', '> There is a notebook. From that year.', 'And it is still there?', '> Yes.', 'Is it dry where they keep it?', '> Yes.', 'Good.']
          : x.land.river || x.land.sea
            ? 'I told you about the pencil. He was here three weeks and wrote everything down. Then he went over the water with the book in his coat, and the boat did what it does there, and the book was in the water. He sat on the bank and wept. We children were very interested.'
            : `I told you about the pencil. He was here three weeks and wrote everything down, and on the last morning he put the book on the wall while he tied his shoes. ${beast(x) ? `The ${nameOf(beast(x)!)} had eaten as far as the middle when he looked up.` : 'It rained as it had not rained all year.'} He wept. We children were very interested.`,
      (x) => {
        const who = x.sib ?? x.gone ?? x.soul('friend');
        const b = beast(x);
        return !x.me.visit.kept && who && b
          ? `It is as well about that book. ${Cap(x.my(who))} had told him a few things that were not so. That a priest is called ${mark(b, x.own.form(b))}, for one. That is a ${nameOf(b)}. He thanked ${him(who)} and wrote it down, and ${he(who)} got a sweet for it.`
          : x.me.visit.kept
            ? ['My mother had told the one with the pencil everything, for a whole week, while she was doing the washing. Afterwards she said that she had never been listened to for so long.', 'My father said: and what did it cost?']
            : false;
      },
    ],
  },

  // -- School ----------------------------------------------------------------------------------------------------------------------
  {
    id: 'board',
    about: ['school', 'other', 'child', 'words'],
    steps: [
      (x) => `In school there was a board on a string. Whoever spoke ours had it round the neck, and could only get rid of it when he caught somebody else. Whoever had it on Saturday was beaten. ${x.soul('friend') ? x.soul('friend')!.called : 'There was one who'} always took it on Friday. ${x.soul('friend') ? He(x.soul('friend')!) : 'He'} said that ${x.soul('friend') ? he(x.soul('friend')!) : 'he'} was used to it.`,
      (x) => beast(x) && `You remember the board from the school. I had it once, and I went behind the house and talked to the ${nameOf(beast(x)!)} until she answered. Then I hung it on her. The teacher stood there for a long time. It was according to the rule.`,
      'The teacher is dead too, the one with the board. I went to the burial. I was the only one from the class. At the grave I said something, and everybody looked at the ground, and nobody asked me what it meant.',
    ],
  },
  {
    id: 'papers',
    about: ['school', 'names', 'town'],
    odds: 75,
    steps: [
      (x) => `On the papers I am called something else. The teacher wrote it in on the first day. He said that ${x.me.called} was not a name, it was a noise. At the doctor’s they call out the other one, and I sit there for a while before I think of it.`,
      'The bill for the electricity comes for the other one, the one from the papers. I have thought about simply not being in.',
    ],
  },
  {
    id: 'numbers',
    after: 2,
    about: ['village', 'dead', 'counting'],
    steps: [
      (x) => {
        const n = x.spoke(x.me.born + 7);
        return `When I was seven there were ${number(n)} of us. I know that because the priest counted us, for the wood. He counted me twice, because I ran.`;
      },
      (x) => {
        const y = x.numbers.downTo(9);
        const n = x.at(y);
        return y > x.me.born + 16 && `When I was ${n} there were nine of us left who spoke it. With nine you can still have a proper quarrel. With four it is only two people who are angry, and two who have to eat with them.`;
      },
      (x) => {
        const y = x.numbers.downTo(3);
        return x.year - y > 3 && `With three it was still good for cards. That stopped ${years(x.year - y)} ago.`;
      },
    ],
  },

  // -- The family --------------------------------------------------------------------------------------------------------------------
  {
    id: 'gone',
    after: 2,
    about: ['brother', 'road', 'clothes', 'town'],
    steps: [
      (x) => x.gone && `${Cap(x.my(x.gone))} went away when I was ${x.at(x.gone.left!)}. At night, with my father’s good shoes. My father noticed it on Sunday, because of the shoes.`,
      (x) => x.gone && x.gone.died > x.gone.left! + 8 && `You remember, the one with the shoes. ${x.gone.called} came back once, for a week, with a hat. ${He(x.gone)} asked for the salt in the other language. My mother pushed it over. Afterwards she said that one could not complain, ${he(x.gone)} had said please.`,
      (x) => x.gone && x.gone.died > x.gone.left! + 8 && `When ${x.gone.called} died they sent us the coat. ${x.gone.sex === 'f' && !x.f ? 'It was a woman’s coat, and nobody could wear it, and it was better than anything we had.' : 'It is a better coat than any of ours ever was. I wear it to the doctor.'} There was a ticket in the pocket, to here. One way.`,
    ],
  },
  {
    id: 'lost',
    after: 3,
    about: ['brother', 'dead', 'child', 'clothes'],
    steps: [
      (x) => {
        const q = x.lost;
        if (!q) return false;
        const at = q.died - x.me.born;
        const old = q.died - q.born;
        return at < 5
          ? `I had ${q.sex === 'f' ? 'a sister' : 'a brother'} called ${q.called}, and ${he(q)} was ${number(old)} when ${he(q)} died. ${He(q)} ${went(x, q)}. I do not remember ${him(q)}. I wore ${his(q)} boots, so I know that ${he(q)} was bigger.`
          : `I had ${q.sex === 'f' ? 'a sister' : 'a brother'}, ${q.called}. ${He(q)} was ${number(old)} and I was ${number(at)}. ${He(q)} ${went(x, q)}. There was one pair of boots for the two of us, and after that I had boots.`;
      },
      (x) => x.lost && `My mother put out a plate for ${x.lost.called} at every feast. My father ate it. Nobody ever said a word about it.`,
    ],
  },
  {
    id: 'mother-spoons',
    about: ['mother', 'visitor', 'house', 'things'],
    odds: 80,
    group: 'mother',
    steps: [
      'My mother counted the spoons whenever somebody had been here. There was never one missing. She counted them all the same. I think she would have liked it.',
      (x) => x.ma.died > x.me.born + 30 && `At the end my mother asked for water in the other language. She had about ten words of it. The nurse was from outside, you see. So she had thought it out beforehand.`,
    ],
  },
  {
    id: 'mother-lie',
    about: ['mother', 'visitor', 'village'],
    odds: 70,
    group: 'mother',
    steps: [
      'When somebody came whom my mother did not like she said that my father was asleep. When somebody came whom she liked she said it as well. So everybody thought that my father was always asleep. He was in the field.',
      'I have caught myself at it. The nurse came and I said that my father was asleep.',
    ],
  },
  {
    id: 'father-mill',
    about: ['father', 'road', 'words'],
    odds: 80,
    steps: [
      (x) => `Once a year my father took me along to the mill. Five hours. After three he said: there. He meant the mill. On the way back he said: so. ${x.f ? 'I was his favourite.' : 'We got on very well.'}`,
      (x) => `I have been to the mill again${x.near ? `, in ${x.near.called}’s car` : ', with the bus'}. It takes twenty minutes. One is there and has not said anything yet.`,
    ],
  },
  {
    id: 'grandmother-deaf',
    about: ['mother', 'body', 'other', 'visitor'],
    odds: 85,
    steps: [
      (x) => x.nana && `My grandmother ${x.nana.called} had not a word of the other language, and she did not want one. When the doctor came she looked past him and said nothing. He wrote down that she was deaf. After that she could say what she liked about him, and she did, while he was listening to her chest.`,
      (x) => x.nana && `When I sit at the doctor’s and he talks, I sometimes think of ${x.nana.called}. I look past him a little. He then says everything twice.`,
    ],
  },
  {
    id: 'aunt-stove',
    about: ['fire', 'night', 'mother', 'words'],
    odds: 85,
    steps: [
      (x) => x.soul('aunt') && `My aunt ${x.soul('aunt')!.called} talked to the stove. We thought it was age. She was younger then than I am.`,
      'I talk to the stove now as well. It is not age. It is the stove. It cracks in the right places.',
    ],
  },
  {
    id: 'uncle-boat',
    about: ['water', 'work', 'village', 'brother'],
    odds: 85,
    steps: [
      (x) => x.soul('uncle') && `My uncle ${x.soul('uncle')!.called} built a ${x.land.sea || x.land.river ? 'boat' : 'cart'} in the kitchen one winter. In spring they had to take out the wall. My aunt said that it was a good ${x.land.sea || x.land.river ? 'boat' : 'cart'}, and that she would have liked to be asked about the wall.`,
      (x) => x.soul('uncle') && `There where the window is, that is where ${x.soul('uncle')!.called} came out with it. If you look you can see that ${x.land.walls === 'stone' || x.land.walls === 'brick' ? 'the stones are different' : 'the wall is newer'}.`,
    ],
  },

  // -- Whom one married, and children --------------------------------------------------------------------------------------------------------
  {
    id: 'mate',
    about: ['love', 'other', 'house', 'mother'],
    steps: [
      (x) =>
        x.mate
          ? x.mate.spoke
            ? `${x.mate.called} and I spoke this at home. We quarrelled in the other one. It is better for that, it has more words for money.`
            : `${x.mate.called} did not have a word of ours. My mother talked to ${him(x.mate)} for years as if ${he(x.mate)} did. ${He(x.mate)} said yes to everything. So ${he(x.mate)} was three times a ${x.mate.sex === 'f' ? 'godmother' : 'godfather'}, and we got the bed nobody wanted.`
          : `I was never married. There was somebody. It rained that whole spring, and one could not walk across the field, and in summer it was over.`,
      (x) => {
        const m = x.mate;
        if (!m) return 'The one from the wet spring came by once more, years later, with a child on each side. We talked about the price of roof tiles.';
        if (m.died < 0) return `${m.called} is lying in there, and hears everything, and says nothing. When you have gone I am told what I left out.`;
        const last = clause(x, 'shut');
        return m.spoke ? `${m.called} died ${years(x.ago(m.died))} ago. In the evening ${he(m)} said: ${x.phrase('Shut the door.', last)}. Shut the door. That was all. I had shut it.` : `${m.called} died ${years(x.ago(m.died))} ago. In the evening ${he(m)} said that somebody should shut the door. That was all. It was shut.`;
      },
      (x) => x.mate && x.mate.died > 0 && `I still cook for two. ${x.dog ? `${x.dogName.called} has got fat on it.` : 'I eat the other one in the morning.'}`,
    ],
  },
  {
    id: 'children',
    about: ['child', 'school', 'other', 'love'],
    group: 'children',
    odds: 60,
    steps: [
      (x) => {
        const q = x.me.souls.find((s) => s.key === 'child0');
        return q && `With the first one, ${q.called}, I spoke it until ${he(q)} was six. Then ${he(q)} came home from school and said that I should talk properly. I was angry. Then I talked properly.`;
      },
      (x) => x.kids.length > 0 && `They understand everything, my children. If I say it in ours they answer in theirs, and it goes quite well, as when two people carry a table and one of them walks backwards.`,
    ],
  },
  {
    id: 'children-teacher',
    after: 5,
    about: ['child', 'school', 'other'],
    group: 'children',
    odds: 100,
    steps: [
      (x) => x.kids.length > 0 && 'The teacher came to the house and sat there, where you are sitting, and said that it was holding the children back. So we spoke the other one with them. Ours was better than our other one. They have their mistakes from us. They still make them.',
      (x) => {
        const q = x.kids[0];
        return q && `${q.called} makes a mistake with one word, always the same one. ${He(q)} is ${number(x.ago(q.born))} now. ${He(q)} has it from me. I had it from a tin.`;
      },
    ],
  },

  // -- The last conversation ------------------------------------------------------------------------------------------------------------------
  {
    id: 'last-talk',
    after: 6,
    about: ['dead', 'words', 'brother', 'quarrel'],
    steps: [
      (x) => {
        if (x.winter < 2) return false;
        const q = x.last;
        const n = x.ago(q.died);
        const who = q.role === 'rival' ? q.called : x.my(q);
        const two = q.died - x.numbers.downTo(2);
        if (q.role === 'rival')
          return two > 1
            ? `In the end there were two of us, ${who} and I, and we were not on speaking terms. That went on for ${years(two)}. One autumn ${he(q)} came to the fence and said that my ${beast(x) ? nameOf(beast(x)!) : 'dog'} was in the beans. I said: I know. That was it. That is ${years(n)} ago.`
            : `In the end there were two of us, ${who} and I, and we were not on speaking terms. ${He(q)} came to the fence and said that my ${beast(x) ? nameOf(beast(x)!) : 'dog'} was in the beans. I said: I know. That is ${years(n)} ago.`;
        return x.pick('last-talk', [
          `In the end there were two of us, ${who} and I. What did we talk about? About a bucket. We had talked about that bucket for nineteen years, whose it was. I said: it is yours. ${He(q)} said: I know. Then ${his(q)} people came in, and we went on in the other one, so that they should not feel left out. That is ${years(n)} ago.`,
          `In the end there was still ${who}. The evening I think of ${he(q)} said that beans have to be soaked overnight. I said that from the morning on is enough. That is ${years(n)} ago. ${He(q)} was right. I do it overnight now.`,
          `The one I talked to in the end was ${who}. ${He(q)} wanted to know if I still had the ladder. I said no. That is ${years(n)} ago. It is in the shed.`,
          `In the end there was ${who}, and we talked about whether it was going to rain. ${He(q)} said no. At the burial we were wet to the skin. That is ${years(n)} ago.`,
        ]);
      },
      (x) => {
        const q = x.last;
        return `At the burial of ${q.called} I had to say it, what one says. There was nobody else who could. The priest stood beside me and looked into the air. In the middle I noticed that I could say anything. I could have told them how one makes soup. I said it properly. One place I left out, that came to me on the way home.`;
      },
      (x) => `I sometimes think of what I would tell ${x.last.called}. Not much. That the shop has a new door.`,
    ],
  },

  // -- Nobody to be funny with --------------------------------------------------------------------------------------------------------------------
  {
    id: 'funny',
    after: 2,
    about: ['words', 'young', 'joke'],
    steps: [
      (x) => `With ${x.young.called} I can talk, ${he(x.young)} understands it. But when I say something funny ${he(x.young)} looks to see whether I am well.`,
      (x) => joke(x),
      (x) => [`I told the joke to ${x.young.called} too. ${He(x.young)} said that it was good.`, 'It is a bad joke. It has to be a bad joke.'],
    ],
  },
  {
    id: 'dream',
    about: ['night', 'mother', 'other', 'words'],
    odds: 90,
    steps: [
      'I dream in this one. My mother comes and speaks the other language to me, fluently. I say: mother, you cannot do that. She says that I should sit up straight.',
      (x) => ['Last night I dreamed of you. You could speak it.', '> Really?', x.land.hills ? 'With an accent like the ones from behind the hill. I was quite annoyed.' : 'With an accent like the ones from the next village. I was quite annoyed.'],
    ],
  },
  {
    id: 'pulse',
    about: ['counting', 'body', 'other', 'nurse'],
    odds: 85,
    steps: ['When the nurse takes my pulse she counts in hers, and I count along in mine. We come out the same. She was more surprised than I was.', 'They cut me open once, in the town, and I had to count backwards. I did it in ours. So they did not know how far I had got.'],
  },

  // -- What the visitors come for -------------------------------------------------------------------------------------------------------------------------
  {
    id: 'nurse',
    about: ['nurse', 'words', 'joke', 'body'],
    group: 'gag',
    odds: 60,
    steps: [
      (x) => x.has('foot', 'big') && `The nurse wanted to be able to say good morning in it. I taught her ${x.phrase('You have big feet.', clause(x, 'feet'))}. You have big feet. She says it very nicely.`,
      (x) => x.has('foot', 'big') && 'She still says it, the nurse, about the feet. To everybody now, in the whole village. People say good morning back.',
      (x) => x.has('foot', 'big') && 'There is a new nurse. She came in at the door on the first day and said to me that I have big feet. The other one had taught it to her.',
    ],
  },
  {
    id: 'school-visit',
    about: ['school', 'child', 'joke', 'young'],
    group: 'gag',
    odds: 100,
    steps: [
      (x) => beast(x) && x.has('teacher') && `The school wanted me to come and say something in it. Twenty children, on the floor. I said: ${x.phrase(`The teacher is a ${nameOf(beast(x)!)}.`, clause(x, 'teacher', beast(x)!))}. The teacher is a ${nameOf(beast(x)!)}. They clapped. He clapped too.`,
      'That time in the school, when I said that about the teacher. There was one girl at the back who laughed before the others clapped. I have been thinking about it since. I asked in the shop whose she is.',
      (x) => {
        const q = x.soul('cousin') ?? x.soul('rival') ?? x.soul('friend') ?? others(x)[0];
        return q && q !== x.last && `The girl from the school, the one who laughed. She is a great-grandchild of ${q.called}. She does not know a word, I tried her. She says that she laughed because I was making a face.`;
      },
    ],
  },
  {
    id: 'newspaper',
    about: ['visitor', 'town', 'village', 'money'],
    odds: 80,
    steps: [(x) => x.winter > 1 && 'There was a man here from the newspaper. He wrote that I am the last one. It hung in the window of the shop for a week, beside the price of lamp oil. The oil went up.'],
  },
  {
    id: 'tape',
    about: ['words', 'visitor', 'mother'],
    odds: 55,
    steps: [(x) => `They recorded me once, on a machine, and played it to me. That is not me. That is ${x.soul('aunt') ? `my aunt ${x.soul('aunt')!.called}` : 'my mother'}, when she wanted something.`],
  },
  {
    id: 'digging',
    about: ['visitor', 'work', 'young', 'town'],
    steps: [
      (x) => ['What do you do out there, the whole summer?', '> We dig out walls.', 'And then?', '> We draw them.', 'And then?', '> We cover them up again.', `~ This is passed on to ${x.young.called} in the next room, in the language, with the hands. Somebody laughs for quite a while.`],
      (x) => ['And have you covered them up again, the walls?', '> Most of them.', x.beasts[0] ? `Good. The ${nameOf(x.beasts[0])} of the neighbour nearly broke her neck.` : 'Good.'],
    ],
  },
  {
    id: 'election',
    about: ['town', 'dog', 'words', 'joke'],
    odds: 60,
    steps: [(x) => x.dog && x.has('day', 'good') && `There was a man who wanted our votes. He had learned to say good day in ours, off a piece of paper: ${x.phrase('A good day.', clause(x, 'day'))}. He said it to everybody, to the dog as well. The dog was the only one who stood up.`],
  },

  // -- The village ------------------------------------------------------------------------------------------------------------------------------------------
  {
    id: 'houses',
    about: ['night', 'village', 'dead', 'names'],
    steps: [
      (x) => {
        const [a, b] = others(x);
        return a && b && `When I cannot sleep I go through the houses. At the bottom lived ${name(a)}. ${He(a)} ${went(x, a)}. Beside ${him(a)} was ${name(b)}, and ${he(b)} ${went(x, b)}. It is a garage now. One can still see where the bed stood.`;
      },
      (x) => {
        const [, , a, b] = others(x);
        return a && b && `Where the shop is, that was ${name(a)}. ${He(a)} had a voice one could hear as far as the well, and nothing to say. Above ${him(a)} was ${name(b)}, who was tidy. That was ${number(x.ago(Math.max(a.died, b.died)))} years ago, the later of the two.`;
      },
      (x) => {
        const [, , , , a, b] = others(x);
        return a && b && `Last night I got as far as ${name(a)}, and then I was asleep. ${He(a)} was always like that. If you sat with ${him(a)} you slept. ${name(b)} from next door slept badly, and went over every evening.`;
      },
      (x) => {
        const [, , , , , , a, b, c] = others(x);
        return a && b && c && `In the row by the ${x.land.river ? 'river' : 'pond'} it was ${name(a)}, ${name(b)}, ${name(c)}. ${a.called} ${went(x, a)}. ${b.called} ${went(x, b)}. ${c.called} said that it was a healthy place.`;
      },
    ],
  },
  {
    id: 'friend',
    after: 2,
    about: ['child', 'village', 'joke', 'song'],
    steps: [
      (x) => x.soul('friend') && x.soul('friend') !== x.last && `${x.soul('friend')!.called} could whistle through a gap in the teeth, so that the ${many(beast(x) ?? 'dog')} came down by themselves. ${He(x.soul('friend')!)} had the tooth pulled for it. There was nothing wrong with it.`,
      (x) => {
        const q = x.soul('friend');
        return q && q !== x.last && `${q.called} died when I was ${x.at(q.died)}. ${He(q)} ${went(x, q)}. They asked me whether I wanted something of ${his(q)}. I said, the whistling. They gave me a cup.`;
      },
      (x) => x.soul('friend') && x.soul('friend') !== x.last && ['~ You are given your tea in a different cup, a blue one, without a handle.', `That is ${x.soul('friend')!.called}’s.`],
    ],
  },
  {
    id: 'rival-stone',
    about: ['quarrel', 'village', 'father', 'night'],
    odds: 75,
    steps: [
      (x) => x.soul('rival') && `Between us and the people of ${x.soul('rival')!.called} there is a stone. In my grandfather’s time it stood beside the tree. In my father’s time the tree stood beside the stone.`,
      'I told you about the stone. At night one sometimes heard somebody moving it. Then my father got up, and put his trousers on, and went out and moved it back. That stone has seen more of the world than I have.',
      (x) => x.soul('rival') && `The stone is not there any more. The machine took it, when they did the road. ${x.soul('rival')!.called}’s grandson came over and asked me where it had been. I showed him. He believed me.`,
    ],
  },
  {
    id: 'rival',
    after: 8,
    about: ['quarrel', 'village', 'dead'],
    group: 'regret',
    odds: 45,
    steps: [
      (x) => {
        const q = x.soul('rival');
        return q && q !== x.last && `When they buried ${q.called} I did not go. I had a cold.`;
      },
      (x) => {
        const q = x.soul('rival');
        return q && q !== x.last && `I did not have a cold, by the way. When they buried ${q.called}.`;
      },
    ],
  },
  {
    id: 'mother-steps',
    after: 8,
    about: ['mother', 'town', 'other', 'words'],
    group: 'regret',
    odds: 60,
    steps: [
      (x) => x.ma.died > x.me.born + 14 && 'Once my mother asked me something in the town, on the steps, in front of people. In ours. I answered her in the other one. That was all. She went on walking. She did not ask me anything else that day.',
      (x) => x.ma.died > x.me.born + 14 && 'I have never told you what my mother asked me, that time on the steps. Whether my sandals were pinching.',
    ],
  },
  {
    id: 'cow',
    after: 4,
    about: ['beast', 'money', 'winter'],
    group: 'regret',
    odds: 60,
    steps: [
      (x) => beast(x) && `I sold a ${nameOf(beast(x)!)} once, in the year of the ${x.land.dry ? 'dust' : 'wet hay'}. She turned round at the bend. They all turn round. But she turned round.`,
      (x) => beast(x) && `The man who bought the ${nameOf(beast(x)!)} from me came back in spring, to tell me that she was doing well. I had not asked. He stood there with his hat, and then he ${x.herd('hen') ? 'bought some eggs' : 'went'}.`,
    ],
  },
  {
    id: 'knock',
    after: 6,
    about: ['night', 'winter', 'house', 'visitor'],
    group: 'regret',
    odds: 100,
    steps: [
      (x) => x.land.snow && `One night somebody knocked, in a storm, and I said that it was the wind. ${x.mate ? x.mate.called : 'My mother'} said: the wind does not knock twice. In the morning there were footprints up to the door, and away from it.`,
      (x) => x.land.snow && 'Since then I get up when it is the wind.',
    ],
  },

  // -- The neighbour's beasts, in instalments ---------------------------------------------------------------------------------------------------------------------
  {
    id: 'goat',
    about: ['beast', 'clothes', 'quarrel', 'village'],
    group: 'beast',
    odds: 75,
    steps: [
      (x) => x.herd('goat') && 'The neighbour’s goat has eaten a shirt of mine, off the line. The good one. Up to the second button. He says that one can still wear it in the field.',
      (x) => x.herd('goat') && 'I told you about the goat. She has been on the roof of the shop. The shopkeeper went up after her with the broom, and then he was up there, and she was down.',
      (x) => x.herd('goat') && 'The goat is dead, the one with the shirt. The neighbour came over himself and brought me a piece. What is one to say? She was tough.',
      (x) => x.herd('goat') && 'There is a new goat over there. She looks at my washing in the same way. So it was not that one alone.',
    ],
  },
  {
    id: 'pig',
    about: ['beast', 'food', 'village', 'quarrel'],
    group: 'beast',
    odds: 60,
    steps: [
      (x) => x.herd('pig') && 'The neighbour’s pig has dug up my onions, and then he lay down in the hole and slept. I stood there with the stick. He was smiling.',
      (x) => x.herd('pig') && 'The pig with the onions has been to the priest’s, too. In the cellar. He came out by himself after two days, and he was not walking straight.',
      (x) => x.herd('pig') && 'We ate the pig. The one with the onions. One tasted it.',
    ],
  },
  {
    id: 'cow-gate',
    about: ['beast', 'field', 'village', 'quarrel'],
    group: 'beast',
    odds: 60,
    steps: [
      (x) => x.herd('cow') && 'The neighbour’s cow stood in my beans on Sunday. She had brought the gate with her, round her neck. She looked as if somebody had given it to her.',
      (x) => x.herd('cow') && 'About that cow and the gate. He has put up a new one. She opens it with her tongue. I have seen it, and I am not going to tell him.',
      (x) => x.herd('cow') && 'The cow with the gate has been sold. At night I still listen for whether something is creaking.',
    ],
  },
  {
    id: 'sheep-wreath',
    about: ['beast', 'dead', 'village'],
    group: 'beast',
    odds: 100,
    steps: [
      (x) => x.herd('sheep') && 'The neighbour’s sheep has eaten the wreath from the new grave. Flowers, straw and ribbon. I saw it and told nobody. It was a very handsome wreath.',
      (x) => x.herd('sheep') && 'The ribbon from that wreath has turned up again, behind the sheep. The neighbour asked me whether I could read what was on it. It said: unforgotten.',
      (x) => x.herd('sheep') && 'I have to tell you that the sheep is dead, the one with the wreath. I took her a few flowers. No. I thought of it.',
    ],
  },
  {
    id: 'goose',
    about: ['beast', 'visitor', 'town', 'money'],
    group: 'fowl',
    odds: 70,
    steps: [
      (x) => x.herd('goose') && 'The gander has bitten the man from the electricity. He wrote it on the bill. Not the word gander, he wrote: difficult access.',
      (x) => x.herd('goose') && 'They have sent another man for the electricity. A large one. The gander looked at him, and then they both went round the house, and only the gander came back.',
    ],
  },
  {
    id: 'hen',
    about: ['beast', 'food', 'house'],
    group: 'fowl',
    odds: 70,
    steps: [
      (x) => x.herd('hen') && 'One of the hens has stopped laying. She sits there and looks at me. I look at her. We are both past it, and one of us is soup.',
      (x) => x.herd('hen') && 'She is still there, that hen. I had the pot out once. Then I made beans.',
    ],
  },
  {
    id: 'dog',
    about: ['dog', 'words', 'young'],
    steps: [
      (x) => x.dog && `${x.dogName.called} knows eleven words. ${x.young.called} knows more, but the dog comes.`,
      (x) => x.dog && `I have taught ${x.dogName.called} a new one, ${x.w('door')}. Door. He goes and stands in front of it. He does not want to go out. He only wants to show that he has understood.`,
      (x) => x.dog && 'The vet talked to the dog, very kindly, and the dog looked at me. I had to translate.',
    ],
  },
  {
    id: 'cat',
    about: ['beast', 'other', 'house'],
    steps: [
      (x) => x.cat && 'I have tried it with the cat in both. In neither.',
      (x) => x.cat && 'The cat was away for nine days. When she came back I said a few things to her. She sat with her back to me, and one ear was turned round.',
    ],
  },
  {
    id: 'bought',
    about: ['beast', 'other', 'money', 'work'],
    odds: 70,
    steps: [
      (x) => beast(x) && `We once bought a ${nameOf(beast(x)!)} from outside. She only understood the other language. For a week I stood in the shed in the evenings and talked like the radio. Then she understood ours, and after that she did not do it either.`,
    ],
  },
  {
    id: 'motor',
    about: ['words', 'young', 'work', 'child'],
    odds: 75,
    steps: [(x) => x.near && `${x.near.called}’s car starts only if one swears at it in ours. ${He(x.near)} has tried it in the other one. ${He(x.near)} rings me up, and I say it into the telephone, and ${he(x.near)} holds it to the engine.`],
  },
  {
    id: 'roof',
    about: ['house', 'weather', 'child', 'work'],
    steps: [
      (x) => x.near && `It is coming through again there, over the bed. ${x.near.called} says that ${he(x.near)} will do it in spring.`,
      (x) => x.near && `In spring ${x.near.called} said: in autumn. That was the roof.`,
      (x) => x.near && `${x.near.called} has done the roof. It does not come through there any more. Now it comes through there.`,
      (x) => x.near && `I have got used to where it comes through. It has a good sound. If ${he(x.near)} mends it now I shall not sleep.`,
    ],
  },

  // -- Work --------------------------------------------------------------------------------------------------------------------------------------------------------
  ...trades(),

  // -- Things one is proud of --------------------------------------------------------------------------------------------------------------------------------------------
  {
    id: 'tins',
    about: ['words', 'food', 'other', 'school'],
    group: 'pride',
    odds: 45,
    steps: [
      'I taught myself to read the other one, from tins. For a year I thought that Net Weight was the man who had the factory. I thought he must be rich.',
      (x) => `${x.young.called} asked me whether I had ever been in love. I said: as a child, with Net Weight.`,
    ],
  },
  {
    id: 'bucket-race',
    about: ['feast', 'child', 'water', 'quarrel'],
    group: 'pride',
    odds: 45,
    steps: [
      (x) => (x.f ? `I won at the feast once, with the full bucket on the head, up to the big tree and back. Not a drop. ${x.soul('rival')?.called ?? 'The one next to me'} had more to carry, somebody had put a stone in.` : `I won at the feast once, at wrestling, against somebody two heads taller than I was. He slipped. Nobody saw that he had slipped.`),
      (x) => (x.f ? 'I put the stone in, that time with the buckets. It was not a large one.' : 'That one from the wrestling told me forty years later that he had not slipped. I had always thought that he had. It was very decent of him.'),
    ],
  },
  {
    id: 'government',
    about: ['town', 'road', 'words', 'money'],
    group: 'pride',
    odds: 60,
    steps: [
      (x) => `I wrote to the government once, because of the ${x.land.river ? 'bridge' : 'road'}. Three pages. They answered. It is in the drawer. They can do nothing, they say, and they thank me.`,
      ['~ The letter from the government is taken out of the drawer and shown. It has been folded so often that it is in four pieces.', 'Here. They say most esteemed.'],
    ],
  },
  {
    id: 'child-doctor',
    after: 4,
    about: ['child', 'body', 'night', 'love'],
    group: 'pride',
    odds: 100,
    steps: [
      (x) => {
        const q = x.kids.find((k) => k.sex === 'm') ?? x.kids[0];
        return q && `When ${q.called} was three the doctor looked at ${him(q)} and said that one should let ${him(q)} go. I did not let ${him(q)} go. I sat there for nine nights and told ${him(q)} the price of everything. ${He(q)} is ${number(x.ago(q.born))} now and ${q.sex === 'm' ? 'has no hair' : 'has a bad back'}.`;
      },
    ],
  },

  // -- Everyday -----------------------------------------------------------------------------------------------------------------------------------------------------------
  {
    id: 'boots',
    about: ['clothes', 'money', 'beast', 'village'],
    odds: 75,
    steps: [
      (x) => x.herd('cow') && 'A pair of boots was a calf. So on market day you saw a calf go past, and you knew whose feet were wet.',
      (x) => `I had my first boots when I was ${number(x.num('boots', 8, 12))}. I took them off to walk, so as not to wear them out, and put them on when somebody came.${x.land.snow ? ' In the snow as well.' : ''}`,
    ],
  },
  {
    id: 'hunger',
    about: ['food', 'mother', 'child', 'winter'],
    odds: 80,
    steps: [
      (x) => `The year when I was ${number(x.num('hunger', 6, 11))} there was nothing. My mother boiled a belt. It was my father’s. ${x.grows('onion') ? 'She put an onion with it. It was the onion that one missed later.' : 'It took two days.'}`,
      'After the bad year my father had a rope instead of a belt. When there was money again he still had the rope. He said that one could not know.',
    ],
  },
  {
    id: 'water-shop',
    about: ['water', 'money', 'young', 'village'],
    odds: 80,
    steps: [(x) => `They have water in the shop now, in bottles. ${x.young.called} brought one home. I put my glasses on and read what was on it. It said: water.`],
  },
  {
    id: 'whose',
    about: ['child', 'names', 'village', 'words'],
    odds: 80,
    steps: [
      (x) => x.has('father') && `When the old ones met a child they did not ask what it was called. They asked: ${x.phrase('Who is your father?', clause(x, 'whose'))}. Who is your father? You said it, and then they knew everything, the debts as well.`,
      'Yesterday I asked a child in the shop whose it was. It said: my own. I had to sit down on the potatoes.',
    ],
  },
  {
    id: 'telephone',
    about: ['child', 'town', 'weather', 'money'],
    odds: 75,
    steps: [
      (x) => x.away && `${x.away.called} telephones on Sundays. First I hold it to the wrong ear. Then ${he(x.away)} says that I need not shout, and I say that it is a long way.`,
      (x) => x.away && `I once spoke ours into the telephone with ${x.away.called}, by mistake. There was a silence. Then ${he(x.away)} said: yes, ${x.f ? 'mother' : 'father'}. In ours.`,
    ],
  },
  {
    id: 'young-word',
    about: ['young', 'words', 'water', 'other'],
    steps: [
      (x) => `${x.young.called} does not want to learn it. ${He(x.young)} says: what for? I could not think of anything. Then ${he(x.young)} brought me my slippers.`,
      (x) => `${x.young.called} said ${x.w('water')} yesterday. Water. ${He(x.young)} said it wrong. I gave ${him(x.young)} water.`,
      (x) => `${x.young.called} telephones in the next room, and when ${he(x.young)} does not want anybody to understand ${he(x.young)} puts in a word of ours. The wrong one. The other one on the telephone does it too.`,
    ],
  },
  {
    id: 'fair',
    about: ['town', 'money', 'visitor', 'feast'],
    odds: 60,
    steps: [
      'At the fair in the town there was a woman without a lower half. One paid and looked. I went back in the evening, and she was walking home, with a bag of plums.',
      'I told that about the woman at the fair to the priest once. He said that there was something in it. In what, I asked. He did not say.',
    ],
  },
  {
    id: 'photograph',
    about: ['mother', 'visitor', 'clothes', 'dead'],
    odds: 70,
    steps: [
      ['~ On the wall beside the door hangs a photograph, brown, with a great many people in it who are holding still.', 'That is my mother. She looks angry because he told her not to move. That is my father. The white one there, that is me, I moved.'],
      (x) => `I have looked at the photograph again. There are ${number(x.num('photo', 14, 22))} people on it. I can still say them all, only one I cannot. He stands behind my uncle and holds his hat. Nobody ever knew who that was.`,
    ],
  },
  {
    id: 'stick',
    about: ['money', 'village', 'counting', 'words'],
    odds: 65,
    steps: [
      'Before the shopkeeper had a book he had sticks. One cut for a loaf, a long one for a sack. He split the stick, and each of us had half, and at harvest one put them together. If it did not fit, somebody had been cutting at night.',
      'I found one of those sticks behind the chest. Eleven loaves and a sack. Either we have paid that or we have not. The other half is with the dead man.',
    ],
  },
  {
    id: 'song',
    about: ['song', 'words', 'feast', 'dead'],
    steps: [
      (x) => {
        const q = x.soul('singer');
        const f = x.own.fossils[x.num('song', 0, Math.min(5, x.own.fossils.length - 1))];
        return f && x.own.fossils.length > 0 && `${q ? `${q.called} had a song` : 'There is a song'} with forty verses, and in every one of them comes ${x.say(f.form)}. Nobody knows what that is. ${q ? `I asked ${him(q)}. ${He(q)} said: that is what one sings there.` : 'I asked. They said: that is what one sings there.'}`;
      },
      (x) => x.soul('singer') && `${x.soul('singer')!.called} had to drink after the thirtieth verse, and then ${he(x.soul('singer')!)} began again at the twentieth. So we all know those ten best.`,
    ],
  },
  {
    id: 'count-out',
    about: ['child', 'counting', 'song', 'words'],
    odds: 85,
    steps: [
      (x) => {
        // Where the numbers of another language have stayed with the herds they are what one counts with there, and none besides.
        const old = x.relics.some((r) => r.which === 'count') ? undefined : x.own.oldNumbers;
        const b = beast(x);
        if (old && b) {
          const other = old.slice(0, 3).map((q, i) => `${i === 0 ? '' : i === Math.min(3, old.length) - 1 ? ' and ' : ', '}${nameOf(q.concept)} was ${x.say(q.form)}`).join('');
          return `My grandfather counted the ${many(b)} as one counts, only that ${other}. Nobody says that. That is only for ${many(b)}. If you take the other numbers, he said, one of them dies.`;
        }
        const f = x.own.fossils.slice(6, 11);
        return !x.relics.some((r) => r.use === 'choosing') && f.length >= 4 && `When we wanted to see who had to begin we stood in a ring, and one of us said: ${f.map((e) => x.say(e.form)).join(', ')}, and whoever it stopped at was out. It does not mean anything. It is only for that.`;
      },
    ],
  },
  {
    id: 'others',
    about: ['other', 'words', 'village', 'road'],
    steps: [
      (x) => {
        const k = x.own.kin(x.me.born - 12)[0];
        if (!k) return false;
        const [a, b] = k.words;
        return `There were others, the ${k.called}. If they spoke slowly we understood them, and they us, if we shouted. For ${nameOf(a!.concept)} they said ${x.say(a!.form)}, not ${x.w(a!.concept)}, and for ${nameOf(b!.concept)} ${x.say(b!.form)}. As if they had something hot in the mouth.`;
      },
      (x) => {
        const k = x.own.kin(x.me.born - 12)[0];
        const w = k?.words[2];
        return k && k.lost > x.me.born + 4 && `The ${k.called}, I told you about them. The old man of theirs, the one who was left over, sat by the road in the end and greeted everybody. I was ${x.at(k.lost)} when he stopped. ${w ? `${x.say(w.form)}, he said, for ${nameOf(w.concept)}. We ran behind him and said it after him.` : 'We ran behind him and said it after him.'}`;
      },
    ],
  },
  {
    id: 'god-milk',
    about: ['mother', 'beast', 'night', 'house'],
    odds: 75,
    steps: [
      (x) => {
        const id = x.own.tongues.history.communities[x.own.comm]!.pantheon.at(-1)?.gods[0];
        return id !== undefined && x.herd('cat') && `My mother put out milk every evening for ${mark('', x.own.name({ t: 'deity', id }))}. The cat drank it. My mother knew that. She said that ${x.own.called({ t: 'deity', id })} was not particular.`;
      },
      (x) => x.herd('cat') && 'I do it too, with the milk. I am not religious. But the cat is used to it.',
    ],
  },
  {
    id: 'tooth-box',
    about: ['body', 'town', 'money', 'joke'],
    odds: 60,
    steps: [
      'They wanted to give me teeth, in the town. I had them in for a day. One could understand every word I said, and nobody knew me.',
      ['~ On the shelf stands a glass with a set of teeth in it, quite new, looking into the room.', 'They keep an eye on things.'],
    ],
  },
  {
    id: 'bees',
    about: ['beast', 'dead', 'words', 'house'],
    odds: 60,
    steps: [
      (x) => x.has('bee', 'honey') && 'My father had bees. When he died I went out to tell them, that is how it is done, you knock at each hive. I had no voice that day. So I only knocked.',
      (x) => x.has('bee', 'honey') && 'The bees went, by the way. That same week. They are in the wall of the shop now. He sells the honey.',
    ],
  },
  {
    id: 'wind-hat',
    about: ['weather', 'priest', 'clothes', 'joke'],
    odds: 60,
    steps: [
      'In the middle of a burial the wind once took the priest’s hat, and it went across the graves, and he went after it with the book. We stood there and waited. My father said that the dead man would have liked that. Nobody else had liked him.',
    ],
  },
  {
    id: 'smell',
    about: ['house', 'mother', 'clothes', 'dead'],
    odds: 65,
    steps: [(x) => `There is a chest in there with my mother’s things. I open it on ${x.land.wet ? 'a dry day' : 'a wet day'}, for the smell. One must not do it too often, or it goes.`],
  },
  {
    id: 'wrong-funeral',
    about: ['dead', 'town', 'village', 'joke'],
    odds: 60,
    steps: [
      'I once went to the wrong burial, in the town. I noticed it at the soup. I stayed. They were nice people, and somebody asked me how I had known him, and I said: only slightly.',
    ],
  },
  {
    id: 'radio',
    about: ['weather', 'other', 'night', 'young'],
    odds: 70,
    steps: [
      'At night, when nothing else is on, the radio has somebody who reads out how high the water is, in places one does not know. I listen to that. He does it very well. He does not want anything.',
      ['The one with the water levels is not on any more.', '> On the radio?', 'They have music there now.'],
    ],
  },
];

/** What the work was. */
function trades(): Thread[] {
  const one = (trade: ConceptId, about: string[], ...steps: (Say | Remark)[]): Thread => ({
    id: `trade/${trade}`,
    about: ['work', ...about],
    steps: steps.map((s): Remark => (x) => x.me.trade === trade && (typeof s === 'function' ? s(x) : s)),
  });
  return [
    one(
      'farmer',
      ['field', 'village', 'body'],
      'The field is let now. He puts something white on it, and then it grows. It grows as if somebody were standing behind it.',
      'I cannot walk past a stone in a field. Not even in other people’s. In the bus I look out, and I see where one should be picked up.',
      (x) => `I have kept one row for myself, behind the shed. ${x.grows('bean') ? 'Beans.' : 'Whatever grows.'} The doctor has forbidden it. So I do it early.`,
    ),
    one(
      'shepherd',
      ['beast', 'names', 'body'],
      (x) => `I knew a hundred and twenty ${x.herd('goat') ? 'goats' : 'sheep'} by the face. With people I find it harder. They do not have their ears cut.`,
      'When one of them was ill she lay down and looked at you, and you had to know what it was. The nurse asks me, too. I just look at her.',
      'Up there I did not say a word for weeks. When I came down in autumn I had to clear my throat for half a day. People thought that I was going to say something.',
    ),
    one(
      'fisherman',
      ['water', 'weather', 'village'],
      'Out there you know where you are by two things on the land that you bring one behind the other. The priest’s tree and the white stone. Then somebody cuts down the tree.',
      'I cannot swim. None of us could. My father said that it only takes longer.',
      'My hands still do it at night. I wake up, and the blanket is tied to the bed.',
    ),
    one(
      'weaver',
      ['clothes', 'counting', 'house'],
      'In every piece of cloth there is one mistake. One puts it in on purpose, so that nobody up there gets angry. I have never had to put one in.',
      (x) => `There is still a piece on the loom, in there. For ${number(x.num('loom', 3, 8))} years. I know how it ends, that is the trouble.`,
      'I count the pattern in my head when I cannot sleep. Then I find a mistake, and then I am awake.',
    ),
    one(
      'potter',
      ['house', 'village', 'things'],
      'A bad pot you can hear. You knock on it, and it says so. A good one says it for longer. I always knock on the doctor’s cups. They are all bad.',
      'There are pots of mine in every house here, and nobody knows it any more. I see them when I am visiting. That one is from when I was young. That one, I was angry. That whole year has a toothache.',
      'They have a pot of mine in the museum in the town, with a light on it. For three weeks I asked myself what was wrong with it. The handle.',
    ),
    one(
      'smith',
      ['body', 'village', 'things', 'money'],
      (x) => `I did teeth as well. ${number(x.num('teeth', 210, 480))} of them. Only one man ever screamed, and that was the priest, and I had not begun yet.`,
      'The hinges on the shop are mine. Sometimes I go in, buy nothing, and open the door twice.',
      'I still hear if somebody hits iron that is too cold. It hurts me here. On the building site they do it all day.',
    ),
    one(
      'carpenter',
      ['house', 'dead', 'things'],
      (x) => (x.burial === 'inhumation' ? 'I made cradles and I made coffins. With the coffins there were fewer complaints.' : 'I made cradles and I made doors. A cradle is needed for a year and goes round the whole village. I have never got one back that was dry.'),
      (x) => (x.burial === 'inhumation' ? 'Mine is ready. It is in the shed, there are beans in it. It is good and dry.' : 'The door you came in by is mine. It sticks because the house has moved. The door is straight.'),
      'I can tell what a table is worth by putting my hand under it. On top anybody can do it.',
    ),
    one(
      'midwife',
      ['child', 'night', 'village', 'names'],
      (x) => `I have fetched ${number(x.num('births', 180, 420))} of them. When I cannot sleep I count them. At about ninety I get stuck, there were two in one night, and I no longer know which was the first. They have always quarrelled about it.`,
      (x) => x.has('come') && `The first thing they heard was ours. I said ${x.phrase('Come.', clause(x, 'come'))} to them. Come. I said it to all of them. After that they learned the other one.`,
      'I see them in the street with their bald heads and their bags, and I know how each of them came. Some came feet first. One still notices.',
    ),
    one(
      'hunter',
      ['beast', 'night', 'body', 'food'],
      (x) => `I once went after a ${x.wild('deer') ? 'deer' : x.wild('boar') ? 'boar' : 'hare'} for two days, and when I had him in front of me I had left the gun where I had slept. We looked at each other. He went first.`,
      'You say thank you to it, aloud. I also did it when I had missed.',
      'I stopped when I noticed that I was only going up there to sit.',
    ),
    one(
      'sailor',
      ['water', 'town', 'money', 'visitor'],
      (x) => `I have been in ${number(x.num('ports', 9, 23))} harbours. In every one of them there was somebody who sold buttons.`,
      'I could say how much in six languages, and too much in four.',
      'When I came home for good I could not sleep. It did not move. My mother rocked the bed with her foot, and I was thirty.',
    ),
  ];
}

/** A joke that only works in the language, with two words that differ in one sound, explained badly. */
function joke(x: X): Say | false {
  const lend: ConceptId[] = ['bread', 'salt', 'milk', 'pot', 'knife', 'axe', 'rope', 'goat', 'sheep', 'boat', 'oil', 'honey', 'sieve', 'bowl', 'hammer', 'ring', 'cloth', 'seed', 'net', 'ox', 'cow', 'cart', 'lamp', 'bed', 'hoe', 'sickle', 'needle', 'basket', 'jar', 'fish', 'egg', 'spindle', 'broom', 'comb', 'wood', 'stone', 'bucket', 'sack', 'flour', 'butter', 'saw'];
  const pairs = lend.flatMap((c) => {
    const f = x.own.facts(c);
    return f?.twin ? [{ a: f, b: f.twin }] : [];
  });
  const she = x.f ? 'she' : 'he';
  if (pairs.length > 0) {
    const { a, b } = x.pick('joke', pairs);
    return [
      `A man goes to his neighbour’s wife, because he wants to borrow ${article(a.concept)}. He has a cold. So he does not say ${mark(a.concept, a.form)}, he says ${mark(b.concept, b.form)}. And she says: for that you will have to ask my husband.`,
      `~ ${Cap(she)} laughs until ${she} has to hold on to the table.`,
      '> What did he say?',
      `He said ${mark(b.concept, b.form)}. That is ${article(b.concept)}. You see. He wants ${article(a.concept)}, and with the cold it is ${article(b.concept)}. One has to know the man. He was very serious.`,
    ];
  }
  const f = ['god', 'soul', 'sun', 'heart', 'feast', 'house', 'father', 'mother', 'fire', 'word'].map((c) => x.own.facts(c)).find((q) => q?.twin);
  return f?.twin
    ? [
        `There was a priest from outside who wanted to preach about ${nameOf(f.concept)}. ${mark(f.concept, f.form)}. And he said ${mark(f.twin.concept, f.twin.form)}. A whole hour. How one should look after it. That one should think of it in the evening.`,
        `~ ${Cap(she)} wipes ${x.f ? 'her' : 'his'} eyes.`,
        '> And what is that?',
        `That is ${article(f.twin.concept)}. Well. You would have had to be there. Nobody looked at anybody.`,
      ]
    : false;
}
const MASS = new Set<ConceptId>(['bread', 'salt', 'milk', 'oil', 'honey', 'cloth', 'seed', 'wood', 'flour', 'butter', 'dung', 'water', 'rain', 'snow', 'blood', 'sand', 'mud', 'clay', 'fish', 'grain', 'straw', 'grass', 'fat', 'meat', 'wool', 'gold', 'silver']);
const article = (c: ConceptId): string => (MASS.has(c) ? nameOf(c) : `${/^[aeiou]/.test(nameOf(c)) ? 'an' : 'a'} ${nameOf(c)}`);
