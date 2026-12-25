/** What stands at the head of a letter, and how one says how sure one is. Without a browser. */
import type { LetterView, Publication, Said, View } from '../../../game/types.ts';
import { ordinal } from '../../../worker/play/standing.ts';

/** How sure one is, as one says it and as a chance. */
export const SURE: readonly [number, string][] = [
  [0.2, 'a guess'],
  [0.4, 'it may be so'],
  [0.6, 'more likely than not'],
  [0.8, 'hardly a doubt'],
  [0.95, 'I would swear to it'],
];

/** The words that come nearest to a chance. */
export const howSure = (x: number): string => SURE.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) - 1e-9 ? b : a))[1];

const WHO: Record<LetterView['from'], string> = { institute: 'The Institute', rival: 'A colleague', teacher: 'A teacher', family: 'A family', reader: 'A reader' };

export interface Head {
  who: string;
  /** Only an office numbers its letters. */
  no?: number;
  date: string;
}

/** Nobody knows more about a letter than who wrote it and when: the number is that of the Institute's letters so far. */
export function headOf(all: readonly LetterView[], l: LetterView): Head {
  return { who: WHO[l.from], date: `${ordinal(l.year)} spring`, ...(l.from === 'institute' ? { no: all.filter((x) => x.from === 'institute' && x.id <= l.id).length } : {}) };
}

/** The pile: one lies on top, the others under it, the newest nearest. */
export function pile(all: readonly LetterView[], top: number | undefined): { top: LetterView | undefined; under: LetterView[] } {
  const on = all.find((l) => l.id === top) ?? all.at(-1);
  return { top: on, under: all.filter((l) => l !== on) };
}

/** What has been in print, year by year. */
export function inPrint(v: Pick<View, 'published'>): { year: number; papers: View['published'] }[] {
  const out: { year: number; papers: View['published'] }[] = [];
  for (const p of v.published) {
    if (out.at(-1)?.year !== p.year) out.push({ year: p.year, papers: [] });
    out.at(-1)!.papers.push(p);
  }
  return out;
}

/** What stands behind a title in the list, where the title alone does not say it: which answer it was. */
export const answered = (v: Pick<View, 'questions'>, what: Publication): Said | undefined => (what.t === 'answer' ? v.questions[what.question]?.options[what.option] : undefined);

export const HOW: readonly ['mother' | 'related' | 'none', string][] = [
  ['mother', 'is the mother of'],
  ['related', 'is related to'],
  ['none', 'has nothing to do with'],
];
