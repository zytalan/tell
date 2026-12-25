/**
 * Where the signs of a text stand: lines of signs become places on a surface, in heights of a line. Whoever shows a
 * document takes them from here, so that a drawing and an object under the lamp agree.
 */
import type { Rng } from '../kernel/index.ts';
import { inForce } from './draft.ts';
import { bounds } from './draw.ts';
import { hand } from './hand.ts';
import { mirrored } from './shapes.ts';
import type { Glyph, Scribe, Script, Scripts, SignToken, Tool } from './types.ts';

export interface Placed {
  token: SignToken;
  /** Line and number within the line, counted as it is read. */
  line: number;
  nth: number;
  glyph: Glyph;
  /** What it was made with. */
  tool: Tool;
  /** Upper left corner and height of the box of the sign. */
  x: number;
  y: number;
  size: number;
}

export interface Setting {
  width: number;
  height: number;
  signs: Placed[];
  /** Rows, or columns beside each other. */
  upright: boolean;
}

/** Between signs, between words, and between words where a gap is all that parts them. */
const GAP = 0.13;
const WORDS = 0.3;
const SPACE = 0.7;
const LINES = 0.34;
/** Signs that carry marks above and below leave room for them. */
const SEAT = 0.66;
const SMALL = 0.36;
/** Figures are made a little smaller than words. */
const HEAPED = 0.85;

/** Things that stand together as one: a sign with its marks, or a heap of equal strokes. */
interface Block {
  word: number;
  width: number;
  /** From the top of what is drawn to its foot: columns are set as tight as the signs allow. */
  top: number;
  foot: number;
  parts: Omit<Placed, 'line'>[];
}

/** Equal strokes in rows of at most `most`: nobody makes nine in a line, they are heaped so that the eye can count them. */
const heap = (n: number, most: number): number[] => {
  const rows = Math.ceil(n / most);
  const wide = Math.ceil(n / rows);
  return Array.from({ length: rows }, (_, i) => Math.min(wide, n - i * wide));
};

interface Manner {
  draw(t: SignToken, nth: number): Glyph;
  markOf(t: SignToken): 'above' | 'below' | 'after' | undefined;
  /** There are signs that carry others. */
  marked: boolean;
  /** Numbers are made of equal strokes, not of digits. */
  heaps: boolean;
  /** What a sign is made with. */
  toolOf(t: SignToken): Tool;
}

/** Signs of one line put together to blocks. */
function blocks(line: readonly SignToken[], { draw, markOf, marked, heaps, toolOf }: Manner): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < line.length; ) {
    const t = line[i]!;
    let j = i + 1;
    const figure = heaps && t.reading.t === 'num';
    if (figure) while (j < line.length && line[j]!.sign === t.sign && line[j]!.reading.t === 'num' && line[j]!.word === t.word) j++;
    const b: Block = { word: t.word, width: 0, top: 1, foot: 0, parts: [] };
    const put = (nth: number, glyph: Glyph, x: number, y: number, size: number): void => {
      b.parts.push({ token: line[nth]!, nth, glyph, tool: toolOf(line[nth]!), x, y, size });
      const e = bounds(glyph);
      b.top = Math.min(b.top, y + e.y0 * size);
      b.foot = Math.max(b.foot, y + e.y1 * size);
      b.width = Math.max(b.width, x + (figure ? e.x1 : glyph.width) * size);
    };
    if (figure) {
      const glyphs = Array.from({ length: j - i }, (_, k) => draw(line[i + k]!, i + k));
      const boxes = glyphs.map((g) => bounds(g));
      const wide = Math.max(...boxes.map((e) => e.x1 - e.x0));
      const high = Math.max(...boxes.map((e) => e.y1 - e.y0));
      // Upright strokes stand side by side, level ones lie on top of each other.
      const rows = heap(j - i, wide > 2.2 * high ? 1 : wide > 0.62 ? 2 : j - i > 8 ? 3 : j - i > 6 ? 4 : 3);
      const size = Math.min(HEAPED, (1 - 0.1 * (rows.length - 1)) / (rows.length * high));
      const pitch = high * size + 0.1;
      const top = (1 - pitch * rows.length + 0.1) / 2;
      let k = 0;
      rows.forEach((n, r) => {
        for (let c = 0; c < n; c++, k++) put(i + k, glyphs[k]!, c * (wide * size + 0.09) - boxes[k]!.x0 * size, top + r * pitch - boxes[k]!.y0 * size, size);
      });
    } else {
      const seat = marked && t.word >= 0 && t.reading.t !== 'goods' ? SEAT : 1;
      put(i, draw(t, i), 0, (1 - seat) / 2, seat);
      let above = 0;
      let below = 0;
      while (j < line.length && markOf(line[j]!) !== undefined && line[j]!.word === t.word) {
        const g = draw(line[j]!, j);
        const at = markOf(line[j]!)!;
        const wide = g.width * SMALL;
        const first = b.parts[0]!;
        const middle = (first.glyph.width * seat - wide) / 2;
        if (at === 'after') put(j, g, b.width + 0.04, 0.5 - SMALL / 2, SMALL);
        else if (at === 'above') put(j, g, Math.max(0, middle) + above++ * (wide + 0.03), -SMALL * 0.42, SMALL);
        else put(j, g, Math.max(0, middle) + below++ * (wide + 0.03), 1 - SMALL * 0.58, SMALL);
        j++;
      }
    }
    out.push(b);
    i = j;
  }
  return out;
}

