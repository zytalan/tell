/**
 * Where every language of the tree lies. Time goes along, and across it the languages lie beside each other like the arms of a
 * delta: always in the same order, so that no line ever crosses another, each as broad as its speakers were many, and as
 * little moved to and fro as the others allow.
 *
 * North is up as far as it goes: the families stand in the order in which they live from the north to the south, and a daughter
 * leaves her mother on the side to which her people went. Of the daughters on one side the later ones lie nearer to the mother:
 * they have to come out between her and those who left before.
 */
import type { TreeModel } from '../../worker/queries/tree.ts';

export interface Bed {
  id: number;
  /** Index on the grid of years of the first and the last point; `y` and `w` have one value for each from `a` to `b`. */
  a: number;
  b: number;
  /** Middle and breadth, in the units of the layout. */
  y: Float64Array;
  w: Float64Array;
}

export interface Laid {
  /** Years between two points, and the year of the first. */
  step: number;
  from: number;
  beds: Bed[];
  /** All languages from the top to the bottom. */
  order: number[];
  /** Where a family died out long before the end: the middle of the bed that stays empty behind its last language, from point to point. */
  wakes: Map<number, Float64Array>;
  breadth: number;
  /** Units for a million speakers. */
  scale: number;
  /** The least breadth: a line that only says that somebody spoke. */
  hair: number;
}

const STEP = 50;
/** Years in which a daughter comes away from her mother, and in which a line grows broad where counting begins and thin where it ends. */
const APART = 170;
const FADE = 160;
/** How much of the whole breadth the fullest year may take. The rest is there so that lines can give way to each other gently. */
const FULL = 0.88;

/** Where a family died out early its bed stays empty for some years, broad enough for a line that says so. */
const WAKE = 1500;
const EPITAPH = 15;

const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** A row of numbers without its small jerks: every one becomes the mean of those around it, three times over. */
function even(xs: readonly number[], reach: number): number[] {
  let out = [...xs];
  for (let turn = 0; turn < 3; turn++)
    out = out.map((_, j) => {
      let [sum, n] = [0, 0];
      for (let k = Math.max(0, j - reach); k <= Math.min(out.length - 1, j + reach); k++) [sum, n] = [sum + out[k]!, n + 1];
      return sum / n;
    });
  return out;
}

/** The greatest of all numbers within a reach, at every place. */
const crest = (xs: readonly number[], reach: number): number[] => xs.map((_, j) => Math.max(...xs.slice(Math.max(0, j - reach), j + reach + 1)));

/** Families from north to south, and in each the languages so that nothing has to cross. */
export function orderOf(m: Pick<TreeModel, 'lects'>): number[] {
  const { lects } = m;
  const daughters = lects.map((): number[] => []);
  const roots: number[] = [];
  for (const l of lects) (l.parent < 0 ? roots : daughters[l.parent]!).push(l.id);
  // Where a whole family lived: every language counts as much as it had speakers.
  const [sum, all] = [new Map<number, number>(), new Map<number, number>()];
  for (const l of lects) {
    const n = 1 + l.heads.reduce((a, b) => a + b, 0);
    sum.set(l.family, (sum.get(l.family) ?? 0) + n * l.north);
    all.set(l.family, (all.get(l.family) ?? 0) + n);
  }
  const north = (root: number): number => sum.get(root)! / all.get(root)!;
  roots.sort((a, b) => north(b) - north(a) || a - b);
  const out: number[] = [];
  const put = (id: number): void => {
    const born = [...daughters[id]!].sort((a, b) => lects[a]!.born - lects[b]!.born || a - b);
    const up = born.filter((d) => lects[d]!.north >= lects[id]!.north);
    up.forEach(put);
    out.push(id);
    born.filter((d) => !up.includes(d)).reverse().forEach(put);
  };
  roots.forEach(put);
  return out;
}

/** Speakers in a year between two counts; before the first and after the last count nobody knows. */
export function speakers(l: { first: number; heads: number[] }, step: number, year: number): number {
  if (l.heads.length === 0) return 0;
  const x = Math.max(0, Math.min(l.heads.length - 1, (year - l.first) / step));
  const i = Math.floor(x);
  const [a, b] = [l.heads[i]!, l.heads[Math.min(l.heads.length - 1, i + 1)]!];
  return a + (b - a) * (x - i);
}

