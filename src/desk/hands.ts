/**
 * One script in all its hands. The sorting takes wedges in clay and ink on a sherd for two scripts, rightly, for to the eye
 * they are two; `pairs.ts` finds out which of them are one. Here their texts are put into the signs of one of them, so that
 * whatever is worked out is worked out from all texts at once, and is told afterwards for every hand in its own signs.
 */
import { lexis, type Entry } from './lexis.ts';
import { inOne, joinHands, type Hand, type Pairing } from './pairs.ts';
import { sightOf, wordsShown, type PictureSign, type Shown } from './pictures.ts';
import { rowsOf, withoutRows, type FullRow } from './rows.ts';
import { layoutOf, textsOf } from './texts.ts';
import type { Evidence, SignList, Text, TypeId } from './types.ts';

export interface Whole {
  /** The scripts of the sorting that are one, the one that was asked for first. */
  scripts: number[];
  pairings: Pairing[];
  /** The sign that stands for each type that is the same as another one. */
  as: Map<TypeId, TypeId>;
  /** All types of a sign, by the one that stands for it. */
  types: Map<TypeId, TypeId[]>;
  texts: Text[];
  /** Those of them that say something, and the words in them. */
  running: Text[];
  entries: Entry[];
  /** Words that stand beside pictures, and what the pictures seem to be. */
  shown: Map<string, Shown>;
  /** The words as the hands write them, by the word in the signs of the whole. */
  keys: Map<string, string[]>;
  /** The row of signs, put together from the school texts of all hands, and stretches of it whose place is not known. */
  rows: FullRow[];
}

/** One script with all others that are hands of it. `read` tells which texts are looked at. `said`: pairs that somebody has already put down. */
export function wholeOf(e: Evidence, list: SignList, script: number, o: { read?: (t: Text) => boolean; said?: readonly (readonly [TypeId, TypeId])[]; alone?: boolean } = {}): Whole {
  const pictures = new Map<TypeId, PictureSign>();
  const hands: Hand[] = list.scripts
    .filter((s) => s.blocks.length > 0 && (s.id === script || !o.alone))
    .sort((a, b) => Number(b.id === script) - Number(a.id === script) || b.blocks.length - a.blocks.length || a.id - b.id)
    .map((s) => {
      const layout = layoutOf(e, list, s.id);
      const texts = textsOf(e, list, s.id, layout).filter((t) => o.read?.(t) ?? true);
      for (const [t, p] of layout.pictures ?? []) pictures.set(t, p);
      return { script: s.id, texts, row: rowsOf(e, texts, s.id)[0] };
    });
  const { scripts, as, pairings } = joinHands(e, list, hands, o.said);
  const own = scripts.flatMap((s) => hands.find((h) => h.script === s)!.texts);
  const texts = own.map((t) => inOne(t, as));
  const keys = new Map<string, Set<string>>();
  own.forEach((t, i) => t.words.forEach((w, k) => {
    const key = texts[i]!.words[k]!.types.join('-');
    (keys.get(key) ?? keys.set(key, new Set()).get(key)!).add(w.types.join('-'));
  }));
  const types = new Map<TypeId, TypeId[]>();
  for (const [a, b] of as) (types.get(b) ?? types.set(b, [b]).get(b)!).push(a);
  for (const [t, p] of [...pictures]) if (as.has(t) && !pictures.has(as.get(t)!)) pictures.set(as.get(t)!, p);
  const rows = rowsOf(e, texts, script), running = withoutRows(texts, rows);
  return {
    scripts, pairings, as, types, texts, running, entries: lexis(running), shown: wordsShown(running, pictures, (t) => sightOf(e, list, t, 1, true)),
    keys: new Map([...keys].map(([k, v]) => [k, [...v]])), rows,
  };
}
