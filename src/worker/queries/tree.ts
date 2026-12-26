/**
 * All languages of a world in their families against time: how many spoke each of them, how they parted, went over into one
 * another, borrowed and fell silent, and in which years they were written. And, for the hand that goes over the picture, how
 * one word of the oldest kind was said in each of them.
 */
import { POP_UNIT, SNAPSHOT_YEARS } from '../../history/types.ts';
import { DAWN } from '../../tongue/lects.ts';
import type { LectId, LexemeId } from '../../tongue/index.ts';
import { scholar } from '../../tongue/phon/index.ts';
import { LOAN } from '../../tongue/store.ts';
import { CORE_INDEX, idOf, indexOf } from '../../tongue/tables.ts';
import type { World } from '../../world.ts';
import { patient, query, type Steps } from './query.ts';
import { gloss, Teller } from './teller.ts';
import { scriptsOf } from './writing.ts';

export interface TreeLect {
  id: LectId;
  /** -1 for those with which history begins. */
  parent: LectId;
  /** The first language of its family. */
  family: LectId;
  comm: number;
  /** As its people called themselves when most of them spoke it. */
  name: string;
  born: number;
  /** The last year with speakers, or the present. */
  died: number;
  /** Speakers at every count from `first` on, as long as people were counted. */
  first: number;
  heads: number[];
  /** Where it was spoken: the sine of the latitude, 1 at the northern pole. */
  north: number;
  /** What its people had spoken before they took it up. */
  instead?: LectId;
  /** The years in which it was written. */
  written: [from: number, to: number][];
}

export interface TreeModel {
  dawn: number;
  present: number;
  /** The last year in which people were counted; from then on one knows of a language only until when somebody spoke it. */
  counted: number;
  /** Years from one count to the next. */
  step: number;
  /** By number; a parent comes before its daughters. */
  lects: TreeLect[];
  /**
   * Words that went from one language into another, most first: how many, and the years by which a quarter and by which three
   * quarters of them had. Neighbours lend to each other for thousands of years.
   */
  loans: { from: LectId; to: LectId; words: number; since: number; until: number }[];
  /** The one that is still spoken. */
  last: LectId;
  /** What everybody has a word for, by its name in English: the meanings one can follow through all of them. */
  core: { id: string; text: string }[];
}

/** Fewer words than this do not make a current. */
const CURRENT = 12;

export const tree = patient('scripts', function* (w: World, _: Record<string, never>): Steps<TreeModel> {
  const { history: h, planet: p } = w;
  const { archive, presentYear } = w.tongues;
  const { infos, words } = archive;
  const { endYear } = h.options;

  // One walk through all counts: who lived where, and how many they were.
  const heads = h.communities.map(() => new Map<number, number>());
  const north = h.communities.map(() => [0, 0] as [sum: number, heads: number]);
  for (const s of h.snapshots)
    for (let i = 0; i < s.comm.length; i++) {
      const c = s.comm[i]!;
      if (c < 0) continue;
      const n = s.pop[i]! * POP_UNIT;
      heads[c]!.set(s.year, (heads[c]!.get(s.year) ?? 0) + n);
      const [a, b] = north[c]!;
      north[c] = [a + n * p.grid.z[h.landCells[i]!]!, b + n];
    }

  const lectOf = (l: (typeof infos)[number]): TreeLect => {
    const died = l.died < 0 ? presentYear : l.died;
    const counts = [...heads[l.comm]!].filter(([y]) => y >= l.born && y <= died).sort((a, b) => a[0] - b[0]);
    const most = counts.reduce((a, b) => (b[1] > a[1] ? b : a), counts[0] ?? [Math.max(0, l.born), 0]);
    const [sum, all] = north[l.comm]!;
    return {
      id: l.id, parent: l.parent, family: l.family, comm: l.comm, name: new Teller(w, most[0]).language(l.id).text, born: l.born, died,
      first: counts[0]?.[0] ?? Math.max(0, l.born),
      heads: counts.map(([, n]) => n),
      north: all > 0 ? sum / all : 0,
      ...(l.substrate ? { instead: l.substrate.lect } : {}),
      written: scriptsOf(w, l.id).map((s) => [s.from, s.to] as [number, number]).sort((a, b) => a[0] - b[0]),
    };
  };
  const lects: TreeLect[] = [];
  for (const l of infos) {
    lects.push(lectOf(l));
    yield;
  }

  const currents = new Map<number, number[]>();
  for (let i = 0; i < words.length; i++)
    if (words.kind[i] === LOAN) {
      const key = words.b[i]! * infos.length + words.lect[i]!;
      currents.set(key, [...(currents.get(key) ?? []), words.year[i]!]);
    }
  const loans = [...currents]
    .filter(([, years]) => years.length >= CURRENT)
    .map(([key, years]) => {
      years.sort((a, b) => a - b);
      return { from: Math.floor(key / infos.length), to: key % infos.length, words: years.length, since: years[years.length >> 2]!, until: years[(years.length * 3) >> 2]! };
    })
    .sort((a, b) => b.words - a.words || a.from - b.from || a.to - b.to);

  const core = [...CORE_INDEX].map((i) => ({ id: idOf(i), text: gloss(idOf(i)) })).sort((a, b) => (a.text.toLowerCase() < b.text.toLowerCase() ? -1 : 1));

  return { dawn: DAWN, present: presentYear, counted: endYear, step: SNAPSHOT_YEARS, lects, loans, last: infos.findIndex((l) => l.died < 0), core };
});

/** Years between two looks at which word is the ordinary one. */
const LOOK = 25;

export interface SaidModel {
  /** The meaning in English. */
  text: string;
  /** By language: from which year on it was said how, and whether another word had taken the place of the one before. */
  forms: [year: number, form: string, other: boolean][][];
}

/** How all of them said one thing, from the first year of each to its last: every sound law shows, and every new word. */
export const said = query('tongues', (w: World, { concept }: { concept: string }): SaidModel => {
  const { archive, annals, replay, presentYear } = w.tongues;
  const c = indexOf(concept);
  const text = gloss(concept);
  if (c < 0) return { text, forms: archive.infos.map(() => []) };
  return {
    text,
    forms: archive.infos.map((l) => {
      const died = l.died < 0 ? presentYear : l.died;
      const out: [number, string, boolean][] = [];
      const put = (year: number, form: string, other: boolean): void => {
        if (out.at(-1)?.[1] !== form || other) out.push([year, form, other]);
      };
      // Which word it was, one after the other; then what the laws made of each.
      const turns: { from: number; word: LexemeId | -1 }[] = [];
      for (let y = l.born; y <= died; y += LOOK) {
        const word = annals.wordAt(l.id, c, y);
        if (turns.at(-1)?.word !== word) turns.push({ from: y, word });
      }
      turns.forEach(({ from, word }, i) => {
        if (word < 0) return;
        const to = (turns[i + 1]?.from ?? died + 1) - 1;
        const [form, year] = [archive.words.form[word]!, archive.words.year[word]!];
        const first = replay.evolve(form, l.id, year, from);
        put(from, scholar(first), i > 0);
        for (const s of replay.steps(first, l.id, Math.max(from, year), to)) put(s.year, scholar(s.form), false);
      });
      return out;
    }),
  };
});
