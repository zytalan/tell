/**
 * The seven answers of the automatic player. Three kinds of question can be weighed without reading a line: whose pots lie at the
 * bottom of a mound, whether two lists of words are of one family and since when, and whether the last floors were burnt. To all
 * others it says that one answer is as good as the next, for that is how much it knows.
 */
import { dexp } from '../kernel/index.ts';
import { similarity } from '../tongue/phon/index.ts';
import type { LayerView, MoundView, QuestionView, SourceView, View } from './types.ts';

export function answers(v: View): number[][] {
  return v.questions.map((q) => {
    const text = q.text.text;
    const odds = text.startsWith('Another people lived at') ? pots(v, q) : text.includes('are they related') ? kin(v, q) : text.startsWith('Why were the towns given up') ? end(v, q) : undefined;
    return odds ?? q.options.map(() => 1);
  });
}

const mound = (v: View, said: string | undefined): MoundView | undefined => v.mounds.find((m) => m.name === said);

/** The share that each ware has of the sherds of a layer. */
function shares(l: LayerView): Map<number, number> {
  const all = l.sherds.reduce((n, x) => n + x.count, 0);
  return new Map(l.sherds.map((x) => [x.ware, x.count / Math.max(1, all)]));
}
/** The part of the pots that two layers have in common, from 0 to 1. */
function common(a: LayerView, b: LayerView): number {
  const y = shares(b);
  return [...shares(a)].reduce((n, [ware, x]) => n + Math.min(x, y.get(ware) ?? 0), 0);
}
/** With fewer sherds than these a layer says nothing about shares. */
const ENOUGH = 40;
/** Below this two layers are of different people, above that of the same. */
const STRANGE = 0.3;
const SAME = 0.55;

/** Who lived here first: those who had the same pots elsewhere. */
function pots(v: View, q: QuestionView): number[] | undefined {
  const here = mound(v, q.text.said?.[0]);
  const rich = (m: MoundView): LayerView[] => m.layers.flatMap((id) => v.layers.filter((l) => l.id === id && l.sherds.reduce((n, x) => n + x.count, 0) >= ENOUGH));
  const mine = here ? rich(here) : [];
  if (mine.length < 2) return undefined;
  const top = mine[0]!;
  // The lowest layers that are least like the uppermost one.
  const low = mine.slice(1).filter((l) => common(l, top) < STRANGE).at(-1);
  return q.options.map((o) => {
    const there = mound(v, o.said?.[0]);
    if (there) return low ? dexp(6 * Math.max(0, ...rich(there).map((l) => common(low, l)))) : 0.5;
    // That they were the same people is likelier where nothing ever changed.
    return o.text.startsWith('The same people') ? (low ? 1.5 : 6) : 1.5;
  });
}

/** Of the words of two languages that were one so many years ago, the part that still sounds alike beyond chance, and of two that never were. Counted over the lists of five countries. */
const ALIKE: readonly (readonly [years: number, part: number])[] = [[1000, 0.72], [2500, 0.48], [4000, 0.2], [6000, 0.08]];
const NEVER = 0.02;
const SPREAD = 0.04;
const EAR = 0.68;

/** Words of one meaning that sound alike, less those of different meanings that do so by accident. */
export function akin(a: SourceView, b: SourceView): { part: number; words: number } {
  const other = new Map(b.words.map((w) => [w.means, w.form])), both = a.words.filter((w) => other.has(w.means));
  const alike = both.filter((w) => similarity(w.form, other.get(w.means)!) >= EAR).length;
  let chance = 0;
  both.forEach((w, i) => { for (let k = 1; k <= 5; k++) if (similarity(w.form, other.get(both[(i + 7 * k) % both.length]!.means)!) >= EAR) chance += 0.2; });
  return { part: both.length === 0 ? 0 : Math.max(0, alike - chance) / both.length, words: both.length };
}

function kin(v: View, q: QuestionView): number[] | undefined {
  const of = [...q.text.text.matchAll(/notebook (\d+)|the last speaker/g)].map((m) => v.sources.find((s) => (m[1] === undefined ? s.kind === 'speaker' : s.title.startsWith(`Notebook ${m[1]}`))));
  if (!of[0] || !of[1]) return undefined;
  const { part, words } = akin(of[0], of[1]);
  if (words < 20) return undefined;
  const wide = SPREAD + 0.5 / Math.sqrt(words);
  return q.options.map((o) => {
    const years = Number(/about (\d+) years/.exec(o.text)?.[1] ?? 0), x = (part - (ALIKE.find(([y]) => y === years)?.[1] ?? NEVER)) / wide;
    return 0.05 + dexp((-x * x) / 2);
  });
}

/** Strangers from the sea leave ash over the last floors, everybody else leaves floors. */
function end(v: View, q: QuestionView): number[] | undefined {
  const last = v.mounds.flatMap((m) => {
    const l = m.layers.map((id) => v.layers.find((x) => x.id === id)!).find((x) => x.contexts.some((c) => v.contexts[c]!.floors > 0 || v.contexts[c]!.ash === 'much'));
    return l ? [l.contexts.some((c) => v.contexts[c]!.ash === 'much')] : [];
  });
  if (last.length < 3) return undefined;
  const burnt = last.filter(Boolean).length / last.length;
  return q.options.map((o) => (o.text.startsWith('Strangers came from the sea') ? 0.2 + 5 * burnt * burnt : 1));
}
