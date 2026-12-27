/**
 * What lies on the table when the snow has gone. The Institute counts, the foreman wires, and now and then somebody writes who has
 * nothing to do with it. Every number and every name in these letters is so: the letters of the Institute say what was found, printed
 * and spent, and for the foreman the rains have really been there.
 */
import { english } from '../desk/plain.ts';
import { words as inWords } from '../text/english.ts';
import { scholar } from '../tongue/phon/index.ts';
import { secondNotebook } from '../ruin/notebooks.ts';
import type { Support } from '../text/types.ts';
import type { Desk } from './autumn.ts';
import { cloudburst, rain } from './rain.ts';
import { EVERY_YEAR, YEARS } from './rules.ts';
import { pieceView } from './seen.ts';
import { grant, inFigures } from './spring.ts';
import type { LetterState, State } from './state.ts';
import type { Table } from './table.ts';
import type { Found, PieceView, Said } from './types.ts';

const upper = (x: string): string => x.replace(/^./, (c) => c.toUpperCase());
/** A number at the beginning of a sentence. */
const Words = (n: number): string => upper(inWords(n));
const several = (n: number, one: string, many: string): string => (n === 1 ? `one ${one}` : `${inFigures(n)} ${many}`);
const list = (parts: readonly string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)!}`);

/** The letters of one spring. `last` when no summer comes after it. */
export function letters(t: Table, s: State, desk: () => Desk, last = false): void {
  const g = grant(s);
  if (!last) s.money += g.weeks;
  const text = [entered(t, s), ...printed(s), ...(last ? farewell(t, s) : [...milestones(t, s), money(s, g), telegram(t, s)])];
  s.letters.push({ year: s.year, from: 'institute', text });
  for (const other of [family(t, s), teacher(t, s, last), postmaster(s, desk)]) if (other) s.letters.push(other);
}

// ---------------------------------------------------------------------------------------------------------------
// The Institute
// ---------------------------------------------------------------------------------------------------------------

const KIND: Record<Support, readonly [string, string]> = {
  tablet: ['tablet', 'tablets'], cylinder: ['clay cylinder', 'clay cylinders'], potsherd: ['sherd', 'sherds'], vessel: ['vessel', 'vessels'], stela: ['stela', 'stelae'],
  wall: ['building stone', 'building stones'], rock: ['inscription on the rock', 'inscriptions on the rock'], statue: ['piece of a statue', 'pieces of statues'], seal: ['seal', 'seals'],
  bronze: ['bronze', 'bronzes'], lead: ['strip of lead', 'strips of lead'], coin: ['coin', 'coins'], ring: ['ring', 'rings'], bone: ['written bone', 'written bones'],
  wood: ['piece of written wood', 'pieces of written wood'], papyrus: ['scrap of papyrus', 'scraps of papyrus'], skin: ['scrap of skin', 'scraps of skin'], leaf: ['written leaf', 'written leaves'],
};

/** What a year's boxes held, as somebody sees it who unpacks them and has read nothing. */
interface Year {
  no: number;
  now: PieceView[];
  /** What was there before. */
  before: PieceView[];
}

/** Something to say about a year, when it is so. Each is said once in a game. */
const REMARKS: readonly ((y: Year) => string | undefined)[] = [
  ({ now, before }) => (before.length < 200 && before.length + now.length >= 200 ? `${before.length === 0 ? '' : `With these there are ${before.length + now.length}. `}The botanists have lent us a room.` : undefined),
  ({ now, before }) => (before.length < 100 && before.length + now.length >= 100 ? `${before.length === 0 ? '' : `With these there are ${before.length + now.length}. `}We have told the porter.` : undefined),
  (y) => first(y, 'lead', 'Among them is our first strip of lead, folded. Nobody here will be the one to unfold it.'),
  (y) => first(y, 'statue', 'Among them is a piece of a statue. It stands in the corridor, and some of us have begun to greet it.'),
  (y) => first(y, 'coin', 'Among them is a coin. The accounts department has asked to see it and has given it back.'),
  (y) => first(y, 'cylinder', 'Among them is a clay cylinder, written all round. The printer asks where it begins.'),
  (y) => first(y, 'seal', 'Among them is a seal. We have pressed it into wax, all of us, one after the other.'),
  ({ now }) => {
    const n = now.filter((p) => p.burnt && (p.support === 'tablet' || p.support === 'cylinder')).length;
    return n >= 3 ? `${Words(n)} of the clay ones have been through a fire, and are the better for it.` : undefined;
  },
  ({ now }) => {
    const p = now.filter((x) => x.support !== 'rock').reduce<PieceView | undefined>((a, b) => (a && a.size >= b.size ? a : b), undefined);
    return p && p.size >= 90 ? `The largest, number ${p.id + 1}, measures ${p.size} cm and has not come up the stairs.` : undefined;
  },
  ({ now }) => {
    const p = now.reduce<PieceView | undefined>((a, b) => (a && a.size <= b.size ? a : b), undefined);
    return p && p.size <= 3 && now.length > 5 ? `The smallest, number ${p.id + 1}, is ${p.size === 1 ? 'one centimetre' : `${inFigures(p.size)} centimetres`} long and came close to being thrown away as packing.` : undefined;
  },
  ({ now }) => {
    const n = now.filter((p) => p.hacked).length;
    return n > 0 ? `On ${n === 1 ? 'one of them' : `${inFigures(n)} of them`} something has been cut away, long ago and on purpose. We have entered what is missing as missing.` : undefined;
  },
  ({ now }) => {
    const n = now.filter((p) => p.context === undefined).length;
    return n >= 5 && n * 2 >= now.length ? `${Words(n)} of them lay on the grass. The accounts department asks what the spades are for.` : undefined;
  },
  (y) => first(y, 'rock', 'What is written on the living rock we have entered as a drawing. The rock may stay.'),
  ({ now }) => {
    const n = now.filter((p) => p.broken).length;
    return n >= 8 && n > 0.6 * now.length ? `${Words(n)} are broken. We mention it because the form asks, not because we thought it was you.` : undefined;
  },
  ({ now, before }) => {
    const was = before.filter((p) => p.year === now[0]?.year! - 1).length;
    return now.length >= 5 && was > 0 && now.length > 1.5 * was ? `Last year it was ${inFigures(was)}. We draw no conclusions.` : undefined;
  },
  ({ now }) => (now.length > 0 && now.length <= 6 ? 'Each has a tray to itself.' : undefined),
  ({ now, before }) => (now.length > 0 ? `That makes ${before.length + now.length}.` : undefined),
];
const first = ({ now, before }: Year, support: Support, text: string): string | undefined => (now.some((p) => p.support === support) && !before.some((p) => p.support === support) ? text : undefined);

/** What was entered, and one thing about it that has not been said in another year. */
function entered(t: Table, s: State): Said {
  const all = s.pieces.map((_, id) => pieceView(t, s, id, 0));
  const used = new Set<number>();
  let remark = '';
  let now: PieceView[] = [];
  for (let no = 1; no <= s.year; no++) {
    now = all.filter((p) => p.year === no);
    const y: Year = { no, now, before: all.filter((p) => p.year < no) };
    const k = REMARKS.findIndex((r, i) => !used.has(i) && r(y) !== undefined);
    // That the pieces are so many in all may be said every year.
    if (k >= 0 && k < REMARKS.length - 1) used.add(k);
    remark = k < 0 ? '' : ` ${REMARKS[k]!(y)}`;
  }
  if (now.length === 0) return { text: 'We have entered this summer with no inscribed pieces. The form has a line for that.' };
  const kinds = new Map<Support, number>();
  for (const p of now) kinds.set(p.support, (kinds.get(p.support) ?? 0) + 1);
  const order = [...kinds].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const shown = order.length <= 4 ? order : order.slice(0, 3);
  const others = now.length - shown.reduce((n, [, x]) => n + x, 0);
  const what = list([...shown.map(([k, n]) => several(n, ...KIND[k])), ...(others > 0 ? [several(others, 'other', 'others')] : [])]);
  const [only] = order[0]!, [one, many] = KIND[only];
  if (now.length === 1) return { text: `We have entered one inscribed piece from this summer, ${/^[aeiou]/.test(one) ? 'an' : 'a'} ${one}.${remark}` };
  return { text: `We have entered ${inFigures(now.length)} inscribed pieces from this summer${order.length === 1 ? `, ${now.length === 2 ? 'both' : 'all'} of them ${many}` : `: ${what}`}.${remark}` };
}

const BOLD = ['It liked the tone.', 'It has repeated it to a newspaper, without the footnotes.', 'It asked for a copy to take home.', 'Somebody asked how you can know that. Somebody else said that this was not the question.', 'It would like to have it shorter, for a speech.', 'It nodded before the end.'];
const CAREFUL = ['It noted the many reservations.', 'It counted the reservations and thanks you for them.', 'It would have liked one sentence without a perhaps.', 'It has underlined the word possibly, twice.', 'One member believes you, on the ground that you do not.', 'It asks whether you could be a little surer by next year, for the budget.'];
const BETWEEN = [
  'It had no questions.', 'It had one question, whether there is more.', 'It was read to the end, which is not usual.', 'It has been entered under results.', 'It was passed round, and has come back with a ring from a cup on it.', 'One member said that he had always thought so. We have looked it up. He had not.',
  'It took eleven minutes, and nobody looked at the clock.', 'It was asked what one can do with it. We said that we would ask you.', 'It has been agreed that this is progress. It was put to the vote.',
];
/** By how many springs in a row there was nothing, and what is said when it comes to that again. */
const SILENT: readonly (readonly string[])[] = [
  ['We have seen nothing in print this year. The committee asks, and we would like to have something to say.', 'Nothing in print this year. There is a drawer for this, and it closes badly.', 'Nothing in print this year. We know the sentence by heart.'],
  ['Nothing in print for two years. We have told the committee that this is a good sign. It asked of what.', 'Nothing in print for two years. One gets used to it, says the committee. We would rather it did not.'],
  ['Nothing in print for three years. A member of the committee wished to know whether you are still there. We showed him the telegram.'],
  ['Nothing in print for four years. The committee has stopped asking, and that is worse.'],
  ['Nothing in print for five years. We say now that it is in preparation.'],
];

function printed(s: State): Said[] {
  const now = s.published.filter((p) => p.year === s.year);
  if (now.length === 0) {
    if (s.year === 1) return [{ text: 'Nobody expects anything in print after one year.' }];
    const since = (year: number): number => year - Math.max(1, ...s.published.flatMap((p) => (p.year <= year ? [p.year] : [])));
    const n = since(s.year);
    const before = Array.from({ length: s.year - 1 }, (_, i) => since(i + 1)).filter((x) => x === n).length;
    return [{ text: SILENT[n - 1]?.[before % SILENT[n - 1]!.length] ?? `Nothing in print for ${inFigures(n)} years. We have stopped counting, except here.` }];
  }
  const tone = (year: number): readonly string[] => {
    const sure = Math.max(...s.published.filter((p) => p.year === year).map((p) => p.what.sure));
    return sure >= 0.85 ? BOLD : sure <= 0.4 ? CAREFUL : BETWEEN;
  };
  const mine = tone(s.year);
  const before = new Set(s.published.map((p) => p.year).filter((y) => y < s.year && tone(y) === mine)).size;
  // What it has seen before it is told in fewer words: the same signs again, and how many there are by now.
  const papers = now.map((p) => {
    const { what } = p, old = s.published.findLast((q) => q.year < s.year && q.what.t === what.t && (what.t !== 'signs' || (q.what.t === 'signs' && q.what.script === what.script)));
    const n = (x: typeof p): number => Number(/^\d+/.exec(x.text.text)?.[0] ?? 0);
    if (what.t === 'signs' && old) return `the signs of ${/script \S+/.exec(p.text.text)?.[0] ?? 'that script'} once more, ${n(p) === n(old) ? `still ${inFigures(n(p))}` : n(p) < n(old) ? `${inFigures(n(p))} of them now, which is fewer` : `${inFigures(n(p))} of them now`}`;
    return p.text.text.replace(/^(A|An|The) /, (x) => x.toLowerCase()).replace(/^\d+/, (x) => inFigures(Number(x)));
  });
  return [{ text: `The committee has had before it ${papers.length > 1 ? `${papers.slice(0, -1).join('; ')}; and ${papers.at(-1)!}` : papers[0]!}. ${mine[before % mine.length]!}` }];
}

/** What a spring has to say that others have not. */
function milestones(t: Table, s: State): Said[] {
  const out: Said[] = [];
  if (s.gone?.year === s.year) {
    const n = s.evenings.filter((e) => e.evening.when.year === s.year).length;
    out.push({ text: `In your winter account there is an item for tea. ${n === 0 ? 'This winter nobody has drawn on it' : `This winter it stops after ${n === 1 ? 'the first evening' : `${inFigures(n)} evenings`}`}. We have left the line open, since the form is printed that way.` });
    out.push({ text: 'In our card index the language has been moved from the drawer on the left to the drawer on the right. It is the same cabinet.' });
  }
  if (s.year === Math.floor(YEARS / 2)) out.push({ text: `Half of the years are over. The ${inFigures(t.chosen.questions.length)} questions with which we sent you still hang on the wall here.` });
  return out;
}

function money(s: State, g: { weeks: number; pieces: number; print: number }): Said {
  const why = [`${EVERY_YEAR} as every year`, ...(g.pieces > 0 ? [`${inFigures(g.pieces)} for what was found`] : []), ...(g.print > 0 ? [`${inFigures(g.print)} for what was printed`] : [])];
  const over = s.money - g.weeks;
  return { text: `${s.year === YEARS - 1 ? 'The coming summer is the last that we can pay for. There is' : 'For the coming summer there is'} money for ${inFigures(g.weeks)} team-weeks${why.length > 1 ? `, ${list(why)}` : ''}.${over > 0 ? ` With what you did not spend that makes ${s.money}.` : ''}` };
}

function farewell(t: Table, s: State): Said[] {
  const mounds = new Set(s.pits.map((p) => p.mound)).size;
  const squares = s.pits.filter((p) => p.whole > 0).length;
  const n = t.chosen.questions.length;
  return [
    { text: `With this the account is closed: ${several(s.year, 'summer', 'summers')}, ${several(mounds, 'mound', 'mounds')} opened, ${several(squares, 'square', 'squares')} dug, ${several(s.pieces.length, 'inscribed piece', 'inscribed pieces')}${s.evenings.length > 0 ? `, ${several(s.evenings.length, 'evening', 'evenings')} with somebody who still spoke it` : ''}. The spades may stay with your foreman.` },
    { text: `He has telegraphed once more, and this one he has paid for himself: ${goodbye(t, mounds)}. We have not counted the words.` },
    { text: `Now we would like to hear what you make of the ${inFigures(n)} questions. Say of each answer how sure you are. We have learnt to ask.` },
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// The foreman
// ---------------------------------------------------------------------------------------------------------------

const DRY = ['DRY WINTER', 'NO RAIN TO SPEAK OF', 'WINTER DRY WELLS LOW', 'DUST ALL WINTER', 'CLOUDS CAME AND WENT'];
const USUAL = ['RAIN AS USUAL', 'WINTER LIKE OTHERS', 'RAINED WHEN IT SHOULD', 'RAIN NEITHER MUCH NOR LITTLE', 'WINTER OVER'];
const WET = ['MUCH RAIN', 'RAINED THE WHOLE WINTER', 'RIVER IN THE TENTS', 'WET WINTER ROAD GONE', 'STILL RAINING'];
/** A dry winter, but for one night. */
const DRY_BUT = ['DRY BUT FOR ONE NIGHT', 'NO RAIN THEN ALL OF IT', 'DUST THEN A NIGHT OF WATER', 'DRY WINTER ONE BAD NIGHT'];
const CUT = ['GULLIES ON {0}', 'WATER HAS CUT {0}', '{0} BADLY WASHED', 'SLOPES OF {0} OPEN', 'CLOUDBURST ON {0}'];
const CUT_TOO = ['{1} NOT MUCH BETTER', 'ALSO {1}', '{1} THE SAME'];
const CUT_TWO = ['{1} AND {2} NOT MUCH BETTER', 'ALSO {1} AND {2}', '{1} {2} THE SAME'];
const WHOLE = ['MOUNDS AS YOU LEFT THEM', 'NOTHING HAS MOVED', 'MOUNDS STILL THERE', 'NO NEW GULLIES'];
const AND = ['MULES WELL', 'ONE MULE LAME', 'BRING NAILS', 'TENTS MENDED WITH MY SHIRTS', 'COOK MARRIED LOOKING FOR COOK', 'BRING SPADES NOT ADVICE', 'SON HAS LEARNT TO SWIM IN YOUR TRENCH', 'MICE HAVE EATEN THE LABELS NOT THE BOXES', 'COME EARLY'];
/** What the Institute has to say to the bill, spring by spring. */
const BILL = [
  'That is {n} words, and he has let us pay for them.', '{n} words. We have asked him to use the post.', '{n} words. He has answered, by telegraph, that the post is slow.', '{n} words. We have given up.',
  '{n} words, most of which we understand.', '{n} words. The boy at the counter reads them out by now.', '{n} words. They were handed round.', '{n} words. The committee has asked to see this one.', '{n} words. It is his last on our account, and we shall miss it.',
];

/**
 * What the foreman wires in spring. He sees the mounds all winter and says where the rains have been at them. Which pieces lie
 * there now he cannot know, and does not say: writing is not his affair.
 */
function telegram(t: Table, s: State): Said {
  const summer = s.year + 1;
  const of = (from: readonly string[], key: string): string => from[(t.rng.fork('wire', key).int(from.length) + s.year) % from.length]!;
  const wet = rain(t, summer);
  const torn = t.mounds.filter((m) => cloudburst(t, m, summer)).sort((a, b) => b.at.area - a.at.area).slice(0, 3);
  const parts = [of(wet < 0.75 ? (torn.length > 0 ? DRY_BUT : DRY) : wet > 1.25 ? WET : USUAL, 'rain'), torn[0] ? of(CUT, 'cut') : of(WHOLE, 'whole'), ...(torn[1] ? [of(torn[2] ? CUT_TWO : CUT_TOO, 'too')] : []), of(AND, 'and')];
  const wire = parts.join(' STOP ');
  const bill = BILL[(s.year - 1) % BILL.length]!.replace('{n}', inWords(wire.split(' ').length));
  return { text: `Your foreman has telegraphed: ${wire}. ${upper(bill)}`, ...(torn.length > 0 ? { said: torn.map((x) => x.name) } : {}) };
}

/** The last thing he wires. He has not read a word of it in all these years, and nobody has told him what it says. */
function goodbye(t: Table, opened: number): string {
  const shut = t.mounds.length - opened;
  const left = shut === 0 ? 'NO MOUND LEFT THAT WE HAVE NOT WOKEN' : shut === 1 ? 'ONE MOUND WE NEVER TOUCHED' : `${inWords(shut).toUpperCase()} MOUNDS WE NEVER TOUCHED`;
  return ['THANKS FOR THE SPADES', 'THEY WERE MINE', left, shut === 0 ? 'I GO PAST THEM ALL' : 'I GO PAST AND LOOK THE OTHER WAY', 'IF YOU FIND OUT WHAT IT SAYS TELL ME'].join(' STOP ');
}

// ---------------------------------------------------------------------------------------------------------------
// Others
// ---------------------------------------------------------------------------------------------------------------

/** How long ago it was, as a family says it. */
const ancestor = (years: number): string =>
  years < 70 ? 'My grandfather was in your country as a young man.' : years < 110 ? `My grandfather's grandfather was in your country as a young man.` : `One of our people, ${inFigures(Math.round(years / 30))} generations ago, was in your country as a young man.`;

