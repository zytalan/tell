/**
 * A rhyme beside a row of signs. If it is what children once said at school when they wrote the row, then its first beat stood
 * for the first sign and so on, line by line; and in two or three thousand years, in the mouths of children who did not know
 * what they said, little of that has moved. The end is forgotten first. Once in a while a line in the middle is lost, two
 * lines or two beats have changed places, a beat falls out, or a stretch comes to sound like a word and becomes it. So the
 * plain walk from the first sign on is by far the likeliest, and each thing that has happened to it costs something, as often
 * as it happens (counted over the rhymes of many worlds, docs/notes/speaker.md).
 *
 * What speaks for a walk before a single sound is known are the lines: the rhyme takes breath where the pupils begin a new
 * line. Whatever else is known of the signs comes in from outside, as nats per beat and place.
 *
 * The walk is worked out line by line. What it has to remember between two lines is where the row goes on, and which stretch
 * was jumped over and may still come. All walks are summed, not only the best (`total`), and drawn by their chances (`draw`).
 */
import { dexp, dlog, type Rng } from '../kernel/index.ts';
import { bare, syllableCount } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { FullRow } from './rows.ts';

/** What has to be known of a rhyme: per line how many beats it has, and the chance of each that it has become a word. */
export interface Verse {
  lines: readonly number[];
  word?: ArrayLike<number>;
}

/** The rows of a script one after the other as places. Between two of them, and behind the last, places that nobody has seen. */
export interface Places {
  /** Per place: number of the row, and the place in it; -1 for a place that nobody has seen behind the row `behind`. */
  row: Int16Array;
  behind: Int16Array;
  at: Int16Array;
  /** Where each row begins and ends. */
  spans: { from: number; to: number }[];
  /** 1: a line begins here, 0: it does not, -1: nobody knows. */
  head: Int8Array;
  /** The chance that this is a place of the row and not a slip of somebody. */
  real: Float64Array;
  /** The chance that signs are missing before this place that nobody has written, as far as one sees. */
  hole: Float64Array;
}

/** So many beats may lie behind the end of a row that is known only in part. */
const BEYOND = 64;

export function placesOf(rows: readonly Pick<FullRow, 'signs' | 'breaks' | 'met' | 'lined'>[]): Places {
  const row: number[] = [], behind: number[] = [], at: number[] = [], head: number[] = [], real: number[] = [], hole: number[] = [];
  const spans: Places['spans'] = [];
  rows.forEach((r, k) => {
    const from = row.length, n = r.signs.length;
    // Lines are known where a piece shows more than one of them.
    const known = r.breaks.some((b) => b > 0);
    for (let i = 0; i < n; i++) {
      const met = r.met[i] ?? 1, near = Math.min(...[i - 2, i - 1, i + 1, i + 2].map((j) => (r.signs[j] ?? -1) < 0 ? Infinity : (r.met[j] ?? 1)));
      row.push(k);
      behind.push(k);
      at.push(i);
      // A pupil begins a new line only where the row does; but he goes on in the same line as long as there is room.
      const [begins, goesOn] = r.lined?.[i] ?? [Number(r.breaks.includes(i)), Number(known)];
      head.push(i === 0 || (begins > 0 && 5 * begins >= begins + goesOn) ? 1 : goesOn > 0 ? 0 : -1);
      real.push(r.signs[i]! < 0 ? 0.8 : Number.isFinite(near) && near >= 3 && met * 3 <= near ? 0.3 : met === 1 && near >= 2 && Number.isFinite(near) ? 0.75 : 0.99);
      const gap = r.signs[i]! < 0 || (i > 0 && r.signs[i - 1]! < 0);
      hole.push(gap ? 0.12 : Math.min(met, r.met[i - 1] ?? met) >= 2 ? 0.008 : 0.025);
    }
    spans.push({ from, to: row.length });
    for (let i = 0; i < BEYOND; i++) [row.push(-1), behind.push(k), at.push(-1), head.push(-1), real.push(1), hole.push(0)];
  });
  return { row: Int16Array.from(row), behind: Int16Array.from(behind), at: Int16Array.from(at), spans, head: Int8Array.from(head), real: Float64Array.from(real), hole: Float64Array.from(hole) };
}

