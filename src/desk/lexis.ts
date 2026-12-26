/** The words of a set of texts as a table. */
import { keyOf } from './texts.ts';
import type { MoundId, Text, TypeId } from './types.ts';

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
