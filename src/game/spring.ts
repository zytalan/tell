/**
 * Spring: what goes into print, and the money that comes of it. The Institute counts what came out of the ground and what was
 * printed, and hears how sure somebody sounds; it never knows whether it is right, and nor does this file.
 */
import { clamp01 } from '../kernel/index.ts';
import { sameSheet, type Desk } from './autumn.ts';
import { labelOf } from './layers.ts';
import { AGAIN, EVERY_YEAR, FOR_CONVICTION, FOR_PRINT, MOST_FOR_PIECES, MOST_FOR_PRINT, PIECES_FOR_A_WEEK } from './rules.ts';
import type { State } from './state.ts';
import type { Table } from './table.ts';
import type { Publication, Said } from './types.ts';

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inFigures = (n: number): string => COUNT[n] ?? String(n);

export function publish(t: Table, s: State, desk: () => Desk, what: Publication): string | undefined {
  if (!(what.sure >= 0 && what.sure <= 1)) return 'One is as sure as one is, between not at all and quite.';
  let text: Said;
  let first: number | undefined;
  switch (what.t) {
    case 'signs': {
      const d = desk();
      const sheet = d.signs.scripts[what.script];
      if (!sheet?.blocks.some((b) => b.piece === what.piece && b.block === what.block)) return 'That text is not in that script.';
      const n = [...s.values].filter(([type, v]) => v.value.t === 'sound' && d.signs.types[type]?.script === what.script).length;
      if (n < 5) return 'There is nothing to print yet: fewer than five signs have a sound.';
      first = sameSheet(s, d, what.script);
      text = { text: `${n} signs of script ${sheet.name} with their sounds, and with them a reading of piece ${what.piece + 1}` };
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
  s.published = [...s.published, { year: s.year, what, text, ...(first === undefined || !('script' in what) || first === what.script ? {} : { sheet: first }) }];
  if (what.t === 'signs') s.rival = { script: what.script };
  return undefined;
}

/** What a paper is about, as far as the Institute looks: the same thing twice is one thing, and so is one script in two hands. */
const subject = ({ what, sheet }: State['published'][number]): string => (what.t === 'answer' ? `answer ${what.question}` : what.t === 'signs' ? `signs ${sheet ?? what.script}` : what.t === 'kinship' ? `kinship ${what.script} ${what.source}` : 'order');

/** What the Institute sends for the next summer. */
export function grant(s: State): { weeks: number; pieces: number; print: number } {
  const pieces = s.pieces.filter((p) => p.year === s.year).length;
  const now = s.published.filter((p) => p.year === s.year);
  const kinds = new Map<string, number>();
  for (const p of now) kinds.set(subject(p), Math.max(kinds.get(subject(p)) ?? 0, p.what.sure));
  let print = 0;
  for (const [k, sure] of kinds) {
    const before = s.published.some((p) => p.year < s.year && subject(p) === k);
    print += (before ? AGAIN : 1) * (FOR_PRINT + FOR_CONVICTION * clamp01((sure - 0.5) * 2));
  }
  const forPieces = Math.min(MOST_FOR_PIECES, Math.floor(pieces / PIECES_FOR_A_WEEK));
  const forPrint = Math.min(MOST_FOR_PRINT, Math.round(print));
  return { weeks: EVERY_YEAR + forPieces + forPrint, pieces: forPieces, print: forPrint };
}