/** What can happen, per beat or per line, over the whole time. */
export interface Ways {
  /** A beat has fallen out here; two have changed places. */
  lost: number;
  swap: number;
  /** A beat has no sign in the row although the row is known there, over what the row itself says. */
  none: number;
  /** A line is left out, lost or still to come; what was left out comes now. */
  leap: number;
  back: number;
  /** Whether the rhyme takes breath where the row begins a line. */
  breath: boolean;
}

/** The row of the school in which the rhyme was said, and that of a script that comes from the same school. */
export const OWN: Ways = { lost: 0.03, swap: 0.025, none: 0.03, leap: 0.14, back: 0.55, breath: true };
export const KIN: Ways = { lost: 0.14, swap: 0.02, none: 0.18, leap: 0.12, back: 0.4, breath: false };

/** For how many signs a beat stands that has become a word. */
const COVERS = [0.5, 0.45, 0.05];
/** How many beats the lines of rhymes have, over other worlds. */
const LENGTHS = [0, 0.02, 0.06, 0.18, 0.28, 0.26, 0.14, 0.04, 0.02];
/**
 * How often a line of the rhyme that has so many beats already ends where the row begins a new line, and where it does not as
 * far as one sees. Short lines of the row are sung in one breath, up to six beats.
 */
const TURNS = [0, 0.15, 0.4, 0.75, 0.94, 0.96, 0.97, 0.97];
const GOES = [0, 0.02, 0.03, 0.05, 0.08, 0.15, 0.5, 0.5];
/** The same where nobody knows the lines of the row. */
const EITHER = [0, 0.02, 0.06, 0.2, 0.38, 0.56, 0.7, 0.7];
/** A line that was left out has no more places than this. */
const LONG = 14;
/** What is so much less likely than the best is not followed, nor more than so many beginnings of a line. */
const DROP = 1e-6;
const MOST = 400;

/** Where one is between two lines. */
interface State {
  /** Where the row goes on. */
  front: number;
  /** The stretch that was left out and may still come. */
  from: number;
  to: number;
  /** Chances here are shares of the best after the same line. */
  p: number;
  came: { was: State; s: number; end: number; p: number }[];
}

/** What is known besides, as odds that a beat lies on a place: `say[beat * places + place]`, 1 where nothing is known. */
export type Say = Float64Array;

/** One line laid along the row from one place on: per beat a table over the places that are used up by then, and the sums at its end. */
interface Path {
  ends: Float64Array;
  table: Float64Array[];
}

export class Walks {
  readonly places: Places;
  readonly size: number;
  readonly beats: number;
  private readonly verse: Verse;
  private readonly first: number[] = [];
  private readonly ways: Ways;
  /** Per row of signs, the chance that it begins where the row of the school begins. */
  private readonly opens: readonly number[];
  /** How many beats a line of this rhyme has, whatever the row; and the share of places that begin a line. */
  private readonly usual: Float64Array;
  private readonly begins: number;
  /** Per place the chance that a beat belongs to it, to pass it over, and that a sign is missing before it. */
  private readonly use: Float64Array;
  private readonly skip: Float64Array;
  private readonly free: Float64Array;
  private say: Say | undefined;
  private paths: (Path | undefined)[] = [];
  /** All states after the last line. */
  private last: State[] = [];

