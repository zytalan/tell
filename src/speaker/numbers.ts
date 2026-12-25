/**
 * How many there were. The history counts heads up to its end; what became of the language in the two thousand years after
 * it is known only by its result, one speaker in the present. This is the curve between the two: a people that stays, and a
 * language that is not handed on any more, slowly at first and then within three generations.
 */
import { Rng, dexp } from '../kernel/index.ts';
import { POP_UNIT, type CommId, type History, type Snapshot } from '../history/types.ts';

export class Numbers {
  /** Year of the last head count, and what it was. */
  readonly end: number;
  readonly people: number;
  readonly now: number;
  private readonly counts: { year: number; heads: number }[];
  /** Years in which the number falls to its third part, towards the end. */
  private readonly pace: number;
  /** What the curve comes to in the present before it is rounded. The lower, the longer the speaker has been alone. */
  private readonly rest: number;

  constructor(seed: string, history: History) {
    const { last, snapshots, options } = history;
    this.now = options.presentYear;
    this.counts = snapshots.map((s) => ({ year: s.year, heads: heads(s, last) })).filter((s) => s.heads > 0);
    const final = this.counts.at(-1) ?? { year: options.endYear, heads: 1000 };
    this.end = final.year;
    this.people = final.heads;
    const rng = Rng.of(seed, 'speaker', 'curve');
    this.pace = rng.range(18, 22.5);
    this.rest = rng.range(0.78, 1.25);
  }

  /** Persons who speak the language in a year. */
  speakers(year: number): number {
    if (year >= this.now) return 1;
    if (year <= this.end) {
      let k = this.counts.length - 1;
      while (k > 0 && this.counts[k]!.year > year) k--;
      return this.counts[k]?.heads ?? this.people;
    }
    const x = this.people / (1 + (this.people / this.rest - 1) * dexp(-(this.now - year) / this.pace));
    return Math.max(1, Math.round(x));
  }

  /** The whole curve as points: the head counts, then every ten years, and year by year from a year on. */
  curve(from: number): [year: number, heads: number][] {
    const out: [number, number][] = this.counts.map((c) => [c.year, c.heads]);
    for (let y = this.end + 10; y < from; y += 10) out.push([y, this.speakers(y)]);
    for (let y = Math.max(from, this.end + 1); y <= this.now; y++) out.push([y, this.speakers(y)]);
    return out;
  }

  /** The first year in which there were no more than so many. */
  downTo(n: number): number {
    let year = this.now;
    while (year > this.end && this.speakers(year - 1) <= n) year--;
    return year;
  }

  /** Years in which somebody who spoke it died, one entry for each, for those who were alive in a year. */
  ends(from: number): number[] {
    const out: number[] = [];
    for (let y = from + 1; y <= this.now; y++) for (let k = this.speakers(y); k < this.speakers(y - 1); k++) out.push(y);
    return out;
  }
}

function heads(s: Snapshot, comm: CommId): number {
  let n = 0;
  for (let i = 0; i < s.comm.length; i++) if (s.comm[i] === comm) n += s.pop[i]!;
  return n * POP_UNIT;
}
