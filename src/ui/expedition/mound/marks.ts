/** Where the numerals of the layers go: into the layer where there is room, else into the margin, with a line to what they mean. */
import { SQUARE, type Band, type Section } from '../../../view/section/geometry.ts';
import { X, Y, type Window } from '../../../view/section/draw.ts';

export interface Mark {
  layer: number;
  text: string;
  x: number;
  y: number;
  /** In the margin: the end of the leader at the layer, and the side on which the text stands. */
  to?: { x: number; y: number };
  side?: Side;
}
type Side = 'left' | 'right';

/** Height of a line of numerals, and of the ring around one, for letters of thirteen pixels. */
const LINE = 14.5;
const ROOM = 19;
const LETTERS = 13;
/** From the edge of a trench to its numerals: as far as looks well, and as near as a leader can still be seen. */
const [OFF, NEAR] = [26, 13];

const middle = (b: Band, i: number): number => (b.upper[i]! + b.lower[i]!) / 2;

/** Pixels a numeral takes in the lettering of the drawing. */
export const widthOf = (text: string, letters = LETTERS): number => ([...text].reduce((n, c) => n + (c === 'I' ? 3.8 : 8.6), 0) * letters) / LETTERS;

/**
 * Numerals for every layer in sight. In the margin beside a trench they stand in the order of the layers and do not run into each
 * other; where a trench has more layers than lines, both margins are used, and if that is not enough the thinnest go without.
 */
export function marksOf(section: Section, label: (layer: number) => string, v: Window, keep?: number, letters = LETTERS): Mark[] {
  const [line, ring] = [(LINE * letters) / LETTERS, (ROOM * letters) / LETTERS];
  const wide = (b: Band): number => widthOf(label(b.layer), letters);
  const out: Mark[] = [];
  const said = new Set<number>();
  const trenches = section.stacks.map((s) => ({ s, bands: section.bands.filter((b) => b.at === s.dug.at) }));
  trenches.forEach(({ s, bands }, i) => {
    const beside: Record<Side, (typeof trenches)[number] | undefined> = {
      left: trenches[i - 1]?.s.dug.at === s.dug.at - 1 ? trenches[i - 1] : undefined,
      right: trenches[i + 1]?.s.dug.at === s.dug.at + 1 ? trenches[i + 1] : undefined,
    };
    const small: Band[] = [];
    for (const b of bands) {
      // On the whole mound a trench is a thread: there only the layer that is meant has its numeral.
      if (SQUARE * v.sx < 40 && b.layer !== keep) continue;
      if (said.has(b.layer) && !b.narrow && beside.left?.bands.some((x) => x.layer === b.layer && !x.narrow)) continue;
      const k = b.narrow ? 10 : 3;
      const [x, y] = [X(v, b.u[k]!), Y(v, middle(b, k))];
      const room = (b.upper[k]! - b.lower[k]!) * v.sy;
      const text = label(b.layer);
      if (y < 4 || y > v.h - 4) continue;
      // The same layer in the hole below its own floor needs no second numeral.
      if (b.narrow && bands.some((x) => !x.narrow && x.layer === b.layer)) continue;
      if (room >= ring + 2 && (b.u.at(-1)! - b.u[0]!) * v.sx > 12 * text.length + 34) {
        out.push({ layer: b.layer, text, x, y });
        said.add(b.layer);
      } else small.push(b);
    }
    if (small.length === 0) return;
    const edge = (b: Band, side: Side): { x: number; y: number } => {
      const n = side === 'left' ? 0 : b.u.length - 1;
      return { x: X(v, b.u[n]!), y: Y(v, middle(b, n)) };
    };
    /** Pixels between a layer and what is drawn beside it. Two holes side by side share the earth between them. */
    const gap = (b: Band, side: Side): number => {
      const other = beside[side];
      if (!other) return Infinity;
      if (!b.narrow) return 0;
      const near = other.bands.filter((x) => !x.narrow).length > 0 ? other.bands.filter((x) => !x.narrow) : other.bands;
      const far = near.map((x) => (side === 'left' ? x.u.at(-1)! : x.u[0]!));
      if (far.length === 0) return Infinity;
      const px = Math.abs((side === 'left' ? Math.max(...far) : Math.min(...far)) - (side === 'left' ? b.u[0]! : b.u.at(-1)!)) * v.sx;
      return near[0]!.narrow ? px / 2 : px;
    };
    const fits = (b: Band, side: Side): boolean => gap(b, side) >= NEAR + wide(b) + 3;
    const lists: Record<Side, Band[]> = { left: [], right: [] };
    const capacity = Math.floor((v.h - 8) / line);
    const both = small.filter((b) => fits(b, 'left') && fits(b, 'right'));
    const needsTwo = small.length > capacity * 0.8 || density(small, v, line) > 0.95;
    for (const b of small) {
      const n = both.indexOf(b);
      const side = n >= 0 ? (needsTwo && n % 2 === 1 ? 'left' : 'right') : fits(b, 'right') ? 'right' : fits(b, 'left') ? 'left' : undefined;
      if (side) lists[side].push(b);
    }
    for (const side of ['left', 'right'] as const) {
      let list = lists[side];
      if (list.length > capacity) {
        const thin = [...list].filter((b) => b.layer !== keep).sort((a, b) => a.thick - b.thick).slice(0, list.length - capacity);
        list = list.filter((b) => !thin.includes(b));
      }
      if (list.length === 0) continue;
      const ends = list.map((b) => edge(b, side));
      // They begin at the grass and run down from there: above it the names of the squares have their place.
      const from = Math.max(6, Math.min(ends[0]!.y - 1, v.h - 6 - (list.length - 1) * line));
      const ys = spread(ends.map((e) => e.y), line, from, v.h - 6);
      const off = Math.min(OFF, ...list.map((b) => gap(b, side) - wide(b) - 3));
      // One margin for the whole trench, beside its widest part where numerals of the wide part stand in it.
      const x = side === 'left' ? Math.min(...ends.map((e) => e.x)) - off : Math.max(...ends.map((e) => e.x)) + off;
      list.forEach((b, k) => out.push({ layer: b.layer, text: label(b.layer), x, y: ys[k]!, to: ends[k]!, side }));
    }
  });
  return out;
}

/** How full a margin would be where it is fullest: lines needed in a stretch of the trench to lines there are. */
function density(list: readonly Band[], v: Window, line: number): number {
  let most = 0;
  const ys = list.map((b) => Y(v, middle(b, 10))).sort((a, b) => a - b);
  for (let i = 0; i + 12 <= ys.length; i += 4) most = Math.max(most, (12 * line) / Math.max(1, ys[Math.min(ys.length - 1, i + 12)]! - ys[i]!));
  return most;
}

/** Move lines apart until none covers another, as little as possible, and keep them on the paper. */
export function spread(wanted: readonly number[], gap: number, from: number, to: number): number[] {
  // Runs of lines that touch move together, around the middle of what they wanted.
  const runs: { n: number; sum: number }[] = [];
  const top = (r: { n: number; sum: number }): number => Math.max(from, Math.min(to - (r.n - 1) * gap, r.sum / r.n - ((r.n - 1) * gap) / 2));
  for (const y of wanted) {
    runs.push({ n: 1, sum: y });
    while (runs.length > 1) {
      const [a, b] = [runs.at(-2)!, runs.at(-1)!];
      if (top(a) + a.n * gap <= top(b)) break;
      runs.splice(-2, 2, { n: a.n + b.n, sum: a.sum + b.sum });
    }
  }
  return runs.flatMap((r) => Array.from({ length: r.n }, (_, i) => top(r) + i * gap));
}