/** One of the visitors had a family, and the family had a drawer. */
function family(t: Table, s: State): LetterState | undefined {
  const r = t.rng.fork('post');
  if (s.year !== r.fork('drawer').between(3, 6) || t.chosen.notebooks.length === 0) return undefined;
  const k = r.fork('whose').int(t.chosen.notebooks.length);
  const more = secondNotebook(t.assay, t.chosen.notebooks[k]!);
  if (more.words.length < 12) return undefined;
  const ago = t.world.history.options.presentYear - t.chosen.notebooks[k]!.year;
  const source = s.sources.length;
  s.sources.push({ kind: 'notebook', title: `Second notebook of the same hand as notebook ${k + 1}`, about: `Sent by the family. ${more.words.length} words, in the same writing, with a shopping list on the last page.`, notebook: -2 });
  for (const w of more.words) s.words.push({ source, form: w.heard, means: w.concept, topic: w.topic });
  return {
    year: s.year, from: 'family',
    text: [
      { text: `${ancestor(ago)} We knew that he had written something down there, but the family had only ${ago < 200 ? 'the watch' : 'a story about a mule'}.` },
      { text: `${ago < 200 ? 'When we emptied the house this winter there was a second notebook behind a drawer' : 'When the floor of the old house was taken up this winter there was a second notebook under it'}. ${Words(more.words.length)} words. Nobody here can say what they are good for. If you can, keep it.` },
    ],
  };
}

