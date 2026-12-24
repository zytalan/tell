/**
 * Any lect in any year, worked out from the archive: the state of its mother at its birth, and then its own innovations
 * one after the other, carried out by the same function that carried them out the first time.
 */
import { Lru } from '../kernel/index.ts';
import { Living, firstAfter, type Namer } from './living.ts';
import { formAt } from './run.ts';
import { SOUND, STRIDE, kindOf, type Archive } from './store.ts';
import type { Form, LectId } from './types.ts';

/** Sound laws of a whole line of descent, oldest first. `lects` says in which of the ancestors each took place. */
export interface Line {
  years: Int32Array;
  laws: Int32Array;
  lects: Int32Array;
}

/** Entries between two states that are kept on the way through a long log. */
const MILESTONE = 700;

export class Replay {
  readonly archive: Archive;
  /** Gives the states a way to ask for names. */
  namer: Namer | null = null;
  private readonly states = new Lru<number, Living>(72);
  /** Which states of a lect may still be in the cache, by the number of entries that went into them. */
  private readonly kept = new Map<LectId, number[]>();
  private readonly lines = new Map<LectId, Line>();

  constructor(archive: Archive) {
    this.archive = archive;
  }

  /** The ancestor (or the lect itself) that was spoken in a year; the founder for years before all time. */
  ancestorAt(lect: LectId, year: number): LectId {
    const { infos } = this.archive;
    let l = lect;
    while (year < infos[l]!.born && infos[l]!.parent >= 0) l = infos[l]!.parent;
    return l;
  }

  /** Number of entries of the log of a lect that took effect up to and including a year. */
  entriesUntil(lect: LectId, year: number): number {
    const log = this.archive.logs[lect]!;
    let lo = 0;
    let hi = log.length / STRIDE;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (log[mid * STRIDE]! <= year) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * The lect as it was in a year, after everything that happened in it. Years between two innovations share one state, and
   * nobody may change it.
   */
  state(lect: LectId, year: number): Living {
    const l = this.ancestorAt(lect, year);
    const n = this.entriesUntil(l, year);
    const key = l * 1_000_000 + n;
    const hit = this.states.get(key);
    if (hit) return hit;
    const log = this.archive.logs[l]!;

    let from = -1;
    let living: Living | undefined;
    for (const k of this.kept.get(l) ?? [])
      if (k <= n && k > from) {
        const s = this.states.get(l * 1_000_000 + k);
        if (s) [from, living] = [k, s];
      }
    if (living) living = living.copy();
    else {
      from = 0;
      living = this.birth(l);
    }
    while (from < n) {
      const to = Math.min(n, (Math.floor(from / MILESTONE) + 1) * MILESTONE);
      living.replay(log, from, to);
      from = to;
      if (from < n) this.keep(l, from, living.copy());
    }
    this.keep(l, n, living);
    return living;
  }

  private keep(lect: LectId, n: number, living: Living): void {
    this.states.set(lect * 1_000_000 + n, living);
    const list = (this.kept.get(lect) ?? []).filter((k) => k !== n && this.states.get(lect * 1_000_000 + k) !== undefined);
    list.push(n);
    this.kept.set(lect, list);
  }

  /** All laws of a lect and its ancestors, each ancestor's only as far as this line shared them. */
  line(lect: LectId): Line {
    let line = this.lines.get(lect);
    if (!line) {
      const { infos, logs } = this.archive;
      const info = infos[lect]!;
      const years: number[] = [];
      const laws: number[] = [];
      const lects: number[] = [];
      if (info.parent >= 0) {
        const up = this.line(info.parent);
        const n = firstAfter(up.years, info.born);
        for (let i = 0; i < n; i++) {
          years.push(up.years[i]!);
          laws.push(up.laws[i]!);
          lects.push(up.lects[i]!);
        }
      }
      const log = logs[lect]!;
      for (let o = 0; o < log.length; o += STRIDE)
        if (kindOf(log[o + 1]!) === SOUND) {
          years.push(log[o]!);
          laws.push(log[o + 2]!);
          lects.push(lect);
        }
      line = { years: Int32Array.from(years), laws: Int32Array.from(laws), lects: Int32Array.from(lects) };
      this.lines.set(lect, line);
    }
    return line;
  }

  /** Carry a form through the laws of a line of descent with `from` < year <= `to`. */
  evolve(form: Form, lect: LectId, from: number, to: number): Form {
    if (to <= from) return form;
    const line = this.line(lect);
    return formAt(this.archive, line.years, line.laws, form, from, to);
  }

  /** The same step by step: each law that made a difference, with what came out of it. */
  steps(form: Form, lect: LectId, from: number, to: number): { year: number; lect: LectId; law: number; form: Form }[] {
    const line = this.line(lect);
    const out: { year: number; lect: LectId; law: number; form: Form }[] = [];
    let now = form;
    for (let i = firstAfter(line.years, from); i < line.years.length && line.years[i]! <= to; i++) {
      const [year, law] = [line.years[i]!, line.laws[i]!];
      const next = formAt(this.archive, [year], [law], now, year - 1, year);
      if (next !== now) out.push({ year, lect: line.lects[i]!, law, form: (now = next) });
    }
    return out;
  }

  /** The lect before its first own innovation, for whoever wants to run it. */
  private birth(lect: LectId): Living {
    const info = this.archive.infos[lect]!;
    const living = info.parent < 0 ? new Living(this.archive, lect, info.born, this.archive.dawns.get(lect)!) : this.state(info.parent, info.born).copy(lect, info.born);
    living.memo = new Map();
    living.namer = this.namer;
    return living;
  }

  /** Year of the last innovation up to a year; states only change there. */
  lastChange(lect: LectId, year: number): number {
    const l = this.ancestorAt(lect, year);
    const n = this.entriesUntil(l, year);
    return n > 0 ? this.archive.logs[l]![(n - 1) * STRIDE]! : this.archive.infos[l]!.born;
  }
}
