/** Who writes in a tradition, and how much: read off the towns whose masters keep clerks. */
import type { CommId, History } from '../history/types.ts';
import type { LectId, Tongues } from '../tongue/types.ts';

const STEP = 25;

/** The peoples who use one tradition, by their speech. */
export class Users {
  private readonly bins = new Map<LectId, Map<number, number>>();

  add(lect: LectId, from: number, to: number, weight: number): void {
    let m = this.bins.get(lect);
    if (!m) this.bins.set(lect, (m = new Map()));
    for (let y = from; y < to; ) {
      const next = Math.min(to, (Math.floor(y / STEP) + 1) * STEP);
      const k = Math.floor(y / STEP);
      m.set(k, (m.get(k) ?? 0) + (next - y) * weight);
      y = next;
    }
  }

  /** Town years of a lect around a year: a generation back, two to come. */
  use(lect: LectId, year: number): number {
    const m = this.bins.get(lect);
    const k = Math.floor(year / STEP);
    return m ? (m.get(k - 1) ?? 0) + (m.get(k) ?? 0) + (m.get(k + 1) ?? 0) : 0;
  }

  /** The speech in which most is written around a year, or -1. */
  main(year: number): LectId | -1 {
    let best = -1;
    let most = 0;
    for (const lect of this.lects()) {
      const u = this.use(lect, year);
      if (u > most) [best, most] = [lect, u];
    }
    return best;
  }

  lects(): LectId[] {
    return [...this.bins.keys()].sort((a, b) => a - b);
  }

  /** First and last year of use, to a generation, and all town years. */
  span(lect: LectId): { from: number; to: number; years: number } {
    let from = Infinity;
    let to = -Infinity;
    let years = 0;
    for (const [k, w] of this.bins.get(lect) ?? []) {
      from = Math.min(from, k * STEP);
      to = Math.max(to, (k + 1) * STEP);
      years += w;
    }
    return { from, to, years };
  }
}

/** The users of every tradition: the people of the towns, and those who rule them. */
export function usersOf(history: History, tongues: Tongues): Users[] {
  const out = history.traditions.map(() => new Users());
  const end = history.options.endYear;
  const speak = (tradition: number, comm: CommId, from: number, to: number, weight: number): void => {
    if (comm < 0 || to <= from) return;
    const turns = history.communities[comm]!.speech.map((s) => s.from).filter((y) => y > from && y < to);
    let a = from;
    for (const b of [...turns.sort((x, y) => x - y), to]) {
      out[tradition]!.add(tongues.lectOf(comm, a), a, b, weight);
      a = b;
    }
  };
  const during = (people: readonly { from: number; comm: CommId }[], tradition: number, from: number, to: number, weight: number): void => {
    people.forEach((p, i) => speak(tradition, p.comm, Math.max(from, i === 0 ? -Infinity : p.from), Math.min(to, people[i + 1]?.from ?? Infinity), weight));
  };
  for (const t of history.settlements) {
    const gone = t.abandoned < 0 ? end : t.abandoned;
    t.rule.forEach((r, i) => {
      if (r.polity < 0) return;
      const p = history.polities[r.polity]!;
      const until = Math.min(gone, t.rule[i + 1]?.from ?? end, p.ended < 0 ? end : p.ended);
      for (const w of p.writing) during(t.people, w.tradition, Math.max(r.from, w.from), Math.min(until, Math.max(w.to < 0 ? end : w.to, w.from + 1)), 1);
    });
  }
  // The chancery of a state writes as much as a town or two.
  for (const p of history.polities) for (const w of p.writing) during(p.people, w.tradition, w.from, Math.min(p.ended < 0 ? end : p.ended, Math.max(w.to < 0 ? end : w.to, w.from + 1)), 2);
  return out;
}