/** A class of nine and ten years old asks once, has something to tell a year later, and asks once more when they are none. */
function teacher(t: Table, s: State, last: boolean): LetterState | undefined {
  const near = t.mounds[0]!;
  const asked = s.letters.find((l) => l.from === 'teacher')?.year;
  if (asked === undefined && s.year === t.rng.fork('post').fork('teacher').between(2, 8))
    return {
      year: s.year, from: 'teacher',
      text: [
        { text: 'I teach children of nine and ten. My class has read about you in the paper and has a question.' },
        { text: 'They want to know what the people of the mounds called the one that is nearest to us. On the map it is {0}. Is that an old name, or did we give it?', said: [near.name] },
        { text: 'You need not answer. They have already voted.' },
      ],
    };
  if (asked !== undefined && s.year === asked + 1 && !last)
    return {
      year: s.year, from: 'teacher',
      text: [
        { text: 'It is the teacher. I am to write that nobody here is cross because there was no answer.' },
        { text: 'In the room beside ours the smallest have been learning their letters this winter. They say them all in a row, to a verse that means nothing, and whoever is stopped in the middle has to go back to the beginning. One hears it through the wall. My own have been able to read for years, and when I ask one of them which letter comes after which, his lips say the verse.' },
        { text: 'One of them wished to know whether the children of the mounds had to do that too. I said that somebody will have made them.' },
      ],
    };
  if (asked === undefined || !last || s.year - asked < 2) return undefined;
  return {
    year: s.year, from: 'teacher',
    text: [
      { text: `I wrote to you ${inFigures(s.year - asked)} years ago about {0}. The children who voted are ${inFigures(s.year - asked + 9)} and ${inFigures(s.year - asked + 10)} now, and one of them asks whether the answer is still to be had.`, said: [near.name] },
      { text: 'The others say that they knew it all along. They do not agree on what.' },
    ],
  };
}

