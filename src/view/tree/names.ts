/**
 * Where names stand on the river: in the stream where it is broad enough, beside it where there is room, and otherwise not
 * at all until one comes closer. They follow the bends of their stream as the names of rivers do on a map. No two of them
 * touch; the language with more speakers in all its years comes first.
 */
import { half, X, Y, yearAt, type Eye } from './painter.ts';
import { lie, room, type Stream } from './stream.ts';

export interface Patch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Lettered {
  key: string;
  text: string;
  /** The line on which it stands, from its beginning on. */
  line: [number, number][];
  size: number;
  /** In the stream, on its wash; or on the paper beside it. */
  inside: boolean;
}

export const LETTER = 12;
/** A line of letters needs so much height, and so much more may a stream bend under a name. */
const HIGH = 0.82;

export const touches = (a: Patch, b: Patch, by = 0): boolean => a.x0 < b.x1 + by && b.x0 < a.x1 + by && a.y0 < b.y1 + by && b.y0 < a.y1 + by;

/** The patch that a word covers which stands on a line. */
export function patchOf(line: readonly (readonly [number, number])[], size: number): Patch {
  const ys = line.map(([, y]) => y);
  return { x0: line[0]![0] - 2, x1: line.at(-1)![0] + 2, y0: Math.min(...ys) - size * HIGH, y1: Math.max(...ys) + size * 0.24 };
}

/** The line in the middle of a stream, moved aside, on which a word of some width can stand. */
export function lineAt(s: Stream, e: Eye, x: number, width: number, aside: (h: number) => number): [number, number][] {
  const n = Math.max(2, Math.ceil(width / 9));
  return Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const px = x + (width * i) / n;
    const at = lie(s, yearAt(e, px));
    return [px, Y(e, at.y) + aside(half(e, at.w))];
  });
}

export interface Named {
  stream: Stream;
  text: string;
}

export function placeNames(list: readonly Named[], e: Eye, frame: Patch, taken: Patch[], measure: (text: string, size: number) => number): Lettered[] {
  const out: Lettered[] = [];
  for (const { stream: s, text } of list) {
    const from = Math.max(frame.x0 + 4, X(e, s.x[0]!));
    const to = Math.min(frame.x1 - 4, X(e, s.x.at(-1)!));
    const width = measure(text, LETTER);
    if (to - from < width * 0.7) continue;
    const found = inStream(s, e, from, to, text, measure, frame, taken) ?? beside(s, e, from, to, width, frame, taken);
    if (!found) continue;
    taken.push(patchOf(found.line, found.size));
    out.push({ key: `l${s.id}`, text, ...found });
  }
  return out;
}

type Found = Pick<Lettered, 'line' | 'size' | 'inside'>;

const free = (line: [number, number][], size: number, frame: Patch, taken: readonly Patch[]): boolean => {
  const p = patchOf(line, size);
  return p.y0 > frame.y0 && p.y1 < frame.y1 && !taken.some((t) => touches(p, t, 3));
};

function inStream(s: Stream, e: Eye, from: number, to: number, text: string, measure: (text: string, size: number) => number, frame: Patch, taken: readonly Patch[]): Found | undefined {
  let broadest = 0;
  for (let x = from; x <= to; x += 16) broadest = Math.max(broadest, 2 * half(e, lie(s, yearAt(e, x)).w));
  // Greater streams bear greater letters, within reason.
  const size = Math.round(Math.min(17, Math.max(LETTER, broadest * 0.34)) * 2) / 2;
  if (broadest < size * 1.12) return undefined;
  const width = measure(text, size);
  // Where it is broad, and where it runs straight: letters on a bend are hard to read.
  const spots: { x: number; good: number }[] = [];
  for (let x = from + 5; x + width <= to - 3; x += 12) {
    const at = [0, 1, 2, 3, 4].map((k) => lie(s, yearAt(e, x + (width * k) / 4)));
    const wide = Math.min(...at.map((l) => 2 * half(e, l.w)));
    if (wide < size * 1.12) continue;
    const bend = Math.max(...at.map((l, k) => Math.abs(l.y - (at[0]!.y + ((at[4]!.y - at[0]!.y) * k) / 4)))) * e.ky;
    spots.push({ x, good: wide - 5 * Math.max(0, bend - 1) });
  }
  spots.sort((a, b) => b.good - a.good || a.x - b.x);
  for (const { x } of spots.slice(0, 14)) {
    const line = lineAt(s, e, x, width, () => size * 0.34);
    if (free(line, size, frame, taken)) return { line, size, inside: true };
  }
  return undefined;
}

/** Above its line or under it, as near to its beginning as there is room. */
function beside(s: Stream, e: Eye, from: number, to: number, width: number, frame: Patch, taken: readonly Patch[]): Found | undefined {
  const need = LETTER * HIGH + 3.5;
  for (let x = from + 4; x + width <= to + width * 0.25; x += 14) {
    let [up, down] = [Infinity, Infinity];
    for (let k = 0; k <= 4; k++) {
      const r = room(s, yearAt(e, x + (width * k) / 4));
      up = Math.min(up, r.above * e.ky);
      down = Math.min(down, r.below * e.ky);
    }
    if (up >= need) {
      const line = lineAt(s, e, x, width, (h) => -h - 3);
      if (free(line, LETTER, frame, taken)) return { line, size: LETTER, inside: false };
    }
    if (down >= need) {
      const line = lineAt(s, e, x, width, (h) => h + LETTER * HIGH + 1.5);
      if (free(line, LETTER, frame, taken)) return { line, size: LETTER, inside: false };
    }
  }
  return undefined;
}