  constructor(verse: Verse, places: Places, opens: readonly number[], ways: Ways) {
    [this.verse, this.places, this.size, this.ways, this.opens] = [verse, places, places.row.length, ways, opens];
    let k = 0;
    for (const n of verse.lines) [this.first.push(k), (k += n)];
    this.beats = k;
    // Lines of a rhyme are much alike: what is counted is only whether the long ones lie where the row has long ones.
    const most = Math.max(8, ...verse.lines) + 1;
    this.usual = new Float64Array(most + 1);
    for (let n = 1; n <= most; n++) this.usual[n] = 4 * (LENGTHS[n] ?? 0.01);
    for (const n of verse.lines) this.usual[n]!++;
    const all = this.usual.reduce((a, b) => a + b, 0);
    for (let n = 1; n <= most; n++) this.usual[n]! /= all;
    const { head, real, hole } = places;
    const heads = head.reduce((n, x) => n + Number(x === 1), 0), known = head.reduce((n, x) => n + Number(x >= 0), 0);
    this.begins = Math.min(0.5, Math.max(0.08, heads / Math.max(1, known)));
    this.use = real.map((r) => r * (1 - ways.lost));
    this.skip = this.use.map((u) => 1 - u);
    this.free = hole.map((h) => Math.min(0.9, Math.max(0.002, h + ways.none)));
  }

  /** The chance that a line that began at `s` ends before `q`. */
  private breath(s: number, q: number): number {
    const h = q < this.size ? this.places.head[q]! : -1;
    return (h < 0 ? EITHER : h === 1 ? TURNS : GOES)[Math.min(7, q - s)]!;
  }

  /** One line from the place `s` on. Column x: x places are used up. The second half: this beat was said before the one that stands before it. */
  private path(line: number, s: number): Path {
    const had = this.paths[line * this.size + s];
    if (had) return had;
    const { size, use, skip, free, say, verse } = this, { swap } = this.ways;
    const n = verse.lines[line]!, b0 = this.first[line]!, W = n + 8;
    const turn = n > 2 ? swap : 0;
    const table: Float64Array[] = [];
    let was = new Float64Array(2 * W);
    was[0] = 1;
    table.push(was);
    for (let k = 0; k < n; k++) {
      const now = new Float64Array(2 * W);
      const beat = b0 + k, word = verse.word?.[beat] ?? 0, row = beat * size;
      for (let x = 0; x < W; x++) {
        const a = was[x]!, q = s + x;
        if (a > 0 && q < size) {
          const go = a * (1 - free[q]! - turn);
          // On to the next place, or over one or two that are lost.
          let over = 1;
          for (let d = 0; d < 3 && x + d + 1 < W && q + d < size; d++) {
            const on = go * over * use[q + d]!;
            now[x + d + 1]! += on * (1 - word) * (say ? say[row + q + d]! : 1);
            // A word stands for one of them or for two, and says nothing of them.
            if (word > 0) for (let m = 0; m < 3 && x + d + m + 1 < W && q + d + m < size; m++) now[x + d + m + 1]! += on * word * COVERS[m]!;
            over *= skip[q + d]!;
          }
          // A beat whose sign nobody has written.
          now[x]! += a * free[q]!;
          // The one after it first.
          if (turn > 0 && k + 1 < n && x + 2 < W && q + 1 < size) now[W + x + 2]! += a * turn * use[q]! * use[q + 1]! * (say ? say[row + q + 1]! : 1);
        }
        const c = was[W + x]!;
        if (c > 0) now[x]! += c * (say ? say[row + s + x - 2]! : 1);
      }
      table.push(now);
      was = now;
    }
    // Where the line ends; its last beats may have fallen out.
    const ends = new Float64Array(W);
    let inside = 1;
    for (let e = 0; e < W; e++) {
      if (e > 1) inside *= 1 - this.breath(s, s + e - 1);
      let sum = 0, over = 1 - this.ways.lost;
      for (let d = 0; d < 3 && d <= e; d++) {
        sum += was[e - d]! * over;
        over *= s + e - d - 1 >= 0 && s + e - d - 1 < size ? skip[s + e - d - 1]! : 0;
      }
      ends[e] = !this.ways.breath || e === 0 ? sum : (sum * inside * this.breath(s, s + e)) / (this.usual[n] ?? 0.01);
    }
    return (this.paths[line * this.size + s] = { ends, table });
  }