/** Whoever prints a text has readers, and one of them can count. What he has seen is there: he has only looked at the signs. */
function postmaster(s: State, desk: () => Desk): LetterState | undefined {
  const what = s.published.find((p) => p.year === s.year && p.what.t === 'signs')?.what;
  if (what?.t !== 'signs') return undefined;
  const before = s.letters.filter((l) => l.from === 'reader').length;
  if (before >= 2 || s.published.some((p) => p.year < s.year && p.what.t === 'signs' && p.what.piece === what.piece && p.what.block === what.block)) return undefined;
  const d = desk();
  const lines = (d.evidence.pieces[what.piece]?.blocks[what.block]?.lines ?? []).map((l) => l.map((i) => d.signs.typeOf[i] ?? -1).filter((x) => x >= 0));
  const all = lines.flat();
  if (all.length < 20) return undefined;
  const same = twice(lines);
  const name = (type: number): string => d.signs.types[type]?.name ?? '?';
  const count = `In the text that you have printed there are ${all.length} signs, and ${inFigures(new Set(all).size)} of them are different.`;
  const seen = same
    ? `${upper(list(same.signs.map(name)))} stand side by side in line ${same.at[0] + 1}, and once more in ${same.at[1] === same.at[0] ? 'the same line' : `line ${same.at[1] + 1}`}.`
    : `The one you call ${name(most(all))} comes ${inFigures(all.filter((x) => x === most(all)).length)} times.`;
  return {
    year: s.year, from: 'reader',
    text:
      before === 0
        ? [
            { text: 'I had a post office for forty years and have no learning, but I have sorted a great deal that I could not read.' },
            { text: `${count} ${seen} ${same ? 'My wife says the printer has made a mistake. I say they wrote it twice because they needed it twice.' : 'If that were a letter office, I would look there first.'}` },
            { text: 'If you know this already, throw the letter away. I have a copy.' },
          ]
        : [{ text: 'It is the postmaster again.' }, { text: `${count} ${seen}` }, { text: 'My wife has begun to count them too. We do not always agree.' }],
  };
}

