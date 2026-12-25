/** What the pages of the end are made of, worked out from `Reveal` and the last view. Without a browser. */
import type { ChronicleReveal, MoundView, QuestionReveal, Reveal, SignReveal, View } from '../../../game/types.ts';
import { hundred } from './chances.ts';

export interface Turn {
  /** What stands at the foot of the page. */
  chapter: 'The answers' | 'The questions' | 'The signs' | 'The country' | 'The story' | 'The papers' | 'The house' | 'What is left';
  question?: number;
}

/** The openings in their order. What there is nothing of has no page: no papers, no story if none was told. */
export function turns(r: Pick<Reveal, 'questions' | 'signs' | 'chronicle' | 'story' | 'fates'>): Turn[] {
  return [
    { chapter: 'The answers' },
    ...r.questions.map((_, question): Turn => ({ chapter: 'The questions', question })),
    ...(r.signs.some((s) => s.yours) ? [{ chapter: 'The signs' } as const] : []),
    ...(r.chronicle.length > 0 ? [{ chapter: 'The country' } as const] : []),
    ...(r.story.length > 0 ? [{ chapter: 'The story' } as const] : []),
    ...(r.fates.length > 0 ? [{ chapter: 'The papers' } as const] : []),
    { chapter: 'The house' },
    { chapter: 'What is left' },
  ];
}

/** What was given to the answer that was true, in whole hundredths. */
export const gave = (q: Pick<QuestionReveal, 'chances' | 'truth'>): number => hundred(q.chances)[q.truth]!;

/** The player's chart: only signs with a value of theirs, the ones used most first. */
export const chart = (signs: readonly SignReveal[]): SignReveal[] => signs.filter((s) => s.yours).sort((a, b) => b.uses - a.uses || a.type - b.type);

/** The mound on which most was dug, and the year in which its layers that one knows best were lived in. */
export function dugMost(v: Pick<View, 'mounds' | 'contexts' | 'layers'>, chronicle: readonly ChronicleReveal[]): { town: ChronicleReveal; year: number } | undefined {
  const dug = (c: ChronicleReveal): number => v.mounds[c.mound]!.pits.reduce((n, p) => n + p.contexts.length, 0);
  const town = [...chronicle].sort((a, b) => dug(b) - dug(a) || a.mound - b.mound)[0];
  if (!town) return undefined;
  const label = new Map(v.layers.map((l) => [l.label, l.contexts.length]));
  // Grass, wind and rain are no year of a town.
  const lived = town.layers.filter((l) => /^(lived|struck|burnt|shaken)/.test(l.what));
  const best = [...(lived.length > 0 ? lived : town.layers)].sort((a, b) => (label.get(b.label) ?? 0) - (label.get(a.label) ?? 0) || a.from - b.from)[0]!;
  return { town, year: Math.round((best.from + best.to) / 2) };
}

/**
 * The layers that cannot have lain where the player had them. Two of them quarrel if the upper one had ended before the lower one
 * began; whoever quarrels with most is taken out, until nobody quarrels any more. Layers that overlap in time are in order either way.
 */
export function misplaced(layers: ChronicleReveal['layers']): Set<number> {
  const out = new Set<number>();
  const quarrel = (a: number, b: number): boolean => {
    const [upper, lower] = a < b ? [layers[a]!, layers[b]!] : [layers[b]!, layers[a]!];
    return a !== b && upper.to < lower.from;
  };
  for (;;) {
    let worst = -1;
    let most = 0;
    for (let i = 0; i < layers.length; i++) {
      if (out.has(i)) continue;
      const n = layers.reduce((sum, _, k) => sum + (out.has(k) || !quarrel(i, k) ? 0 : 1), 0);
      if (n > most) [worst, most] = [i, n];
    }
    if (worst < 0) return out;
    out.add(worst);
  }
}

export interface Plan {
  /** Left, top, width and height in squares. */
  box: [number, number, number, number];
  /** Rows of the mound: x, y, length. */
  rows: [number, number, number][];
}

/** The outline of a mound as rows of squares, cut to where the mound is. */
export function planOf(m: Pick<MoundView, 'w' | 'h' | 'relief'>, least = 0.25): Plan {
  const rows: Plan['rows'] = [];
  let [x0, y0, x1, y1] = [m.w, m.h, 0, 0];
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      if (!(m.relief[y * m.w + x]! > least)) continue;
      const from = x;
      while (x + 1 < m.w && m.relief[y * m.w + x + 1]! > least) x++;
      rows.push([from, y, x - from + 1]);
      [x0, y0, x1, y1] = [Math.min(x0, from), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
    }
  return rows.length === 0 ? { box: [0, 0, m.w, m.h], rows } : { box: [x0, y0, x1 - x0, y1 - y0], rows };
}

/** A curve as the points of a line in a field of 100 by 100, stepped where every step is a person. */
export function curve(points: readonly (readonly [number, number])[], from: number, to: number, most: number, steps: boolean): string {
  const x = (year: number): string => ((100 * (year - from)) / (to - from)).toFixed(2);
  const y = (n: number): string => (100 - (100 * n) / most).toFixed(2);
  let d = '';
  let last: number | undefined;
  for (const [year, n] of points) {
    if (year < from || year > to) continue;
    d += last === undefined ? `M${x(year)} ${y(n)}` : steps ? `H${x(year)}V${y(n)}` : `L${x(year)} ${y(n)}`;
    last = n;
  }
  return d;
}

/** The number of speakers in a year. */
export const spokeIn = (points: readonly (readonly [number, number])[], year: number): number => {
  let n = points[0]?.[1] ?? 0;
  for (const [y, k] of points) if (y <= year) n = k;
  return n;
};

export const thousands = (n: number): string => (n >= 10000 ? n.toLocaleString('en') : String(n)).replace(/,/g, '\u2009');
