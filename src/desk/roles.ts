/**
 * What a word does, by the company it keeps. Archives of all peoples are alike in this: a word stands before the number of
 * the day, another before that of the year, one before every sum, one between two entries; the king stands behind a name and
 * the small words stand everywhere. Whoever has sorted the archives of ten peoples knows such words in the eleventh before
 * reading a sound of it. The knowledge is in `roles-table.ts`: learnt from the documents of other worlds, never from the
 * one at hand (`tools/roles.ts` tells which), and tried on worlds that were left out.
 *
 * Here a word is described in numbers that need no reading: what stands beside it, how large the figures there are, where in
 * the text it stands, how often and with how many others. A second look also takes in what its neighbours seem to be.
 */
import { dexp, dlog } from '../kernel/index.ts';
import type { Clan } from './clues.ts';
import { numberOf } from './figures.ts';
import type { Evidence, Text, TextWord, TypeId } from './types.ts';

/** A word of the running texts with what is needed to look at it. */
interface Token {
  clan: number;
  /** Place among the tokens of the text. */
  at: number;
  word: TextWord;
}

interface Laid {
  text: Text;
  /** Words and figures, without pictures. */
  words: TextWord[];
  /** Clan of each, -1 for figures, -2 for words that belong to none. */
  clan: Int32Array;
  /** The number of each figure, 0 if it cannot be told. */
  n: Float64Array;
  /** It is the sum of figures before it. */
  sum: Uint8Array;
  /** A picture stands behind it, or before it. */
  drawn: Uint8Array;
}

/** Figures that are the sum of those before them: of all since the last sum, or of all that stand beside the same word. */
export function sumsIn(ns: readonly number[], beside: readonly string[] = []): boolean[] {
  const out = ns.map(() => false);
  let from = 0;
  ns.forEach((n, j) => {
    if (n < 4) return;
    let all = 0, own = 0, k = 0, same = 0;
    for (let i = j - 1; i >= from; i--) {
      if (ns[i] === 0) break;
      all += ns[i]!;
      k++;
      if (beside[i] !== undefined && beside[i] === beside[j]) [own, same] = [own + ns[i]!, same + 1];
      if ((k >= 2 && all === n) || (same >= 2 && own === n)) {
        out[j] = true;
        from = j + 1;
        break;
      }
      if (all > n && own > n) break;
    }
  });
  return out;
}

function lay(texts: readonly Text[], clanOf: ReadonlyMap<string, number>, values: ReadonlyMap<TypeId, number>): Laid[] {
  return texts.map((text) => {
    const words: TextWord[] = [];
    const drawn: number[] = [];
    let before = false;
    for (const w of text.words) {
      if (w.picture) {
        if (drawn.length > 0) drawn[drawn.length - 1]! |= 1;
        before = true;
        continue;
      }
      words.push(w);
      drawn.push((before ? 2 : 0) | (w.shown === undefined ? 0 : 1));
      before = false;
    }
    const clan = Int32Array.from(words, (w) => (w.figure ? -1 : (clanOf.get(w.types.join('-')) ?? -2)));
    const n = Float64Array.from(words, (w) => (w.figure ? (numberOf(w, values) ?? 0) : 0));
    const at = words.flatMap((w, i) => (w.figure ? [i] : []));
    const sums = sumsIn(at.map((i) => n[i]!), at.map((i) => (i > 0 ? words[i - 1]!.types.join('-') : '')));
    const sum = new Uint8Array(words.length);
    at.forEach((i, k) => { if (sums[k]) sum[i] = 1; });
    return { text, words, clan, n, sum, drawn: Uint8Array.from(drawn) };
  });
}

/** What is looked at beside a word, by name, for whoever wants to know what the table says. */
export const PLAIN = [
  'one', 'count', 'pieces', 'again', 'short1', 'short2', 'short3', 'long',
  'figure after', 'after <4', 'after <13', 'after <32', 'after <400', 'after larger', 'after unknown', 'figure after next', 'after alike', 'after spread',
  'figure before', 'before <4', 'before <13', 'before <32', 'before <400', 'before larger', 'before unknown', 'figure before last', 'before alike', 'before spread',
  'picture after', 'picture before', 'sum after', 'sum before',
  'begins text', 'ends text', 'place', 'first fifth', 'last fifth', 'begins line', 'ends line',
  'many after', 'many before', 'same after', 'same before', 'rare after', 'rare before',
  'figures in text', 'long text', 'clay', 'stone', 'sherd', 'one mound', 'between figures', 'between figure and rare', 'broken beside',
] as const;

