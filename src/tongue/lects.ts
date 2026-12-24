/**
 * Who speaks what: one lect for every stretch of time in which a community kept to one language, and how the lects descend
 * from each other. All of it follows from the history.
 */
import type { CommId, History } from '../history/types.ts';
import { lastAtOrBefore } from '../kernel/index.ts';
import type { LectInfo } from './store.ts';
import type { LectId } from './types.ts';

/** Founders were already speaking when the history begins, so that its first languages have a past. */
export const DAWN = -1500;

export interface Spoken {
  from: number;
  lect: LectId;
}

export interface Lects {
  infos: LectInfo[];
  /** By community: its languages in the order of time. */
  spoken: Spoken[][];
}

export function lectsOf(history: History, presentYear: number): Lects {
  const lost = new Map(history.silence.map((s) => [s.comm, s.lost]));
  const stretches = history.communities.flatMap((c) =>
    c.speech.map((s, k) => {
      const next = c.speech[k + 1];
      // The last year with speakers. In the year of a shift the children already speak the new language.
      const died = next ? next.from - 1 : c.died >= 0 ? c.died - 1 : c.id === history.last ? -1 : (lost.get(c.id) ?? presentYear);
      return { comm: c.id, born: s.from, died: died < 0 ? -1 : Math.max(died, s.from), source: s.t === 'shift' ? s.of! : c.parent, span: s, k };
    }),
  );
  stretches.sort((a, b) => a.born - b.born || a.comm - b.comm);

  const infos: LectInfo[] = [];
  const spoken: Spoken[][] = history.communities.map(() => []);
  const speechOf = (comm: CommId, year: number): LectId => {
    const list = spoken[comm]!;
    const i = lastAtOrBefore(list, year, (s) => s.from);
    if (i < 0) throw new Error(`people ${comm} has no language in ${year}`);
    return list[i]!.lect;
  };
  for (const s of stretches) {
    const id = infos.length;
    const founder = s.source < 0;
    const parent = founder ? -1 : speechOf(s.source, s.born);
    const info: LectInfo = { id, parent, family: founder ? id : infos[parent]!.family, comm: s.comm, born: founder ? DAWN : s.born, died: s.died };
    if (s.k > 0) info.substrate = { lect: speechOf(s.comm, s.born - 1), strength: s.span.substrate ?? 0.1 };
    infos.push(info);
    spoken[s.comm]!.push({ from: info.born, lect: id });
  }
  return { infos, spoken };
}

/** Year in which the ways of two lects parted; -Infinity for lects of different families. */
export function parting(infos: readonly LectInfo[], a: LectId, b: LectId): number {
  if (infos[a]!.family !== infos[b]!.family) return -Infinity;
  let year = Infinity;
  // Parents have lower numbers than their daughters, so the younger one always climbs.
  while (a !== b) {
    if (a > b) {
      year = Math.min(year, infos[a]!.born);
      a = infos[a]!.parent;
    } else {
      year = Math.min(year, infos[b]!.born);
      b = infos[b]!.parent;
    }
  }
  return year;
}