  /** All walks at once. Returns ln of the odds against a rhyme that has nothing to do with the row. */
  run(say?: Say): number {
    this.say = say;
    this.paths = [];
    const { places, ways, size } = this, { head } = places;
    // How likely a line begins at each of these places, if it begins at one of them.
    const starts = (from: number, to: number): { q: number; p: number }[] => {
      const out: { q: number; p: number }[] = [];
      let sum = 0, near = 1;
      for (let q = from; q < Math.min(to, size); q++) {
        const p = (head[q] === 1 ? 1 : head[q] === 0 ? 0.03 : this.begins) * near;
        out.push({ q, p });
        sum += p;
        near *= 0.9;
      }
      for (const x of out) x.p /= sum;
      return out;
    };
    const leaps = new Map<number, { q: number; p: number }[]>();
    let now: State[] = [{ front: 0, from: 0, to: 0, p: 1, came: [] }];
    let nats = 0;
    for (let i = 0; i < this.verse.lines.length; i++) {
      const states = new Map<number, State>();
      const reach = (was: State, s: number, p: number, from: number, to: number, back: boolean): void => {
        if (p <= 0 || s >= size) return;
        const { ends } = this.path(i, s);
        for (let e = 0; e < ends.length; e++) {
          const x = was.p * p * ends[e]!;
          if (!(x > 0)) continue;
          const end = s + e;
          let [front, a, b] = [end, from, to];
          if (back) {
            // It came back to what was left out: what remains of that may come as well.
            front = Math.max(was.front, end);
            [a, b] = end >= was.to - 2 ? [0, 0] : [end, was.to];
          }
          const key = (front * 2048 + a) * 2048 + b;
          let st = states.get(key);
          if (!st) states.set(key, (st = { front, from: a, to: b, p: 0, came: [] }));
          st.p += x;
          st.came.push({ was, s, end, p: x });
        }
      };
      for (const st of now) {
        if (i === 0) {
          places.spans.forEach((r, k) => {
            const p = this.opens[k]!;
            reach(st, r.from, p * 0.9, 0, 0, false);
            // The second line first, or the beginning is not on the desk.
            for (const { q, p: w } of starts(r.from + 1, r.from + LONG)) reach(st, q, p * 0.07 * w, r.from, q, false);
            const all = starts(r.from + 1, r.to);
            for (const { q } of all) reach(st, q, (p * 0.03) / all.length, 0, 0, false);
          });
          continue;
        }
        const here = Math.min(st.front, size - 1);
        const back = st.to > st.from ? ways.back : 0;
        const beyond = places.row[here]! < 0 && places.spans.length > 1 ? 0.12 : 0;
        const on = 1 - back - ways.leap - beyond;
        reach(st, st.front, on, st.from, st.to, false);
        // The first beat of the line has fallen out, or the place is a slip.
        reach(st, st.front + 1, on * this.skip[here]!, st.from, st.to, false);
        let far = leaps.get(st.front);
        if (!far) leaps.set(st.front, (far = starts(st.front + 2, st.front + LONG)));
        for (const { q, p } of far) reach(st, q, ways.leap * p, st.front, q, false);
        if (back > 0) reach(st, st.from, back, 0, 0, true);
        // From behind the end of one row into another.
        if (beyond > 0) places.spans.forEach((r, k) => k !== places.behind[here] && reach(st, r.from, beyond / (places.spans.length - 1), 0, 0, false));
      }
      const all = [...states.values()].sort((a, b) => b.p - a.p);
      const top = all[0]?.p ?? 0;
      if (!(top > 0)) return -Infinity;
      now = all.slice(0, MOST).filter((s) => s.p > top * DROP);
      for (const s of now) s.p /= top;
      nats += dlog(top);
    }
    this.last = now;
    return nats + dlog(now.reduce((n, s) => n + s.p, 0));
  }

  /** One walk by its chance: per beat its place, -1 where its sign is not in the row. Only after `run`. */
  draw(rng: Rng): Int32Array {
    return this.trace((p) => rng.weighted(p));
  }