const SIZES = [4, 13, 32, 400, Infinity];
const sizeOf = (n: number): number => (n <= 0 ? 5 : SIZES.findIndex((x) => n < x));
/** So many uses it takes until a share counts for half of what it is. */
const SHY = 1.5;

/** The company of each clan in numbers, one row per clan, and who stands beside whom. */
export function company(e: Evidence, texts: readonly Text[], clans: readonly Clan[], values: ReadonlyMap<TypeId, number>): { rows: Float64Array[]; beside: number[][][] } {
  const clanOf = new Map(clans.flatMap((c, i) => c.members.map((m) => [m.key, i] as const)));
  const laid = lay(texts, clanOf, values);
  const F = new Map(PLAIN.map((x, i) => [x as string, i]));
  const rows = clans.map(() => new Float64Array(PLAIN.length));
  /** Neighbours: before, after, two before, two after. */
  const beside: number[][][] = clans.map(() => [[], [], [], []]);
  const uses = clans.map(() => 0);
  const numbers = clans.map(() => [[], []] as [number[], number[]]);
  const add = (c: number, f: string, x = 1): void => { rows[c]![F.get(f)!]! += x; };
  for (const { text, words, clan, n, sum, drawn } of laid) {
    const figures = words.filter((w) => w.figure).length;
    const { support } = e.pieces[text.piece]!;
    words.forEach((w, i) => {
      const c = clan[i]!;
      if (c < 0) return;
      uses[c]!++;
      const last = words.length - 1;
      for (const [side, name] of [[1, 'after'], [-1, 'before']] as const) {
        const a = words[i + side];
        const k = side === 1 ? 0 : 1;
        if (a?.figure) {
          add(c, `figure ${name}`);
          const x = n[i + side]!;
          add(c, `${name} ${['<4', '<13', '<32', '<400', 'larger', 'unknown'][sizeOf(x)]!}`);
          if (x > 0) numbers[c]![k]!.push(x);
          if (sum[i + side]) add(c, `sum ${name}`);
        } else if (words[i + 2 * side]?.figure) {
          add(c, side === 1 ? 'figure after next' : 'figure before last');
          if (sum[i + 2 * side]) add(c, `sum ${name}`);
        }
        const o = clan[i + side] ?? -3;
        if (o >= 0) {
          beside[c]![side === 1 ? 1 : 0]!.push(o);
          if (clans[o]!.count <= 2) add(c, `rare ${name}`);
        }
        if (o === -2) add(c, 'broken beside');
        const p = clan[i + 2 * side] ?? -3;
        if (p >= 0) beside[c]![side === 1 ? 3 : 2]!.push(p);
      }
      if (words[i - 1]?.figure && words[i + 1]?.figure) add(c, 'between figures');
      if (words[i - 1]?.figure && clan[i + 1] !== undefined && clan[i + 1]! >= 0 && clans[clan[i + 1]!]!.count <= 2) add(c, 'between figure and rare');
      if (drawn[i]! & 1) add(c, 'picture after');
      if (drawn[i]! & 2) add(c, 'picture before');
      if (i === 0) add(c, 'begins text');
      if (i === last) add(c, 'ends text');
      const place = last === 0 ? 0.5 : i / last;
      add(c, 'place', place);
      if (place < 0.2) add(c, 'first fifth');
      if (place > 0.8) add(c, 'last fifth');
      if (words[i - 1]?.line !== w.line) add(c, 'begins line');
      if (words[i + 1]?.line !== w.line) add(c, 'ends line');
      add(c, 'figures in text', figures / words.length);
      add(c, 'long text', Math.min(5, dlog(1 + words.length)) / 5);
      if (support === 'tablet' || support === 'cylinder') add(c, 'clay');
      else if (support === 'potsherd') add(c, 'sherd');
      else add(c, 'stone');
    });
  }
  clans.forEach((c, i) => {
    const row = rows[i]!, k = Math.max(1, uses[i]!);
    for (let f = 8; f < row.length; f++) row[f] = row[f]! / (k + SHY);
    const set = (f: string, x: number): void => { row[F.get(f)!] = x; };
    set('one', 1);
    set('count', Math.min(6, dlog(k)) / 3);
    set('pieces', Math.min(6, dlog(Math.max(1, c.pieces.size))) / 3);
    set('again', 1 - c.pieces.size / k);
    const length = c.types.length;
    set(length <= 1 ? 'short1' : length === 2 ? 'short2' : length === 3 ? 'short3' : 'long', 1);
    for (const [side, name] of [[0, 'after'], [1, 'before']] as const) {
      const xs = numbers[i]![side].map((x) => dlog(x));
      if (xs.length < 2) continue;
      const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
      const spread = Math.sqrt(xs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / xs.length);
      const damp = xs.length / (xs.length + 2);
      set(`${name} spread`, damp * Math.min(2, spread) / 2);
      // Years of a reign or of an era: large, and nearly the same.
      set(`${name} alike`, damp * (mean > dlog(13) && spread < 0.35 ? 1 : 0));
    }
    for (const [side, name] of [[1, 'after'], [0, 'before']] as const) {
      const own = beside[i]![side]!;
      const by = new Map<number, number>();
      for (const o of own) by.set(o, (by.get(o) ?? 0) + 1);
      set(`many ${name}`, by.size / (own.length + SHY));
      set(`same ${name}`, Math.max(0, ...by.values()) / (k + SHY));
    }
    set('one mound', Math.max(0, ...c.mounds.values()) / (c.count + SHY));
  });
  return { rows, beside };
}

