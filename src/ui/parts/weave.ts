/**
 * Where everything stands in the drawing of a word's way through time. Every sound is a thread that runs from the top down.
 * Years stand on a ruler at the left; it is stretched where much happened and shortened where nothing did, for otherwise
 * ten changes of one century would lie on top of each other and two thousand quiet years would be an empty page.
 */
import { breadth, type PathRow, type PathStrand } from '../../worker/queries/rich.ts';

export interface Weave {
  width: number;
  height: number;
  /** Between the letters of a word. */
  pitch: number;
  /** Heights of letters: of whole words and of single changed sounds. */
  big: number;
  small: number;
  /** Where the words beside the drawing begin, and how wide they may be. */
  text: { left: number; width: number };
  ruler: { left: number; ticks: { y: number; long: boolean }[] };
  slots: Slot[];
  threads: { d: string; loud: boolean }[];
  /** Where a sound was lost. */
  ends: { x: number; y: number }[];
  letters: { x: number; y: number; ipa: string; stress?: 'kept' | 'moved'; fresh: boolean; full: boolean; slot: number }[];
}

/** What stands at one height: a row, or rows of several words that changed in the same year. */
export interface Slot {
  y: number;
  year: number;
  rows: PathRow[];
}

const RULER = 44;
const CLEAR = 13;
/** Pixels for a year, and the least and the most there may be between two rows. */
const PACE = 0.085;
const MOST = 66;

export function weave(strands: readonly PathStrand[], width: number): Weave {
  const wide = width >= 680;
  const n = breadth(strands);
  const column = wide ? Math.max(340, width * 0.42) : Math.max(148, width * 0.36);
  const pitch = Math.max(13, Math.min(wide ? 38 : 27, (width - RULER - CLEAR * 2 - column) / n));
  const text = { left: RULER + CLEAR * 2 + n * pitch, width: 0 };
  // Too many sounds for a small page: the drawing becomes wider than it, and is pushed about.
  text.width = Math.max(120, width - text.left);

  // Where the strands stand beside each other.
  const at = new Map<number, number>();
  const place = (k: number, left: number): void => {
    at.set(k, left);
    let x = left;
    for (const j of strands[k]!.joins) {
      place(j, x);
      x += breadth(strands, j) + 1.2;
    }
  };
  place(strands.length - 1, 0);
  const x = (k: number, i: number): number => RULER + CLEAR + (at.get(k)! + i + 0.5) * pitch;

  // Rows of all strands in the order of time. Rows of one year stand side by side if they belong to different words.
  const order = strands.flatMap((s, k) => s.rows.map((row, r) => ({ k, r, row }))).sort((a, b) => a.row.year - b.row.year || a.k - b.k || a.r - b.r);
  const slots: (Slot & { strands: number[] })[] = [];
  const height = new Map<PathRow, number>();
  const inside = (k: number, of: number): boolean => k === of || strands[of]!.joins.some((j) => inside(k, j));
  for (const { k, row } of order) {
    const last = slots.at(-1);
    if (last && last.year === row.year && !last.strands.some((o) => inside(o, k))) {
      last.rows.push(row);
      last.strands.push(k);
    } else slots.push({ y: 0, year: row.year, rows: [row], strands: [k] });
  }
  let y = 26;
  slots.forEach((s, i) => {
    if (i > 0) {
      const before = slots[i - 1]!;
      const quiet = Math.min(MOST, (s.year - before.year) * PACE);
      y += Math.max(room(before, text.width, wide), quiet) + (s.rows.some((r) => r.border) ? 16 : 0);
    }
    s.y = y;
    for (const r of s.rows) height.set(r, y);
  });

  const threads: Weave['threads'] = [];
  const ends: Weave['ends'] = [];
  const signs: Weave['letters'] = [];
  const slotOf = new Map<PathRow, number>(slots.flatMap((s, i) => s.rows.map((r) => [r, i] as const)));
  strands.forEach((s, k) => {
    s.rows.forEach((row, r) => {
      const y1 = height.get(row)!;
      row.letters.forEach((l, i) => {
        if (row.full || l.fresh || l.stress === 'moved') signs.push({ x: x(k, i), y: y1, ipa: row.full || l.fresh ? l.ipa : '', ...(l.stress ? { stress: l.stress } : {}), fresh: l.fresh, full: row.full, slot: slotOf.get(row)! });
      });
      // What stood above: the row before, or the last rows of all that run in here.
      const above = r > 0 ? s.rows[r - 1]!.letters.map((l, i) => ({ l, x: x(k, i), y: height.get(s.rows[r - 1]!)!, full: s.rows[r - 1]!.full })) : s.joins.flatMap((j) => {
        const last = strands[j]!.rows.at(-1)!;
        return last.letters.map((l, i) => ({ l, x: x(j, i), y: height.get(last)!, full: last.full }));
      });
      const kept = new Set<number>();
      row.letters.forEach((l, i) => {
        if (l.from < 0 || !above[l.from]) return;
        kept.add(l.from);
        const a = above[l.from]!;
        threads.push({ d: thread(a.x, a.y, x(k, i), y1), loud: l.loud === true && a.l.loud === true });
      });
      above.forEach((a, i) => {
        if (kept.has(i)) return;
        // It ends before its neighbours close the gap.
        const stop = Math.max(a.y + (a.full ? 23 : 15), y1 - 36);
        threads.push({ d: thread(a.x, a.y, a.x, stop), loud: false });
        ends.push({ x: a.x, y: stop });
      });
    });
  });

  // A century is as long as the space between the rows around it allows.
  const ticks: Weave['ruler']['ticks'] = [];
  for (let i = 1; i < slots.length; i++) {
    const [a, b] = [slots[i - 1]!, slots[i]!];
    if (b.year <= a.year) continue;
    for (let c = Math.ceil((a.year + 1) / 100) * 100; c < b.year; c += 100) ticks.push({ y: a.y + ((c - a.year) / (b.year - a.year)) * (b.y - a.y), long: c % 1000 === 0 });
  }
  return {
    width: Math.max(width, text.left + text.width), height: y + room(slots.at(-1)!, text.width, wide) + 4, pitch, big: Math.min(wide ? 29 : 23, pitch * 0.98), small: Math.min(wide ? 23 : 19, pitch * 0.86),
    text, ruler: { left: RULER, ticks }, slots: slots.map(({ y: top, year, rows }) => ({ y: top, year, rows })), threads, ends, letters: signs,
  };
}

