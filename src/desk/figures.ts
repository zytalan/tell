/**
 * What the signs of figures are worth. All over the world figures were strokes in heaps first, with a mark of its own for
 * each bundle, and there are not many ways of bundling: by fives, tens, twelves, scores, sixties. So a sign is worth what
 * its heaps say: strokes that go up to nine and never further are followed by a ten, strokes that go up to nineteen by a
 * score. The larger marks stand on one side. Heaps alone do not say where the counting begins, for tens are heaped as ones
 * are; but few numbers are round, so the mark that hardly any figure does without is the one. That settles most figures
 * before a single account has been added up, and the accounts that add up, and the lists of pupils that count from one, are
 * the proof.
 */
import { dexp, dlog } from '../kernel/index.ts';
import { addsUp } from './weigh.ts';
import type { Text, TypeId } from './types.ts';

/** Ways of bundling, and how usual each is. */
const SYSTEMS: readonly { values: readonly number[]; usual: number }[] = [
  { values: [1, 10, 100, 1000, 10000], usual: 0.45 }, { values: [1, 5, 10, 50, 100, 500, 1000], usual: 0.14 },
  { values: [1, 20, 400, 8000], usual: 0.08 }, { values: [1, 5, 20, 100, 400, 2000], usual: 0.08 },
  { values: [1, 12, 144, 1728], usual: 0.07 }, { values: [1, 6, 12, 72, 144, 864], usual: 0.03 },
  { values: [1, 10, 60, 600, 3600], usual: 0.12 }, { values: [1, 5, 25, 125, 625], usual: 0.03 },
];
/** Two marks in the wrong order: slips of the clerk, and drawings sorted wrongly. Two marks worth the same are one mark that was sorted in two heaps. */
const SLIP = 0.01, SPLIT = 0.003;
/** Ten strokes where there is a mark for ten: people who counted by scores wrote ten so, and go on doing it when they have learnt to count by tens. */
const TEN = 0.05;
/** A bundle that nobody ever needed among so many figures. */
const SKIPPED = -4;
/** One mark in two heaps: how seldom that is taken for the truth, in nats. */
const TWINS = -3;
/** A sign that is no figure though it stands beside them, as the picture of a jar does: how seldom one is taken for a figure, in nats, and that it stands behind the strokes or all by itself. */
const STRANGER = -7, BEHIND = 0.1, BY_ITSELF = 0.4;
/** How much rarer figures of ten times the size are, in nats, and how often one ends in nothing: tens without ones, hundreds without tens and ones. */
const LARGE = 0.1, ROUND = 0.5;
/** What it says for a sign that it is the plainest mark of all, if it is to be the stroke. */
const PLAIN = 1.5;
/** What it says for a set of values when a list adds up by it, and when a list counts on evenly. */
const ADDS = 5, COUNTS = 1.5;
const MOST = 8;

/** How many of a mark can stand in one figure before the next larger one takes their place. */
const heapOf = (system: readonly number[], x: number): number => {
  const i = system.indexOf(x);
  return (i + 1 < system.length ? system[i + 1]! / x : system[i]! / system[i - 1]!) - 1;
};

/** One mark sorted in two heaps is used alike in both: what it says against this, in nats, that one stands by itself oftener than the other. */
const unlike = (own: readonly [number, number], other: readonly [number, number]): number => {
  const share = (x: readonly [number, number]): number => (x[0] + 1) / (x[0] + x[1] + 2), p = share(own), q = share(other);
  return own[0] * dlog(q / p) + own[1] * dlog((1 - q) / (1 - p));
};

export interface FigureValues {
  /** What each sign is worth; 0 for one that is no figure, but the picture of something counted. */
  values: Map<TypeId, number>;
  /** Per type the chance that its value is right. */
  sure: Map<TypeId, number>;
  /** How often each was met, and how often in a row at most; what happened only once may be a slip. */
  uses: Map<TypeId, number>;
  most: Map<TypeId, number>;
  /** Lists that add up, of those with three figures or more. */
  sums: number;
  of: number;
}

type Run = readonly [type: TypeId, times: number];

const runsOf = (types: readonly TypeId[]): Run[] => {
  const out: [TypeId, number][] = [];
  for (const t of types) {
    const last = out.at(-1);
    if (last && last[0] === t) last[1]++;
    else out.push([t, 1]);
  }
  return out;
};

/**
 * Chance of so many marks of one kind, where there may be up to `most`. Numbers of every size are about as common, for each
 * number is ten times rarer than one ten times smaller: so what stands highest is most often one or two, and below it any
 * heap is as good as another. In this way no way of bundling is better than another before its heaps are seen.
 */
