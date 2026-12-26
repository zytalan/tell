/**
 * What the signs of figures are worth. All over the world figures were strokes in heaps first, with a mark of its own for
 * each bundle, and there are not many ways of bundling: by fives, tens, twelves, scores, sixties. So a sign is worth what
 * its heaps say: strokes that go up to nine and never further are followed by a ten, strokes that go up to nineteen by a
 * score. The larger marks stand on one side. That settles most figures before a single account has been added up, and the
 * accounts that add up, and the lists of pupils that count from one, are the proof.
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
/** Two marks in the wrong order: slips of the clerk, and drawings sorted wrongly. */
const SLIP = 0.01;
/** Ten strokes where there is a mark for ten: people who counted by scores wrote ten so, and go on doing it when they have learnt to count by tens. */
const TEN = 0.05;
/** A bundle that nobody ever needed among so many figures. */
const SKIPPED = -4;
/** What it says for a sign that it is the plainest mark of all, if it is to be the stroke. */
const PLAIN = 1.5;
/** What it says for a set of values when a list adds up by it, and when a list counts on evenly. */
const ADDS = 2.5, COUNTS = 1.5;
const MOST = 8;

/** How many of a mark can stand in one figure before the next larger one takes their place. */
const heapOf = (system: readonly number[], x: number): number => {
  const i = system.indexOf(x);
  return (i + 1 < system.length ? system[i + 1]! / x : system[i]! / system[i - 1]!) - 1;
};

export interface FigureValues {
  values: Map<TypeId, number>;
  /** Per type the chance that its value is right. */
  sure: Map<TypeId, number>;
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

/** Chance of a heap of so many marks where there may be up to `most`: small numbers are commoner than large ones, but not by much. */
const heap = (n: number, most: number): number => {
  if (n > most) return n === 10 && most === 9 ? TEN : SLIP / 10;
  let all = 0;
  for (let i = 1; i <= most; i++) all += 1 / i;
  return (1 - TEN - SLIP) * (0.5 / most + 0.5 / (n * all));
};

/** The value of a figure, if every sign of it has one. */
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
  const none: FigureValues = { values: new Map(), sure: new Map(), sums: 0, of: lists.length };
  if (types.length === 0) return none;
  const known = new Set(types);
  const good = lists.filter((l) => l.every((f) => f.every((t) => known.has(t))));
  // How many figures have each heap, and how often one sign stands before another.
  const heaps = new Map<TypeId, Map<number, number>>(), order = new Map<TypeId, Map<TypeId, number>>();
  for (const f of figures)
    f.forEach(([t, n], i) => {
      const h = heaps.get(t) ?? heaps.set(t, new Map()).get(t)!;
      h.set(n, (h.get(n) ?? 0) + 1);
      const next = f[i + 1];
      if (next) (order.get(t) ?? order.set(t, new Map()).get(t)!).set(next[0], (order.get(t)!.get(next[0]) ?? 0) + 1);
    });
  const plain = Math.min(...types.map(marks));
  const score = (v: ReadonlyMap<TypeId, number>, system: readonly number[], bigFirst: boolean): number => {
    const used = new Set(v.values()), top = Math.max(...used);
    let s = SKIPPED * system.filter((x) => x < top && !used.has(x)).length;
    for (const [t, x] of v) if (x === 1 && marks(t) === plain) s += PLAIN;
    for (const t of types) {
      const x = v.get(t);
      const most = x === undefined ? 0 : heapOf(system, x);
      for (const [n, k] of heaps.get(t) ?? []) s += k * dlog(x === undefined ? SLIP / 10 : heap(n, most));
      for (const [u, k] of order.get(t) ?? []) {
        const y = v.get(u);
        if (x !== undefined && y !== undefined) s += k * (x !== y && x > y === bigFirst ? dlog(1 - SLIP) : dlog(SLIP));
      }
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
            for (const x of [undefined, ...system.values]) {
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
    for (const y of best.system.values) if (y !== x && !(x === 1 && [...best.v.values()].filter((z) => z === 1).length === 1)) other += dexp(Math.max(-40, score(new Map(best.v).set(t, y), best.system.values, best.bigFirst) - base));
    const ways = all.reduce((a, w) => a + (w.v.get(t) === x ? 0 : dexp(Math.max(-40, w.s - best.s))), 0);
    sure.set(t, 1 / (1 + other + ways));
  }
  return { values: best.v, sure, sums: good.filter((l) => addsUp(l, (t) => best.v.get(t) ?? 0)).length, of: lists.length };
}