export function layOut(m: TreeModel, breadth: number, hair = 0.9): Laid {
  const n = Math.ceil((m.present - m.dawn) / STEP) + 1;
  const yearAt = (j: number): number => Math.min(m.present, m.dawn + j * STEP);
  const order = orderOf(m);
  const place = new Int32Array(m.lects.length);
  order.forEach((id, i) => (place[id] = i));

  const known = (year: number): number => smooth((year + FADE) / FADE) * smooth((m.counted + FADE - year) / FADE);
  const heard = new Map<number, number>();
  for (const l of m.lects) heard.set(l.family, Math.max(heard.get(l.family) ?? -Infinity, l.died));
  const heads = m.lects.map((l) => {
    const a = Math.max(0, Math.ceil((l.born - m.dawn) / STEP));
    const end = Math.max(a, Math.min(n - 1, Math.floor((l.died - m.dawn) / STEP)));
    const b = l.died === heard.get(l.family) && l.died < m.present - WAKE ? end + Math.floor(WAKE / STEP) - 1 : end;
    return { a, b, end, n: Float64Array.from({ length: b - a + 1 }, (_, k) => (a + k > end ? 0 : (speakers(l, m.step, yearAt(a + k)) / 1e6) * known(yearAt(a + k)))) };
  });
  // Who is there at each point of the grid, from the top to the bottom.
  const there: number[][] = Array.from({ length: n }, () => []);
  for (const id of order) for (let j = heads[id]!.a; j <= heads[id]!.b; j++) there[j]!.push(id);

  // The gaps are as small as eyes can tell apart; what they leave is for the speakers.
  const most = Math.max(...there.map((x) => x.length));
  const gap = Math.max(1.4, Math.min(9, (0.3 * breadth) / most));
  const between = 5 * gap;
  const apart = (up: number, down: number, year: number): number => {
    const [a, b] = [m.lects[up]!, m.lects[down]!];
    if (a.family !== b.family) return between;
    const young = Math.max(a.born, b.born);
    return gap * (0.12 + 0.88 * smooth((year - young) / APART));
  };
  // A line holds the room that it needs in its best year for some time before and after: else its neighbours would start aside
  // for one count and fall back for the next.
  const room = heads.map((h) => even(crest([...h.n], 4), 1));
  const gaps = there.map((ids, j) => ids.reduce((sum, id, i) => sum + (i > 0 ? apart(ids[i - 1]!, id, yearAt(j)) : 0) + (j > heads[id]!.end ? EPITAPH : 0), 0));
  const people = there.map((ids, j) => ids.reduce((sum, id) => sum + room[id]![j - heads[id]!.a]!, 0));
  let scale = Infinity;
  there.forEach((ids, j) => {
    if (people[j]! > 0) scale = Math.min(scale, (breadth * FULL - gaps[j]! - ids.length * hair) / people[j]!);
  });
  scale = Math.max(0.2, scale);

  // How broad the whole is: always a little more than it needs, and never in a hurry, so that a bad year of one people does
  // not make all the others start aside.
  const need = there.map((ids, j) => gaps[j]! + ids.length * hair + people[j]! * scale);
  const wide = even(crest(need, 5), 6).map((x) => Math.min(breadth, x * 1.06));

  const beds: Bed[] = heads.map(({ a, b, n: h }, id) => ({ id, a, b, y: new Float64Array(b - a + 1), w: Float64Array.from(h, (x) => hair + x * scale) }));
  const claim = (id: number, j: number): number => hair + room[id]![j - beds[id]!.a]! * scale + (j > heads[id]!.end ? EPITAPH : 0);

  /** Puts all that are there at one point as near as they can lie to where they would like to, in their order: isotonic regression. */
  const settle = (j: number, want: (id: number) => number): void => {
    const ids = there[j]!;
    if (ids.length === 0) return;
    const year = yearAt(j);
    const off = new Float64Array(ids.length);
    for (let i = 1; i < ids.length; i++) {
      off[i] = off[i - 1]! + (claim(ids[i - 1]!, j) + claim(ids[i]!, j)) / 2 + apart(ids[i - 1]!, ids[i]!, year);
    }
    const [lo, hi] = [claim(ids[0]!, j) / 2, breadth - off[ids.length - 1]! - claim(ids.at(-1)!, j) / 2];
    // Blocks of lines that push against each other move as one.
    const block: { sum: number; weight: number; n: number }[] = [];
    ids.forEach((id, i) => {
      const bed = beds[id]!;
      const weight = 0.6 + bed.w[j - bed.a]!;
      let now = { sum: (want(id) - off[i]!) * weight, weight, n: 1 };
      while (block.length > 0 && block.at(-1)!.sum / block.at(-1)!.weight > now.sum / now.weight) {
        const up = block.pop()!;
        now = { sum: up.sum + now.sum, weight: up.weight + now.weight, n: up.n + now.n };
      }
      block.push(now);
    });
    let i = 0;
    for (const x of block) {
      const at = Math.max(lo, Math.min(Math.max(lo, hi), x.sum / x.weight));
      for (let k = 0; k < x.n; k++, i++) {
        const bed = beds[ids[i]!]!;
        bed.y[j - bed.a] = at + off[i]!;
      }
    }
  };

  // At first every line lies where those above it leave it, the whole of them in the middle and with all its room between them.
  for (let j = 0; j < n; j++) {
    const ids = there[j]!;
    const loose = gaps[j]! > 0 ? Math.max(1, (wide[j]! - need[j]! + gaps[j]!) / gaps[j]!) : 1;
    let total = 0;
    const at: number[] = [];
    ids.forEach((id, i) => {
      const w = claim(id, j);
      if (i > 0) total += apart(ids[i - 1]!, id, yearAt(j)) * loose;
      at.push(total + w / 2);
      total += w;
    });
    ids.forEach((id, i) => (beds[id]!.y[j - beds[id]!.a] = at[i]! + (breadth - total) / 2));
  }

  // Then in turns: every line is drawn as straight as it likes, and all are put in order again.
  const wish = beds.map((b) => new Float64Array(b.y.length));
  const TURNS = 46;
  for (let turn = 0; turn < TURNS; turn++) {
    const stiff = 160 * Math.pow(0.02, turn / TURNS) + 2;
    for (const bed of beds) {
      const l = m.lects[bed.id]!;
      const mother = l.parent < 0 ? undefined : beds[l.parent]!;
      let start: number | undefined;
      if (mother && bed.a >= mother.a && bed.a <= mother.b) {
        const k = bed.a - mother.a;
        start = mother.y[k]! + (place[bed.id]! < place[mother.id]! ? -1 : 1) * (mother.w[k]! + bed.w[0]!) * 0.5;
      }
      straighten(bed.y, wish[bed.id]!, stiff, start);
    }
    for (let j = 0; j < n; j++) settle(j, (id) => wish[id]![j - beds[id]!.a]!);
  }
  const wakes = new Map<number, Float64Array>();
  beds.forEach((bed, id) => {
    const { a, end } = heads[id]!;
    if (bed.b === end) return;
    wakes.set(id, bed.y.slice(end - a));
    beds[id] = { id, a, b: end, y: bed.y.slice(0, end - a + 1), w: bed.w.slice(0, end - a + 1) };
  });
  return { step: STEP, from: m.dawn, beds, order, wakes, breadth, scale, hair };
}

/** The line that stays near to the points and turns as little as it can: a band of springs, solved in one go. `start` holds its first point. */
function straighten(y: Float64Array, out: Float64Array, stiff: number, start: number | undefined): void {
  const n = y.length;
  if (n === 1) return void (out[0] = start ?? y[0]!);
  const c = new Float64Array(n);
  const d = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const hold = i === 0 && start !== undefined ? 60 : 1;
    const target = i === 0 && start !== undefined ? start : y[i]!;
    const sides = (i > 0 ? stiff : 0) + (i < n - 1 ? stiff : 0);
    const below = i > 0 ? -stiff : 0;
    const div = hold + sides - below * (i > 0 ? c[i - 1]! : 0);
    c[i] = i < n - 1 ? -stiff / div : 0;
    d[i] = (hold * target - below * (i > 0 ? d[i - 1]! : 0)) / div;
  }
  out[n - 1] = d[n - 1]!;
  for (let i = n - 2; i >= 0; i--) out[i] = d[i]! - c[i]! * out[i + 1]!;
}
