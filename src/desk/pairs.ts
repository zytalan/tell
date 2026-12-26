/**
 * Two scripts of the sorting that are one. Wedges in clay and ink on a sherd are so different that the sorting, which looks
 * at strokes, takes them for two scripts; and the texts of both are half of what there is. Whoever steps back sees that the
 * shapes are the same on the whole, and what the eye leaves open the words decide: if this sign is that one, then the words
 * written on clay are the words written on sherds.
 *
 * For each sign of one script and each of the other there is a chance that they are the same. It begins with what can be seen
 * (how alike they look, how common they are) and with the rows of both, if there are any, for rows run in the same direction.
 * Then each word asks for its like in the other script, and each of its signs is told by the others what it should be. A few
 * rounds of that settle it.
 */
import { clamp01, dexp, dlog } from '../kernel/index.ts';
import { describe, distance, type Look } from '../script/compare.ts';
import { lexis, type Entry } from './lexis.ts';
import { likeness } from './like.ts';
import type { FullRow } from './rows.ts';
import type { Evidence, SignList, Text, TypeId } from './types.ts';

export interface Pairing {
  /** Numbers of the two scripts of the sorting. */
  a: number;
  b: number;
  /** Signs of `a` and `b` that are the same, the surest first. A sign may stand in several of them where the sorting has parted it. */
  pairs: { a: TypeId; b: TypeId; sure: number }[];
  /** That both are hands of one script: the texts of one can be read with the signs of the other. */
  one: number;
  why: string[];
}

/** One script as it is laid beside another. */
export interface Hand {
  script: number;
  texts: readonly Text[];
  row?: FullRow | undefined;
  /** Other types that are the same sign, from hands that have been joined to this one. */
  also?: ReadonlyMap<TypeId, readonly TypeId[]>;
}

interface Side {
  types: TypeId[];
  at: Map<TypeId, number>;
  uses: Float64Array;
  all: number;
  /** Drawings of each sign, one for each hand it is known in. */
  looks: Look[][];
  figure: boolean[];
  words: { signs: number[]; count: number }[];
}

function sideOf(e: Evidence, list: SignList, h: Hand): Side {
  const at = new Map<TypeId, number>(), types: TypeId[] = [];
  const entries: Entry[] = lexis(h.texts);
  const uses: number[] = [];
  const strokes = new Set<TypeId>();
  const add = (t: TypeId, n: number): number => {
    let i = at.get(t);
    if (i === undefined) [at.set(t, (i = types.length)), types.push(t), uses.push(0)];
    uses[i]! += n;
    return i;
  };
  const words = entries.map((x) => ({ signs: x.types.map((t) => add(t, x.count)), count: x.count }));
  // Signs that stand only in the row or beside figures belong to the script as well.
  for (const t of h.row?.signs ?? []) if (t >= 0) add(t, 0);
  for (const t of h.texts) for (const w of t.words) if (w.picture || w.figure) for (const x of w.types) if (x >= 0) { add(x, 1); if (w.figure) strokes.add(x); }
  const hands = types.map((t) => [t, ...(h.also?.get(t) ?? [])]);
  return {
    types, at, uses: Float64Array.from(uses), all: uses.reduce((a, b) => a + b, 0), words, figure: types.map((t) => strokes.has(t)),
    looks: hands.map((ts) => ts.map((t) => describe(e.specimens[list.types[t]!.best]!.glyph))),
  };
}

/** Adds what two rows say: signs that stand in one place of both. The path that brings most of what is alike together, if it is no accident. */
function alongRows(score: Float64Array, A: Side, B: Side, a: FullRow, b: FullRow): { nats: number; laid: [number, number][] } {
  const x = a.signs.map((t) => (t < 0 ? -1 : A.at.get(t)!)), y = b.signs.map((t) => (t < 0 ? -1 : B.at.get(t)!));
  const n = A.types.length;
  const path = (y: readonly number[], keep: boolean): { nats: number; laid: [number, number][] } => {
    const W = y.length + 1;
    const g = new Float64Array((x.length + 1) * W), from = new Uint8Array(g.length);
    const GAP = -1.2;
    for (let i = 0; i <= x.length; i++) for (let j = 0; j <= y.length; j++) {
      if (i === 0 && j === 0) continue;
      let best = -Infinity, w = 0;
      // Either row may begin earlier and end later than the other: that costs nothing.
      if (i > 0) { const s = g[(i - 1) * W + j]! + (j === 0 || j === y.length ? 0 : GAP); if (s > best) [best, w] = [s, 1]; }
      if (j > 0) { const s = g[i * W + j - 1]! + (i === 0 || i === x.length ? 0 : GAP); if (s > best) [best, w] = [s, 2]; }
      if (i > 0 && j > 0) {
        const p = x[i - 1]!, q = y[j - 1]!;
        const s = g[(i - 1) * W + j - 1]! + (p < 0 || q < 0 ? 0 : Math.max(-2.5, Math.min(5, score[q * n + p]!)));
        if (s > best) [best, w] = [s, 3];
      }
      [g[i * W + j], from[i * W + j]] = [best, w];
    }
    const laid: [number, number][] = [];
    if (keep) for (let i = x.length, j = y.length; i > 0 || j > 0;) {
      const w = from[i * W + j]!;
      if (w === 3) { if (x[i - 1]! >= 0 && y[j - 1]! >= 0) laid.push([x[i - 1]!, y[j - 1]!]); i--; j--; }
      else if (w === 1) i--;
      else j--;
    }
    return { nats: g[g.length - 1]!, laid };
  };
  const { nats, laid } = path(y, true);
  // What the best path would bring if the second row ran the other way: chance has as many ways to go there.
  return { nats: nats - path([...y].reverse(), false).nats, laid };
}