const most = (xs: readonly number[]): number => {
  const n = new Map<number, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
};

/** The longest row of three signs or more that stands in a text twice, and the lines in which it begins. */
function twice(lines: readonly (readonly number[])[]): { signs: number[]; at: [number, number] } | undefined {
  let best: { signs: number[]; at: [number, number] } | undefined;
  for (let k = 3; k <= 8; k++) {
    const met = new Map<string, { line: number; from: number }>();
    let found: typeof best;
    lines.forEach((l, line) => {
      for (let from = 0; from + k <= l.length; from++) {
        const signs = l.slice(from, from + k);
        // The same sign over and over is a row of strokes, not a word.
        if (new Set(signs).size < 3) continue;
        const key = signs.join(' ');
        const old = met.get(key);
        if (!old) met.set(key, { line, from });
        else if (!found && (old.line !== line || from >= old.from + k)) found = { signs, at: [old.line, line] };
      }
    });
    if (!found) break;
    best = found;
  }
  return best;
}

/** What the rival writes, letter by letter: the first and the last sentence, and what there is to say when nothing is to be said. */
const RIVAL = {
  begins: [
    'I have read your paper twice, the second time with a pencil.', 'Your new list has come. I have laid it beside the old one, and mine beside both.', 'I had meant not to write this year. Then I read your list.',
    'By now I read you before I read my own proofs. That is not a compliment, it is a habit.', 'The pencil once more.', 'My students ask whether we are friends. I have said that we have the same signs.',
  ],
  nothing: [
    'I have worked through your signs with the texts you printed. I can add nothing and I can take nothing away. That is rarer than you may think.',
    'I have looked for a week and found nothing. I write so that you do not take it for silence.', 'Nothing again. It begins to annoy me.', 'I have nothing against it. The porter has asked whether I am ill.',
  ],
  words: ['I print it in autumn. Better you hear it from me.', 'It is with the printer. You may still be quicker.', 'You will find it in a footnote of mine, and yourself in the same one.', 'I print that too. Somebody has to disagree with you, or nobody reads either of us.'],
  none: ['I have fewer texts than you, and I know it. I still think so.', 'You have the clay, and I have only your drawings of it. Look once more.', 'One of us is wrong. I should like to know which before I retire.', 'I would not swear to it. But I would not swear to yours either.'],
};