  /** The likeliest way back from the end. */
  best(): Int32Array {
    return this.trace((p) => p.reduce((b, x, i) => (x > p[b]! ? i : b), 0));
  }

  private trace(pick: (p: number[]) => number): Int32Array {
    const out = new Int32Array(this.beats).fill(-1);
    let st = this.last[pick(this.last.map((x) => x.p))]!;
    for (let i = this.verse.lines.length - 1; i >= 0; i--) {
      const c = st.came[pick(st.came.map((x) => x.p))]!;
      this.inside(i, c.s, c.end - c.s, out, pick);
      st = c.was;
    }
    return out;
  }

  /** The places of the beats of one line that begins at `s` and uses up `e` places. */
  private inside(line: number, s: number, e: number, out: Int32Array, pick: (p: number[]) => number): void {
    const { table } = this.path(line, s);
    const { size, use, skip, free, say, verse } = this, { row: rows } = this.places, { swap } = this.ways;
    const n = verse.lines[line]!, b0 = this.first[line]!, W = n + 8;
    const turn = n > 2 ? swap : 0;
    const tail: number[] = [];
    for (let d = 0, over = 1; d < 3 && d <= e; d++) {
      tail.push(table[n]![e - d]! * over);
      over *= s + e - d - 1 >= 0 && s + e - d - 1 < size ? skip[s + e - d - 1]! : 0;
    }
    let x = e - pick(tail), turned = false;
    for (let k = n - 1; k >= 0; k--) {
      const was = table[k]!, beat = b0 + k, word = verse.word?.[beat] ?? 0, row = beat * size;
      const from: { x: number; at: number; turned: boolean; p: number }[] = [];
      if (turned) from.push({ x: x - 2, at: s + x - 1, turned: false, p: 1 });
      else {
        for (let y = Math.max(0, x - 5); y <= x; y++) {
          const a = was[y]!, q = s + y;
          if (!(a > 0) || q >= size) continue;
          if (y === x) from.push({ x: y, at: -1, turned: false, p: a * free[q]! });
          const go = a * (1 - free[q]! - turn);
          let over = 1;
          for (let d = 0; d < 3 && q + d < size; d++) {
            const on = go * over * use[q + d]!;
            if (y + d + 1 === x) from.push({ x: y, at: q + d, turned: false, p: on * (1 - word) * (say ? say[row + q + d]! : 1) });
            if (word > 0 && x - y - d >= 1 && x - y - d <= 3) from.push({ x: y, at: q + d, turned: false, p: on * word * COVERS[x - y - d - 1]! });
            over *= skip[q + d]!;
          }
        }
        if (was[W + x]! > 0) from.push({ x, at: s + x - 2, turned: true, p: was[W + x]! * (say ? say[row + s + x - 2]! : 1) });
      }
      const c = from[pick(from.map((f) => f.p))]!;
      out[beat] = c.at >= 0 && c.at < size && rows[c.at]! < 0 ? -1 : c.at;
      [x, turned] = [c.x, c.turned];
    }
  }
}

/** The rhyme as it was heard. A beat that says the same as a word one knows is mostly what children have made of one or two; one that is longer than the others now and then. */
export function verseOf(lines: readonly (readonly Form[])[], known: Iterable<Form>): Verse {
  const words = new Set([...known].map(bare));
  const beats = lines.flat().map(bare);
  const short = beats.filter((b) => syllableCount(b) <= 1).length > 0.6 * beats.length;
  return {
    lines: lines.map((l) => l.length),
    word: beats.map((b) => (b.length >= 3 && words.has(b) ? 0.75 : short && syllableCount(b) > 1 ? 0.15 : 0)),
  };
}

/** The chance of each row that it begins where the school began: there most of the pieces begin. */
export function openings(rows: readonly Pick<FullRow, 'from'>[]): number[] {
  const n = rows.map((r) => 0.2 + r.from.filter((f) => f.at <= 1).length);
  const sum = n.reduce((a, b) => a + b, 0);
  return n.map((x) => x / sum);
}