/** So sure is a word at first that its like is among the words of the other script. */
const SHARED = 0.5;
const ROUNDS = 14;

/** Lays two scripts of the sorting beside each other. The one with more texts should be the first. */
export function pairHands(e: Evidence, list: SignList, first: Hand, second: Hand): Pairing {
  const A = sideOf(e, list, first), B = sideOf(e, list, second);
  const n = A.types.length, m = B.types.length;
  const seen = new Float64Array(m * n);
  for (let b = 0; b < m; b++) for (let a = 0; a < n; a++) {
    // How common a sign is differs from town to town, and a few uses say little.
    const d = dlog(((A.uses[a]! + 0.5) / (A.all + 0.5 * n)) / ((B.uses[b]! + 0.5) / (B.all + 0.5 * m)));
    const often = 0.6 - (0.5 * d * d) / (0.5 + 1 / (A.uses[a]! + 0.5) + 1 / (B.uses[b]! + 0.5));
    let near = 1;
    for (const x of A.looks[a]!) for (const y of B.looks[b]!) near = Math.min(near, distance(x, y, near));
    seen[b * n + a] = A.figure[a] === B.figure[b] ? likeness(near) + Math.max(-3, often) : -20;
  }
  const rows = first.row && second.row ? alongRows(seen, A, B, first.row, second.row) : undefined;
  if (rows && rows.nats > 12) for (const [a, b] of rows.laid) seen[b * n + a]! += 4;

  // Chances of pairs, and for each sign that it has no like among the others.
  const NONE = dlog(n) - 0.5;
  const chance = new Float64Array(m * n);
  const settle = (score: Float64Array): void => {
    for (let b = 0; b < m; b++) {
      let top = NONE;
      for (let a = 0; a < n; a++) top = Math.max(top, score[b * n + a]!);
      let sum = dexp(NONE - top);
      for (let a = 0; a < n; a++) sum += chance[b * n + a] = dexp(score[b * n + a]! - top);
      for (let a = 0; a < n; a++) chance[b * n + a]! /= sum;
    }
    // Two signs of one script are seldom the same one: whoever claims a sign more firmly has it.
    for (let a = 0; a < n; a++) {
      let most = 0, all = 0;
      for (let b = 0; b < m; b++) [most, all] = [Math.max(most, chance[b * n + a]!), all + chance[b * n + a]!];
      if (all > 1) for (let b = 0; b < m; b++) chance[b * n + a]! *= Math.max(1 / all, chance[b * n + a]! / most > 0.5 ? 0.8 : 0.3);
    }
  };
  settle(seen);

  const byLength = new Map<number, typeof A.words>();
  for (const w of A.words) (byLength.get(w.signs.length) ?? byLength.set(w.signs.length, []).get(w.signs.length)!).push(w);
  const inA = A.words.reduce((x, w) => x + w.count, 0);
  const freq = Float64Array.from(A.uses, (x) => (x + 0.5) / (A.all + 0.5 * n));
  const EPS = 0.004;
  let found = 0, of = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const score = seen.slice();
    [found, of] = [0, 0];
    for (const w of B.words) {
      const k = w.signs.length;
      if (k < 2) continue;
      const others = byLength.get(k) ?? [];
      const said = w.signs.map(() => new Map<number, number>());
      // How likely each sign is by chance alone to look like what stands in its place.
      const bg = w.signs.map((b) => { let x = EPS; for (let a = 0; a < n; a++) x += chance[b * n + a]! * freq[a]!; return x; });
      let like = 0;
      for (const u of others) {
        const t = u.signs.map((a, i) => (chance[w.signs[i]! * n + a]! + EPS) / bg[i]!);
        let p = u.count / inA;
        for (const x of t) p *= x;
        if (p < 1e-9) continue;
        like += p;
        u.signs.forEach((a, i) => said[i]!.set(a, (said[i]!.get(a) ?? 0) + p / t[i]!));
      }
      const share = (SHARED * like) / (SHARED * like + 1 - SHARED);
      [found, of] = [found + share * w.count, of + w.count];
      const weight = Math.min(1, 0.35 + 0.12 * round);
      said.forEach((s, i) => { for (const [a, p] of s) score[w.signs[i]! * n + a]! += weight * dlog(1 - SHARED + (SHARED * p) / (freq[a]! + EPS)); });
    }
    settle(score);
  }

  const pairs: Pairing['pairs'] = [];
  let had = 0, all = 0;
  for (let b = 0; b < m; b++) {
    let best = 0;
    for (let a = 0; a < n; a++) if (chance[b * n + a]! > chance[b * n + best]!) best = a;
    const sure = chance[b * n + best]!;
    [had, all] = [had + sure * B.uses[b]!, all + B.uses[b]!];
    if (sure > 0.3) pairs.push({ a: A.types[best]!, b: B.types[b]!, sure: clamp01(sure) });
  }
  pairs.sort((x, y) => y.sure - x.sure || x.b - y.b);
  const covered = had / Math.max(1, all), words = found / Math.max(1, of);
  const why = [
    `${pairs.filter((p) => p.sure > 0.8).length} of ${m} signs have their like among the ${n} others`,
    `${Math.round(100 * words)} of 100 words are words of the other texts as well`,
    ...(rows && rows.nats > 12 ? [`the rows of both run alike in ${rows.laid.length} places`] : []),
  ];
  return { a: first.script, b: second.script, pairs, one: 1 / (1 + dexp(-(-9 + 9 * covered + 8 * words))), why };
}