/** A letter from the rival, when they have worked through what was printed. */
export function rivalLetter(s: State, d: Desk, found: Found): LetterState {
  const mine = found.values.filter((v) => v[2] >= 0.3).sort((a, b) => b[2] - a[2]);
  const otherwise = mine.filter(([type, form]) => {
    const v = s.values.get(type)?.value;
    return v?.t === 'sound' && v.form !== form;
  });
  const fresh = mine.filter(([type]) => !s.values.has(type));
  const show = [...otherwise.slice(0, 5), ...fresh.slice(0, 5)];
  const nameOf = (type: number): string => d.signs.types[type]?.name ?? '?';
  const text: Said[] = [];
  const before = s.letters.filter((l) => l.from === 'rival').length;
  const of = (from: readonly string[]): string => from[before % from.length]!;
  if (show.length === 0) text.push({ text: of(RIVAL.nothing) });
  else {
    text.push({ text: of(RIVAL.begins) });
    if (otherwise.length > 0) text.push({ text: `${otherwise.length === 1 ? 'One of your signs I would read' : `${Words(Math.min(5, otherwise.length))} of your signs I would read`} otherwise: ${otherwise.slice(0, 5).map(([type, form]) => `${nameOf(type)} as ${scholar(form)}`).join(', ')}.` });
    if (fresh.length > 0) text.push({ text: `And some you have left open: ${fresh.slice(0, 5).map(([type, form]) => `${nameOf(type)} could be ${scholar(form)}`).join(', ')}.` });
    const words = found.equations.filter((q) => q.known !== undefined && q.sure > 0.5).slice(0, 2);
    if (words.length > 0) text.push({ text: `With that I get ${words.map((q) => `"${english(s.words[q.known!]!.means)}"`).join(' and ')} where I would expect them. ${of(RIVAL.words)}` });
    else text.push({ text: of(RIVAL.none) });
  }
  return { year: s.year, from: 'rival', text, ...(show.length > 0 ? { reading: show.map(([type, form]) => ({ sign: nameOf(type), form })) } : {}) };
}