/** Words, pictures and figures stand apart, also where they say the same thing one after the other. */
function sortOf(b: Block): 'picture' | 'figure' | 'word' {
  const { t } = b.parts[0]!.token.reading;
  return t === 'goods' ? 'picture' : t === 'num' ? 'figure' : 'word';
}

export interface SetOptions {
  tool: Tool;
  /** For those who can show two tools on one surface: what the pictures of wares are drawn with (see `picturesWith`). */
  pictures?: Tool;
  scribe: Scribe;
  /** For the strokes of the hand that are never twice the same. */
  rng: Rng;
}

export function setLines(lines: readonly (readonly SignToken[])[], script: Script, scripts: Scripts, year: number, { tool, pictures = tool, scribe, rng }: SetOptions): Setting {
  const { dir } = inForce(script.direction, year)!;
  const upright = dir === 'ttb-rtl' || dir === 'ttb-ltr';
  const spaced = inForce(script.divider, year)!.mark === 'space';
  const markOf = (t: SignToken): 'above' | 'below' | 'after' | undefined => scripts.sign(t.sign).mark;
  const marked = lines.some((l) => l.some((t) => markOf(t) !== undefined));
  const toolOf = (t: SignToken): Tool => (t.reading.t === 'goods' ? pictures : tool);
  const signs: Placed[] = [];
  let far = 0;
  const rows = lines.map((l, n) => {
    const back = dir === 'rtl' || (dir === 'boustrophedon' && n % 2 === 1);
    const turned = dir === 'boustrophedon' && n % 2 === 1;
    const draw = (t: SignToken, nth: number): Glyph => {
      const plain = t.reading.t === 'goods' ? scripts.picture(t.sign, year, pictures) : scripts.glyph(t.sign, year, tool);
      const g = hand(plain, scribe, rng.fork(n, nth));
      return turned ? mirrored(g) : g;
    };
    const parts = blocks(l, { draw, markOf, marked, heaps: script.numerals.kind === 'additive', toolOf });
    let at = 0;
    let across = 0;
    const placed = parts.map((b, i) => {
      const before = parts[i - 1];
      if (before) at += before.word < 0 || b.word < 0 || (before.word === b.word && sortOf(before) === sortOf(b)) ? GAP : spaced ? SPACE : WORDS;
      const start = at;
      at += upright ? Math.max(0.2, b.foot - b.top) : b.width;
      across = Math.max(across, b.width);
      return { b, start };
    });
    far = Math.max(far, at);
    return { placed, across, length: at, back };
  });
  // Lines lie below each other, columns beside each other: one after the other they take the other direction.
  let side = 0;
  rows.forEach(({ placed, across, back }, n) => {
    const wide = upright ? Math.max(1, across) : 1;
    for (const { b, start } of placed) {
      for (const p of b.parts) {
        const x = upright ? side + (wide - b.width) / 2 + p.x : back ? far - start - p.x - p.glyph.width * p.size : start + p.x;
        const y = upright ? start - b.top + p.y : side + p.y;
        signs.push({ ...p, line: n, x, y });
      }
    }
    side += wide + (upright ? LINES * 0.8 : marked ? LINES * 1.5 : LINES);
  });
  const deep = Math.max(0, side - LINES);
  if (dir === 'ttb-rtl') for (const s of signs) s.x = deep - s.x - s.glyph.width * s.size;
  return upright ? { width: deep, height: far, signs, upright } : { width: far, height: deep, signs, upright };
}