export interface Union {
  /** The scripts of the sorting that are hands of one script, the one with most signs first. */
  scripts: number[];
  /** The sign of the first script, or of the one that has it first, that each type is the same as. Types that are only themselves are left out. */
  as: Map<TypeId, TypeId>;
  pairings: Pairing[];
}

/** From here on two scripts are taken for one, and two signs. */
const ONE = 0.6;
const SAME = 0.5;

/** A text in the signs of the union. */
export const inOne = (t: Text, as: ReadonlyMap<TypeId, TypeId>): Text =>
  as.size === 0 ? t : { ...t, words: t.words.map((w) => (w.types.some((x) => as.has(x)) || (w.shown !== undefined && as.has(w.shown)) ? { ...w, types: w.types.map((x) => as.get(x) ?? x), ...(w.shown === undefined ? {} : { shown: as.get(w.shown) ?? w.shown }) } : w)) };

/**
 * All scripts of the sorting that are hands of the same script as the first of `hands`. One after the other is laid beside
 * what there is, the likeliest first; each that is joined makes the next one easier, for there are more words and more drawings.
 * `said`: pairs that somebody has put down already. They are not questioned.
 */
export function joinHands(e: Evidence, list: SignList, hands: readonly Hand[], said: readonly (readonly [TypeId, TypeId])[] = []): Union {
  const as = new Map<TypeId, TypeId>();
  const root = (t: TypeId): TypeId => { let x = t; while (as.has(x)) x = as.get(x)!; return x; };
  const same = (a: TypeId, b: TypeId): void => { const x = root(a), y = root(b); if (x !== y) as.set(y, x); };
  // The sign of the script that is asked for stands for both.
  const first = new Set(hands[0]!.texts.flatMap((t) => t.words.flatMap((w) => w.types)));
  for (const [a, b] of said) if (first.has(b) && !first.has(a)) same(b, a); else same(a, b);
  for (const h of hands) for (const [a, b] of h.row?.same ?? []) same(a, b);
  /** Scripts of the sorting in the signs of the union, as far as it is known. */
  const now = (script: number, hs: readonly Hand[]): Hand => {
    for (const t of [...as.keys()]) as.set(t, root(t));
    const also = new Map<TypeId, TypeId[]>();
    for (const [a, b] of as) (also.get(b) ?? also.set(b, []).get(b)!).push(a);
    const { row } = hs[0]!;
    return { script, also, texts: hs.flatMap((h) => h.texts.map((t) => inOne(t, as))), ...(row ? { row: { ...row, signs: row.signs.map((t) => as.get(t) ?? t) } } : {}) };
  };
  const own = [hands[0]!];
  const pairings: Pairing[] = [];
  let left = hands.slice(1);
  while (left.length > 0) {
    const whole = now(hands[0]!.script, own);
    const tried = left.map((h) => ({ h, p: pairHands(e, list, whole, now(h.script, [h])) })).sort((x, y) => y.p.one - x.p.one);
    const { h, p } = tried[0]!;
    if (p.one < ONE) break;
    own.push(h);
    pairings.push(p);
    // What is already a sign of the union stays what it is.
    const mine = new Set(whole.texts.flatMap((t) => t.words.flatMap((w) => w.types)));
    for (const x of p.pairs) if (x.sure >= SAME && !as.has(x.b) && !mine.has(x.b)) same(x.a, x.b);
    left = left.filter((x) => x !== h);
  }
  now(hands[0]!.script, own);
  return { scripts: own.map((h) => h.script), as, pairings };
}
