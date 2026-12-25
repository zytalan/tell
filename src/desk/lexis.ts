/** The words of a set of texts as a table, and the puzzle made of them and of the words that are known. */
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import type { Puzzle, PuzzleKnown, PuzzleWord, ScriptGuess } from './solve.ts';
import { keyOf } from './texts.ts';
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

/** All words that are whole and are not figures. */
export function lexis(texts: readonly Text[]): Entry[] {
  const table = new Map<string, Entry>();
  for (const t of texts)
    t.words.forEach((w, i) => {
      if (w.figure || w.types.length === 0 || w.types.includes(-1)) return;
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

/**
 * What archives talk about, in words out of a thousand: he and to and give, sheep and silver and the king's year. Whoever
 * has read the papers of any palace expects this of the next one, whatever its language. It is no knowledge of this world:
 * the numbers are rounded from texts of other worlds.
 */
const ARCHIVES: Readonly<Record<string, number>> = Object.fromEntries(
  `f:pro:3sg 60 f:adp:to 34 f:pro:1sg 32 measure 25 f:cop 23 year 21 f:art:def 20 f:adp:in-time 19 wheat 17 day 13 f:pro:3pl 13 f:link:and 12 f:pro:2sg 12 f:neg 11 overseer 10 f:gen 10 give 9
  king 9 f:opt 8 f:dem:this 7 son 7 f:adp:for 7 f:total 7 say 6 f:adp:by 6 man 6 sign 5 jar 5 pound 5 seed 5 f:rel 5 bring 5 word 4.5 storehouse 4.5 f:quant:no 4.5 silver 4.5 person 4.5 house 4.3 bread 4.3
  lord 4 f:adp:at 4 f:adp:before 4 f:adp:from 4 pay 4 tax 4 send 3.6 make 3.6 beer 3.5 ounce 3.5 come 3.4 hear 3.2 messenger 3.2 sheep 3.2 wool 3 receive 3 take 3 merchant 3 big 3 know 3 weight 2.7 see 2.7 witness 2.5
  harvest 2.5 f:link:if 2.5 gold 2.4 f:link:that 2.4 hand 2.4 cloth 2.4 one 2.3 name 2.3 small 2.3 donkey 2.2 go 2.1 thing 2 child 2 die 2 eat 2 ten 2 land 2 brother 2 god 2 field 2 f:pro:1pl 2 f:fut 3 f:done 3`
    .trim()
    .split(/\s+/)
    .reduce<[string, number][]>((out, x, i, all) => (i % 2 === 0 ? [...out, [x, Number(all[i + 1])]] : out), []),
);

/** The share of all words of a text that a meaning may be expected to have. */
export function commonness(means: string): number {
  const known = ARCHIVES[means];
  if (known !== undefined) return known / 1000;
  return (hasConcept(means) ? concept(means).freq : 5) * 5e-5;
}

export interface PuzzleOptions {
  kind: ScriptGuess;
  /** Only so many words of the texts, the most frequent first. */
  most?: number;
  /** Equations somebody is sure of. */
  anchors?: { key: string; known?: KnownId; mound?: MoundId }[];
  /** Which lists of words to use; all, if left out. */
  sources?: readonly number[];
}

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
    return { key: x.key, signs, count: x.count, at: new Map([...x.mounds].map(([m, n]) => [m, n / x.count])) };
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
    known.push({ source, form: w.form, share: commonness(w.means), means: meanings.get(w.means)! });
    back.push({ known: w.id });
  }
  // The names of the mounds come from the mouth of the speaker and share the fate of their words.
  const speaker = place.get(e.sources.find((s) => s.kind === 'speaker')?.id ?? -1) ?? lists.length;
  for (const m of e.mounds)
    if (m.name !== undefined && m.name.length <= 16) {
      known.push({ source: speaker, form: m.name, share: 0, mound: m.id });
      back.push({ mound: m.id });
    }
  const anchors = (o.anchors ?? []).flatMap((a) => {
    const word = words.findIndex((w) => w.key === a.key);
    const k = back.findIndex((b) => ('known' in b ? b.known === a.known : b.mound === a.mound));
    return word >= 0 && k >= 0 ? [{ word, known: k }] : [];
  });
  return { puzzle: { signs: types.length, words, known, sources: Math.max(lists.length, speaker + 1), kind: o.kind, anchors }, types, signOf, entries: kept, known: back };
}