const heap = (n: number, most: number, highest: boolean): number =>
  n > most ? (n === 10 && most === 9 ? TEN : SLIP / 10) : (1 - TEN - SLIP) * (highest ? dlog(1 + 1 / n) : 1 / (most + 1));

/** The value of a figure, if every sign of it has one. Signs that are no figures are worth nothing. */
export function numberOf(w: { types: readonly TypeId[] }, values: ReadonlyMap<TypeId, number>): number | undefined {
  let n = 0;
  for (const t of w.types) {
    const x = values.get(t);
    if (x === undefined) return undefined;
    n += x;
  }
  return n > 0 ? n : undefined;
}

/** By what one counts in lists: ones, tens, scores. */
const STEPS = [1, 10, 20, 5, 12];

export interface Count {
  /** What one line is more than the line before. */
  by: number;
  /** The number each line should have by its place, and how many lines have it. */
  from: number;
  right: number;
  of: number;
  /** The longest stretch of lines that follow each other and are right. */
  run: number;
}

/** Whether numbers go up as they do when one counts. The place in the list says what each should be, whatever is lost or misread in between. */
export function countOf(ns: readonly (number | undefined)[]): Count {
  const known = ns.flatMap((n, i) => (n === undefined ? [] : [{ n, i }]));
  let best: Count = { by: 1, from: 1, right: 0, of: known.length, run: 0 };
  for (const by of STEPS) {
    const starts = new Map<number, number>();
    for (const { n, i } of known) if (n - by * i > 0) starts.set(n - by * i, (starts.get(n - by * i) ?? 0) + 1);
    for (const [from, right] of starts) {
      let run = 0, cur = 0;
      ns.forEach((n, i) => { cur = n === from + by * i ? cur + 1 : 0; run = Math.max(run, cur); });
      if (right > best.right || (right === best.right && run > best.run)) best = { by, from, right, of: known.length, run };
    }
  }
  return best;
}

