/**
 * Spring: what goes into print, and the letters that come of it. The Institute counts what came out of the ground and what was
 * printed, and hears how sure somebody sounds; it never knows whether it is right, and nor does this file.
 */
import { clamp01 } from '../kernel/index.ts';
import { scholar } from '../tongue/phon/index.ts';
import { secondNotebook } from '../ruin/notebooks.ts';
import type { Desk } from './autumn.ts';
import { labelOf } from './layers.ts';
import { AGAIN, EVERY_YEAR, FOR_CONVICTION, FOR_PRINT, MOST_FOR_PIECES, MOST_FOR_PRINT, PIECES_FOR_A_WEEK } from './rules.ts';
import type { LetterState, State } from './state.ts';
import type { Table } from './table.ts';
import type { Found, Publication, Said } from './types.ts';

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inFigures = (n: number): string => COUNT[n] ?? String(n);

export function publish(t: Table, s: State, desk: () => Desk, what: Publication): string | undefined {
  if (!(what.sure >= 0 && what.sure <= 1)) return 'One is as sure as one is, between not at all and quite.';
  let text: Said;
  switch (what.t) {
    case 'signs': {
      const d = desk();
      const sheet = d.signs.scripts[what.script];
      if (!sheet?.blocks.some((b) => b.piece === what.piece && b.block === what.block)) return 'That text is not in that script.';
      const n = [...s.values].filter(([type, v]) => v.value.t === 'sound' && d.signs.types[type]?.script === what.script).length;
      if (n < 5) return 'There is nothing to print yet: fewer than five signs have a sound.';
      text = { text: `${n} signs of script ${sheet.name} with their sounds, and piece ${what.piece + 1} read by them` };
      break;
    }
    case 'kinship': {
      const source = s.sources[what.source];
      const sheet = desk().signs.scripts[what.script];
      if (!source || !sheet) return 'There is no such language on the desk.';
      const how = { mother: 'is the mother of the language of', related: 'is related to the language of', none: 'has nothing to do with the language of' }[what.how];
      text = { text: `The language written in script ${sheet.name} ${how} ${source.kind === 'speaker' ? 'the speaker' : source.title.replace(/^./, (x) => x.toLowerCase())}` };
      break;
    }
    case 'order':
      if (what.layers.length < 3 || what.layers.some((l) => !s.layers[l])) return 'A sequence has at least three layers.';
      text = { text: `A sequence of ${what.layers.length} layers, from ${labelOf(s, what.layers[0]!)} to ${labelOf(s, what.layers.at(-1)!)}` };
      break;
    case 'answer': {
      const q = t.chosen.questions[what.question];
      if (!q || !q.options[what.option]) return 'That was not one of the answers.';
      text = { text: `An answer to question ${what.question + 1}` };
      break;
    }
  }
  s.published = [...s.published, { year: s.year, what, text }];
  if (what.t === 'signs') s.rival = { script: what.script };
  return undefined;
}

/** What a paper is about, as far as the Institute looks: the same thing twice is one thing. */
const subject = (what: Publication): string => (what.t === 'answer' ? `answer ${what.question}` : what.t === 'signs' ? `signs ${what.script}` : what.t === 'kinship' ? `kinship ${what.script} ${what.source}` : 'order');

/** What the Institute sends for the next summer. */
export function grant(s: State): { weeks: number; pieces: number; print: number } {
  const pieces = s.pieces.filter((p) => p.year === s.year).length;
  const now = s.published.filter((p) => p.year === s.year);
  const kinds = new Map<string, number>();
  for (const { what } of now) kinds.set(subject(what), Math.max(kinds.get(subject(what)) ?? 0, what.sure));
  let print = 0;
  for (const [k, sure] of kinds) {
    const before = s.published.some((p) => p.year < s.year && subject(p.what) === k);
    print += (before ? AGAIN : 1) * (FOR_PRINT + FOR_CONVICTION * clamp01((sure - 0.5) * 2));
  }
  const forPieces = Math.min(MOST_FOR_PIECES, Math.floor(pieces / PIECES_FOR_A_WEEK));
  const forPrint = Math.min(MOST_FOR_PRINT, Math.round(print));
  return { weeks: EVERY_YEAR + forPieces + forPrint, pieces: forPieces, print: forPrint };
}

