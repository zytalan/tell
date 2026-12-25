/** The words of a set of texts as a table, and the puzzle made of them and of the words that are known. */
import { commonness, isCounted } from './common.ts';
import { LIVED, type Puzzle, type PuzzleKnown, type PuzzleWord, type ScriptGuess } from './solve.ts';
import { keyOf } from './texts.ts';
import type { Form } from '../tongue/types.ts';
import type { Evidence, KnownId, MoundId, Text, TypeId } from './types.ts';

export interface Entry {
  key: string;
  types: TypeId[];
  count: number;
  /** Uses by mound. */
  mounds: Map<MoundId, number>;
  pieces: Set<number>;
  /** Uses next to a figure in the same line, at the beginning of a text, at the end. */
  counted: number;
  first: number;
  last: number;
}

export { commonness } from './common.ts';

/** All words that are whole and are neither figures nor pictures. */
export function lexis(texts: readonly Text[]): Entry[] {
  const table = new Map<string, Entry>();
  for (const t of texts)
    t.words.forEach((w, i) => {
      if (w.figure || w.picture || w.types.length === 0 || w.types.includes(-1)) return;
      const key = keyOf(w.types);
      let e = table.get(key);
      if (!e) table.set(key, (e = { key, types: w.types, count: 0, mounds: new Map(), pieces: new Set(), counted: 0, first: 0, last: 0 }));
      e.count++;
      e.mounds.set(t.mound, (e.mounds.get(t.mound) ?? 0) + 1);
      e.pieces.add(t.piece);
      const a = t.words[i - 1], b = t.words[i + 1];
      if ((a?.figure && a.line === w.line) || (b?.figure && b.line === w.line)) e.counted++;
      if (i === 0) e.first++;
      if (i === t.words.length - 1) e.last++;
    });
  return [...table.values()].sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
}

export interface PuzzleOptions {
  kind: ScriptGuess;
  /** Only so many words of the texts, the most frequent first. */
  most?: number;
  /** Equations somebody is sure of. */
  anchors?: { key: string; known?: KnownId; mound?: MoundId }[];
  /** Which lists of words to use; all, if left out. */
  sources?: readonly number[];
  /** What words mean, by their key: how likely each meaning is. */
  means?: ReadonlyMap<string, ReadonlyMap<string, number>>;
  /** What signs say, as far as somebody is sure of it. */
  fixed?: ReadonlyMap<TypeId, Form>;
}

/** Beside figures stand what is counted, the measures it is counted in, and the years, months and days of a date. */
const DATED: Readonly<Record<string, number>> = { year: 0.7, month: 0.6, day: 0.5, measure: 0.8, pound: 0.8, ounce: 0.8, 'f:total': 0.8, 'f:quant:all': 0.2 };
const besideFigures = (means: string): number => DATED[means] ?? (isCounted(means) ? 0.45 : 0.04);

export interface Laid {
  puzzle: Puzzle;
  /** Sign numbers of the puzzle to types of the sign list, and back. */
  types: TypeId[];
  signOf: Map<TypeId, number>;
  entries: Entry[];
  /** What each known word of the puzzle is: a word of the evidence or the name of a mound. */
  known: ({ known: KnownId } | { mound: MoundId })[];
}

export function layOut(e: Evidence, entries: readonly Entry[], o: PuzzleOptions): Laid {
  const signOf = new Map<TypeId, number>();
  const types: TypeId[] = [];
  const kept = entries.filter((x) => x.types.length >= 1 && x.types.length <= 12).slice(0, o.most ?? 900);
  const words: PuzzleWord[] = kept.map((x) => {
    const signs = x.types.map((t) => {
      let s = signOf.get(t);
      if (s === undefined) {
        signOf.set(t, (s = types.length));
        types.push(t);
      }
      return s;
    });
    return { key: x.key, signs, count: x.count, counted: x.counted, at: new Map([...x.mounds].map(([m, n]) => [m, n / x.count])) };
  });
  const lists = o.sources ?? e.sources.map((s) => s.id);
  const place = new Map(lists.map((s, i) => [s, i]));
  const known: PuzzleKnown[] = [];
  const back: Laid['known'] = [];
  const meanings = new Map<string, number>();
  for (const w of e.words) {
    const source = place.get(w.source);
    if (source === undefined || w.form.length === 0 || w.form.length > 14) continue;
    if (!meanings.has(w.means)) meanings.set(w.means, meanings.size);
    known.push({ source, form: w.form, share: commonness(w.means), counted: besideFigures(w.means), means: meanings.get(w.means)! });
    back.push({ known: w.id });
  }
  // The names of the mounds come from the mouth of the speaker and share the fate of their words.
  const speaker = place.get(e.sources.find((s) => s.kind === 'speaker')?.id ?? -1) ?? lists.length;
  for (const m of e.mounds)
    if (m.name !== undefined && m.name.length <= 16) {
      known.push({ source: speaker, form: m.name, share: 0, mound: m.id });
      back.push({ mound: m.id });
    }
  if (o.means) {
    const saying = new Map<string, number[]>();
    e.words.forEach((w) => {
      const j = back.findIndex((b) => 'known' in b && b.known === w.id);
      if (j >= 0) (saying.get(w.means) ?? saying.set(w.means, []).get(w.means)!).push(j);
    });
    for (const w of words) {
      const m = o.means.get(w.key);
      if (!m) continue;
      const meant = new Map<number, number>();
      for (const [c, x] of m) for (const j of saying.get(c) ?? []) meant.set(j, (meant.get(j) ?? 0) + (x * LIVED) / Math.sqrt(saying.get(c)!.length));
      if (meant.size > 0) w.meant = [...meant].map(([known, x]) => ({ known, p: x }));
    }
  }
  const anchors = (o.anchors ?? []).flatMap((a) => {
    const word = words.findIndex((w) => w.key === a.key);
    const k = back.findIndex((b) => ('known' in b ? b.known === a.known : b.mound === a.mound));
    return word >= 0 && k >= 0 ? [{ word, known: k }] : [];
  });
  return { puzzle: { signs: types.length, words, known, sources: Math.max(lists.length, speaker + 1), kind: o.kind, anchors, fixed: [...(o.fixed ?? [])].flatMap(([t, form]) => (signOf.has(t) && form !== '' ? [{ sign: signOf.get(t)!, form }] : [])) }, types, signOf, entries: kept, known: back };
}