/** Straight down, and to the side only on the last stretch, where something has made room. */
function thread(x1: number, y1: number, x2: number, y2: number): string {
  const f = (v: number): string => v.toFixed(1);
  if (Math.abs(x1 - x2) < 0.5) return `M${f(x1)} ${f(y1)}V${f(y2)}`;
  const bend = Math.min(y2 - y1, 26 + Math.abs(x2 - x1) * 0.35);
  const y0 = y2 - bend;
  return `M${f(x1)} ${f(y1)}V${f(y0)}C${f(x1)} ${f(y0 + bend * 0.55)} ${f(x2)} ${f(y2 - bend * 0.55)} ${f(x2)} ${f(y2)}`;
}

/** Whether a row names the language it enters: of two words that enter one together only the last does. */
export const enters = (rows: readonly PathRow[], i: number): boolean => rows[i]!.border !== undefined && rows[i + 1]?.border?.id !== rows[i]!.border!.id;

const lengthOf = (r: PathRow, wide: boolean, named: boolean): number => (named ? r.border!.text.length + 1 : 0) + ((wide && r.more) || r.text).reduce((n, b) => n + (typeof b === 'string' ? b.length : 'ipa' in b ? b.ipa.length : 'cite' in b ? b.cite.length : b.text.length), 0);

/** The height that the words beside a row need. */
function room(s: { rows: PathRow[] }, width: number, wide: boolean): number {
  const lines = s.rows.reduce((n, r, i) => n + 4 + (wide ? Math.max(1, Math.ceil((lengthOf(r, true, enters(s.rows, i)) * 7.3) / (width - 130))) * 24 : 21 + Math.ceil((lengthOf(r, false, enters(s.rows, i)) * 6.5) / width) * 18), 0);
  return Math.max(wide ? 34 : 40, lines + 6, s.rows.some((r) => r.full) ? 42 : 0);
}