/** The letters that lie on the table when the snow has gone. */
export function letters(t: Table, s: State): void {
  const g = grant(s);
  s.money += g.weeks;
  const found = s.pieces.filter((p) => p.year === s.year).length;
  const now = s.published.filter((p) => p.year === s.year);
  const text: Said[] = [];
  text.push({ text: found === 0 ? 'We have entered this summer with no inscribed pieces.' : `We have entered ${found === 1 ? 'one inscribed piece' : `${inFigures(found)} inscribed pieces`} from this summer.` });
  if (now.length === 0) text.push({ text: s.year === 1 ? 'Nobody expects anything in print after one year.' : 'We have seen nothing in print this year. The committee asks, and we would like to have something to say.' });
  else {
    const bold = now.reduce((a, b) => (b.what.sure > a.what.sure ? b : a));
    text.push({ text: `${now.length === 1 ? 'Your paper has' : 'Your papers have'} been laid before the committee. ${bold.what.sure >= 0.85 ? 'It liked the tone.' : bold.what.sure <= 0.4 ? 'It noted the many reservations.' : 'It had no questions.'}` });
  }
  if (s.year < 10) text.push({ text: `For the coming summer there is money for ${inFigures(g.weeks)} team-weeks.${s.money - g.weeks > 0 ? ` With what you did not spend that makes ${s.money}.` : ''}` });
  s.letters.push({ year: s.year, from: 'institute', text });
  const other = someoneElse(t, s);
  if (other) s.letters.push(other);
}

/** How long ago it was, as a family says it. */
const ancestor = (years: number): string =>
  years < 70 ? 'My grandfather was in your country as a young man.' : years < 110 ? `My grandfather's grandfather was in your country as a young man.` : `One of our people, ${Math.round(years / 30)} generations ago, was in your country as a young man.`;

/** Now and then somebody writes who has nothing to do with it. */
function someoneElse(t: Table, s: State): LetterState | undefined {
  const r = t.rng.fork('post');
  // One of the visitors had a family, and the family had a drawer.
  const drawer = r.fork('drawer').between(3, 6);
  if (s.year === drawer && t.chosen.notebooks.length > 0) {
    const k = r.fork('whose').int(t.chosen.notebooks.length);
    const more = secondNotebook(t.assay, t.chosen.notebooks[k]!);
    if (more.words.length >= 12) {
      const source = s.sources.length;
      s.sources.push({ kind: 'notebook', title: `Second notebook of the same hand as notebook ${k + 1}`, about: `Sent by the family. ${more.words.length} words, in the same writing, with a shopping list on the last page.`, notebook: -2 });
      for (const w of more.words) s.words.push({ source, form: w.heard, means: w.concept, topic: w.topic });
      return {
        year: s.year, from: 'family',
        text: [
          { text: `${ancestor(t.world.history.options.presentYear - t.chosen.notebooks[k]!.year)} We knew that he had written something down there, but the family had only the watch.` },
          { text: `When we emptied the house this winter there was a second notebook behind a drawer. ${more.words.length} words. Nobody here can say what they are good for. If you can, keep it.` },
        ],
      };
    }
  }
  const year = r.fork('teacher').between(2, 8);
  if (s.year === year) {
    const near = t.mounds[0]!;
    return {
      year: s.year, from: 'teacher',
      text: [
        { text: 'I teach children of nine and ten. My class has read about you in the paper and has a question.' },
        { text: 'They want to know what the people of the mounds called the one that is nearest to us. On the map it is {0}. Is that an old name, or did we give it?', said: [near.name] },
        { text: 'You need not answer. They have already voted.' },
      ],
    };
  }
  return undefined;
}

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
  if (show.length === 0) text.push({ text: 'I have worked through your signs with the texts you printed. I can add nothing and I can take nothing away. That is rarer than you may think.' });
  else {
    text.push({ text: 'I have read your paper twice, the second time with a pencil.' });
    if (otherwise.length > 0) text.push({ text: `${otherwise.length === 1 ? 'One of your signs I would read' : `${inFigures(Math.min(5, otherwise.length)).replace(/^./, (x) => x.toUpperCase())} of your signs I would read`} otherwise: ${otherwise.slice(0, 5).map(([type, form]) => `${nameOf(type)} as ${scholar(form)}`).join(', ')}.` });
    if (fresh.length > 0) text.push({ text: `And some you have left open: ${fresh.slice(0, 5).map(([type, form]) => `${nameOf(type)} could be ${scholar(form)}`).join(', ')}.` });
    const words = found.equations.filter((q) => q.known !== undefined && q.sure > 0.5).slice(0, 2);
    if (words.length > 0) text.push({ text: `With that I get ${words.map((q) => `"${s.words[q.known!]!.means.replace(/^f:/, '')}"`).join(' and ')} where I would expect them. I print it in autumn. Better you hear it from me.` });
    else text.push({ text: 'I have fewer texts than you, and I know it. I still think so.' });
  }
  return { year: s.year, from: 'rival', text, ...(show.length > 0 ? { reading: show.map(([type, form]) => ({ sign: nameOf(type), form })) } : {}) };
}