/** Values of the figure signs of a script, from all figures of its texts. `marks`: of how many strokes a sign is drawn. */
export function figureValues(texts: readonly Text[], marks: (t: TypeId) => number = () => 1): FigureValues {
  const count = new Map<TypeId, number>();
  const figures: Run[][] = [];
  const lists: TypeId[][][] = [], lessons: TypeId[][][] = [];
  for (const t of texts) {
    const own = t.words.filter((w) => w.figure);
    const whole = own.filter((w) => !w.types.includes(-1)).map((w) => w.types);
    for (const f of whole) {
      figures.push(runsOf(f));
      for (const x of f) count.set(x, (count.get(x) ?? 0) + 1);
    }
    if (whole.length === own.length && own.length >= 3) lists.push(whole);
    // A figure in each line, and never two.
    if (own.length >= 3 && new Set(own.map((w) => w.line)).size === own.length) lessons.push(own.map((w) => (w.types.includes(-1) ? [] : w.types)));
  }
  const types = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, MOST).map(([t]) => t);
  const none: FigureValues = { values: new Map(), sure: new Map(), uses: count, most: new Map(), sums: 0, of: lists.length };
  if (types.length === 0) return none;
  const known = new Set(types);
  const good = lists.filter((l) => l.every((f) => f.every((t) => known.has(t))));
  // Figures that look alike count together.
  const kinds = new Map<string, { f: Run[]; k: number }>();
  for (const f of figures) {
    const key = f.map(([t, n]) => `${t}x${n}`).join(' ');
    const x = kinds.get(key);
    if (x) x.k++;
    else kinds.set(key, { f, k: 1 });
  }
  const heaps = new Map<TypeId, Map<number, number>>();
  for (const f of figures) for (const [t, n] of f) {
    const h = heaps.get(t) ?? heaps.set(t, new Map()).get(t)!;
    h.set(n, (h.get(n) ?? 0) + 1);
  }
  /** Figures in which each sign stands by itself, and those in which others stand beside it. */
  const alone = new Map(types.map((t) => [t, figures.reduce((a, f) => { if (f.some(([u]) => u === t)) a[f.length === 1 ? 0 : 1]!++; return a; }, [0, 0] as [number, number])]));
  const plain = Math.min(...types.map(marks));
  const score = (v: ReadonlyMap<TypeId, number>, system: readonly number[], bigFirst: boolean): number => {
    const used = new Set(v.values()), top = Math.max(...used);
    let s = SKIPPED * system.filter((x) => x < top && !used.has(x)).length;
    for (const [t, x] of v) {
      if (x === 1 && marks(t) === plain) s += PLAIN;
      if (x === 0) s += STRANGER;
    }
    for (const x of used) {
      const [main, ...others] = types.filter((t) => v.get(t) === x);
      if (x === 0 || main === undefined) continue;
      for (const t of others) s += TWINS + unlike(alone.get(t)!, alone.get(main)!);
    }
    const most = system.map((x) => heapOf(system, x)), level = new Map(system.map((x, i) => [x, i]));
    for (const { f, k } of kinds.values()) {
      const n = most.map(() => 0);
      let own = 0;
      f.forEach(([t, many], i) => {
        const x = v.get(t);
        if (x === undefined) return void (own += dlog(SLIP / 10));
        if (x === 0) return void (own += dlog(i !== (bigFirst ? f.length - 1 : 0) ? SLIP / 10 : (f.length === 1 ? BY_ITSELF : BEHIND) * (many === 1 ? 1 : 0.1)));
        n[level.get(x)!]! += many;
        const y = v.get(f[i + 1]?.[0] ?? -1);
        if (y) own += dlog(x === y ? SPLIT : x > y === bigFirst ? 1 - SLIP : SLIP);
      });
      const highest = n.findLastIndex((x) => x > 0), lowest = n.findIndex((x) => x > 0);
      if (highest >= 0) own += dlog(heap(n[highest]!, most[highest]!, true)) - (LARGE * dlog(system[highest]!)) / Math.LN10;
      if (highest > 0) own += dlog(lowest > 0 ? ROUND : 1 - ROUND);
      for (let l = lowest; l < highest; l++) own += dlog(heap(n[l]!, most[l]!, false));
      s += k * own;
    }
    for (const l of good) if (addsUp(l, (t) => v.get(t) ?? 0)) s += ADDS;
    for (const l of lessons) {
      const c = countOf(l.map((f) => numberOf({ types: f }, v)));
      if (c.run >= 3 && c.from % c.by === 0) s += COUNTS * c.right;
    }
    return s;
  };
  let best = { s: -Infinity, v: new Map<TypeId, number>(), system: SYSTEMS[0]!, bigFirst: true };
  const all: { s: number; v: Map<TypeId, number> }[] = [];
  for (const system of SYSTEMS)
    for (const bigFirst of [true, false]) {
      // Whatever is heaped most is the stroke; the others find their places one after the other.
      const long = types.map((t) => [t, [...heaps.get(t)!].reduce((a, [n, k]) => a + (n >= 3 ? n * k : 0), 0)] as const).sort((a, b) => b[1] - a[1]);
      for (const [unit] of long.slice(0, 3)) {
        const v = new Map<TypeId, number>([[unit, 1]]);
        let s = score(v, system.values, bigFirst);
        for (let round = 0; round < 3; round++) {
          const old = s;
          for (const t of types) {
            // Without strokes nobody can count.
            if (t === unit) continue;
            const was = v.get(t);
            let top = was;
            for (const x of [undefined, 0, ...system.values]) {
              if (x === was) continue;
              if (x === undefined) v.delete(t);
              else v.set(t, x);
              const n = score(v, system.values, bigFirst);
              if (n > s + 1e-9) [s, top] = [n, x];
            }
            if (top === undefined) v.delete(t);
            else v.set(t, top);
          }
          if (s === old) break;
        }
        const mine = s + dlog(system.usual) + (bigFirst ? 0 : dlog(0.15));
        all.push({ s: mine, v: new Map(v) });
        if (mine > best.s) best = { s: mine, v: new Map(v), system, bigFirst };
      }
    }
  // How sure: against every other value for the sign in the same system, and against all other ways to count that were tried.
  const sure = new Map<TypeId, number>();
  const base = score(best.v, best.system.values, best.bigFirst);
  for (const [t, x] of best.v) {
    let other = 0;
    for (const y of [0, ...best.system.values]) if (y !== x && !(x === 1 && [...best.v.values()].filter((z) => z === 1).length === 1)) other += dexp(Math.max(-40, score(new Map(best.v).set(t, y), best.system.values, best.bigFirst) - base));
    const ways = all.reduce((a, w) => a + (w.v.get(t) === x ? 0 : dexp(Math.max(-40, w.s - best.s))), 0);
    sure.set(t, 1 / (1 + other + ways));
  }
  const most = new Map(types.map((t) => [t, Math.max(1, ...[...heaps.get(t)!].filter(([, k]) => k > 1).map(([n]) => n))]));
  return { values: best.v, sure, uses: count, most, sums: good.filter((l) => addsUp(l, (t) => best.v.get(t) ?? 0)).length, of: lists.length };
}