/** What the table holds: classes of words by what they mean, and for each the weight of every number above, of the first look and of the second. */
export interface RoleTable {
  classes: readonly string[];
  /** One row per class: the weights of `PLAIN`. */
  first: readonly (readonly number[])[];
  /** One row per class: the weights of `PLAIN`, then those of the classes of the four neighbours. */
  second: readonly (readonly number[])[];
  /** From what the table says to how often it is right on worlds it has not seen. */
  trust: readonly (readonly [said: number, right: number])[];
}

const softmax = (xs: Float64Array): Float64Array => {
  let top = -Infinity;
  for (const x of xs) top = Math.max(top, x);
  let all = 0;
  for (let i = 0; i < xs.length; i++) all += xs[i] = dexp(Math.max(-60, xs[i]! - top));
  for (let i = 0; i < xs.length; i++) xs[i] = xs[i]! / all;
  return xs;
};

export const apply = (weights: readonly (readonly number[])[], row: ArrayLike<number>): Float64Array =>
  softmax(Float64Array.from(weights, (w) => { let s = 0; for (let i = 0; i < w.length; i++) s += w[i]! * row[i]!; return s; }));

/** The numbers of the second look: those of the first and what the neighbours seem to be, on the average. */
export function lookAgain(row: Float64Array, beside: readonly (readonly number[])[], said: readonly Float64Array[], classes: number): Float64Array {
  const out = new Float64Array(row.length + 4 * classes);
  out.set(row);
  beside.forEach((own, s) => {
    for (const o of own) for (let c = 0; c < classes; c++) out[row.length + s * classes + c]! += said[o]![c]! / (own.length + SHY);
  });
  return out;
}

/** What each clan may be, by class, with the chance of each. */
export function rolesOf(e: Evidence, texts: readonly Text[], clans: readonly Clan[], values: ReadonlyMap<TypeId, number>, table: RoleTable): Map<Clan, { is: string; sure: number }[]> {
  const { rows, beside } = company(e, texts, clans, values);
  let said = rows.map((r) => apply(table.first, r));
  for (let look = 0; look < 2; look++) said = rows.map((r, i) => apply(table.second, lookAgain(r, beside[i]!, said, table.classes.length)));
  const trust = (x: number): number => {
    const t = table.trust;
    const i = t.findIndex(([a]) => a >= x);
    if (i < 0) return t.at(-1)?.[1] ?? x;
    if (i === 0) return t[0]![1] * (t[0]![0] > 0 ? x / t[0]![0] : 1);
    const [a, p] = t[i - 1]!, [b, q] = t[i]!;
    return p + ((q - p) * (x - a)) / (b - a);
  };
  return new Map(clans.map((c, i) => [c, [...said[i]!].map((x, k) => ({ is: table.classes[k]!, sure: trust(x) })).filter((x) => x.sure > 0.02).sort((a, b) => b.sure - a.sure)]));
}
