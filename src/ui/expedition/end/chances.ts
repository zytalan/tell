/** Chances that together are always a hundred, what one calls them, and what in the dig belongs to a question. Without a browser. */
import type { Fact, MoundId } from '../../../desk/types.ts';
import type { MoundView, QuestionView, View } from '../../../game/types.ts';

export const even = (n: number): number[] => Array.from({ length: n }, () => 1 / n);

/** One line is drawn to a length. The others share what is left as they did before; if nothing was theirs, equally. */
export function pull(chances: readonly number[], i: number, to: number): number[] {
  const mine = Math.min(1, Math.max(0, to));
  const rest = chances.reduce((sum, x, k) => (k === i ? sum : sum + x), 0);
  return chances.map((x, k) => (k === i ? mine : rest > 1e-9 ? (x / rest) * (1 - mine) : (1 - mine) / (chances.length - 1)));
}

/** Whole numbers that add up to a hundred: what is lost in rounding goes to those that lost most. */
export function hundred(chances: readonly number[]): number[] {
  const sum = chances.reduce((a, b) => a + b, 0) || 1;
  const exact = chances.map((x) => (100 * x) / sum);
  const out = exact.map(Math.floor);
  const lost = exact.map((x, i) => ({ i, by: x - Math.floor(x) })).sort((a, b) => b.by - a.by || a.i - b.i);
  for (let k = 0, left = 100 - out.reduce((a, b) => a + b, 0); k < left; k++) out[lost[k % lost.length]!.i]!++;
  return out;
}

/** What one would say who has spread his hundred like this. */
export function verdict(chances: readonly number[]): string {
  const [a = 0, b = 0] = [...chances].sort((x, y) => y - x);
  if (a >= 0.9) return 'as good as certain';
  if (a < 1.5 / chances.length) return 'no idea';
  if (a >= 0.7) return 'hardly a doubt';
  if (b >= 0.3 && a + b >= 0.75) return 'one of two';
  return a >= 0.5 || a >= 2 * b ? 'rather this than that' : 'a leaning, no more';
}

/** The mounds a question names, those of the sentence before those of its answers. More than a few are none. */
export function placesOf(v: Pick<View, 'mounds'>, q: Pick<QuestionView, 'text' | 'options'>, most = 3): MoundView[] {
  const by = new Map(v.mounds.map((m) => [m.name, m]));
  const named = (said: readonly string[] | undefined): MoundView[] => (said ?? []).flatMap((n) => by.get(n) ?? []);
  const first = [...new Set(named(q.text.said))];
  const then = [...new Set(q.options.flatMap((o) => named(o.said)))].filter((m) => !first.includes(m) && m.pits.length > 0);
  return first.length + then.length <= most ? [...first, ...then] : first.length > 0 ? first.slice(0, most) : then.slice(0, most);
}

/** A note as one line. */
export const noteText = (f: Fact): string => (f.t === 'note' ? f.text : f.t === 'before' ? `${f.a} is older than ${f.b}${f.why ? `: ${f.why}` : ''}` : `${f.what}: ${f.year}${f.why ? `, ${f.why}` : ''}`);

/** Notes in which one of these mounds is named, by its number as on a label (`4/`) or by its name. */
export function notesAbout(facts: readonly Fact[], mounds: readonly (Pick<MoundView, 'no'> & { called: string })[]): { here: Fact[]; others: Fact[] } {
  const about = (f: Fact): boolean => {
    const text = `${noteText(f)} ${f.t === 'year' ? f.why : ''}`;
    return mounds.some((m) => new RegExp(`(^|[^\\d/])${m.no}/`).test(text) || text.includes(m.called));
  };
  return { here: facts.filter(about), others: facts.filter((f) => !about(f)) };
}

/** What lies at a mound: its layers from above, and those in which it burnt. */
export function layersAt(v: Pick<View, 'contexts'>, m: Pick<MoundView, 'id' | 'pits'>, strata: readonly number[]): { layers: readonly number[]; burnt: number[] } {
  const ash = new Set(m.pits.flatMap((p) => p.contexts.map((c) => v.contexts[c]!)).filter((c) => c.ash === 'much').map((c) => c.layer));
  return { layers: strata, burnt: strata.filter((l) => ash.has(l)) };
}

export type { MoundId };
