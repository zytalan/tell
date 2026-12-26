/**
 * From sorted signs to texts: which way they run, where a word ends, which signs are figures. Everything is taken from
 * where the ink lies and from how signs repeat.
 */
import { quantile } from '../kernel/index.ts';
import { setApart, sightOf, type PictureSign } from './pictures.ts';
import type { Block, Direction, Evidence, SignList, Specimen, SpecimenId, Text, TextWord, TypeId } from './types.ts';

/** Along the line, from the start of a specimen to its end. */
const ends = (s: Specimen, upright: boolean): [number, number] => (upright ? [s.box.y0, s.box.y1] : [s.box.x0, s.box.x1]);

/**
 * Which way the texts of a script run, from the margins. Lines begin at one margin, and where a text has more to say than
 * fits, only its last line is short.
 */
export function direction(e: Evidence, blocks: readonly { piece: number; block: number }[]): { dir: Direction; sure: number } {
  let rows = 0;
  let columns = 0;
  // Rows: how much more the left ends scatter than the right ones. Columns: which side the short ones are on.
  let left = 0;
  let right = 0;
  let last = 0;
  let first = 0;
  for (const { piece, block } of blocks) {
    const b = e.pieces[piece]!.blocks[block]!;
    const { lines, height } = linesIn(e, b);
    if (lines.length < 2) continue;
    if (b.upright) {
      columns++;
      const size = (l: readonly SpecimenId[]): number => Math.max(...l.map((id) => e.specimens[id]!.box.y1));
      const a = size(lines[0]!), z = size(lines[lines.length - 1]!);
      if (Math.abs(a - z) > 0.8 * height) {
        if (a < z) first++;
        else last++;
      }
      continue;
    }
    rows++;
    const x0 = lines.map((l) => Math.min(...l.map((id) => e.specimens[id]!.box.x0)));
    const x1 = lines.map((l) => Math.max(...l.map((id) => e.specimens[id]!.box.x1)));
    const spread = (v: number[]): number => (quantile(v, 0.85) - quantile(v, 0.15)) / height;
    const l = spread(x0), r = spread(x1);
    if (Math.abs(l - r) > 0.4) {
      if (l > r) left++;
      else right++;
    }
  }
  const even = (a: number, b: number): number => (a + b === 0 ? 0 : Math.abs(a - b) / (a + b));
  // The short column is the last one: on the left, the text runs from right to left.
  if (columns > rows) return { dir: last > first ? 'columns-ltr' : 'columns-rtl', sure: even(first, last) };
  // The ragged margin is where lines end.
  return { dir: left > right ? 'rtl' : 'ltr', sure: even(left, right) };
}

/** A mark smaller than this, in heights of a line, does not say where a line is: a stroke of a figure, a dot. */
const SMALL = 0.45;

interface Lines {
  /** Rows of a text from top to bottom, or columns from left to right, each from its near end to its far end. */
  lines: SpecimenId[][];
  /** Height of a line, in the measure of the boxes. */
  height: number;
}

const measured = new WeakMap<Block, Lines>();

/**
 * Lines of a text, from where its ink lies. The large signs show where a line is; the strokes of a figure, heaped in rows of
 * their own, belong to the line in whose height they stand. The height of a line is what most of the ink is as high as:
 * where a text is full of strokes, the middle one of its marks is a stroke.
 */
export function linesIn(e: Evidence, b: Block): Lines {
  const known = measured.get(b);
  if (known) return known;
  const marks = b.lines.flat().map((id) => {
    const { x0, y0, x1, y1 } = e.specimens[id]!.box;
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    return { id, across: b.upright ? (x0 + x1) / 2 : (y0 + y1) / 2, along: b.upright ? y0 + y1 : x0 + x1, size: Math.max(w, h) };
  });
  const by = marks.slice().sort((x, y) => x.size - y.size);
  const ink = by.reduce((n, x) => n + x.size * x.size, 0);
  let sum = 0;
  const height = by.find((x) => (sum += x.size * x.size) >= 0.5 * ink)?.size || 1;
  const large = marks.filter((x) => x.size >= SMALL * height).sort((x, y) => x.across - y.across);
  const rows: { at: number; marks: typeof marks }[] = [];
  for (const x of large) {
    const row = rows.at(-1);
    if (row && x.across - row.marks.at(-1)!.across < 0.4 * height && x.across - row.at < 0.6 * height) {
      row.marks.push(x);
      row.at += (x.across - row.at) / row.marks.length;
    } else rows.push({ at: x.across, marks: [x] });
  }
  // Nothing but points, where a stylus has touched the clay and no more: one line.
  if (rows.length === 0 && marks.length > 0) rows.push({ at: marks[0]!.across, marks: [] });
  for (const x of marks) {
    if (x.size >= SMALL * height) continue;
    let near = rows[0]!;
    for (const r of rows) if (Math.abs(r.at - x.across) < Math.abs(near.at - x.across)) near = r;
    near.marks.push(x);
  }
  const lines = rows.map((r) => r.marks.sort((x, y) => x.along - y.along || x.across - y.across || x.id - y.id).map((x) => x.id));
  const found = { lines, height };
  measured.set(b, found);
  return found;
}

/** The signs of a block in reading order. */
export function readingOrder(e: Evidence, b: Block, dir: Direction): SpecimenId[][] {
  const { lines } = linesIn(e, b);
  if (b.upright) return dir === 'columns-ltr' ? lines : lines.slice().reverse();
  return dir === 'rtl' ? lines.map((l) => l.slice().reverse()) : lines;
}

/** Space between two neighbours in a line, in heights of a line. */
function gap(a: Specimen, b: Specimen, upright: boolean, height: number): number {
  const [a0, a1] = ends(a, upright);
  const [b0, b1] = ends(b, upright);
  return Math.max(b0 - a1, a0 - b1) / height;
}

/**
 * Two kinds of gaps: the best place to part them, and how clearly they are parted (0..1). Judged by how far gaps stray from
 * the middle one of their kind, not by the squares of that: a few wide holes must not be taken for the space between words.
 */
export function parting(gaps: readonly number[]): { at: number; clear: number } {
  const g = gaps.filter((x) => x > -0.12 && x < 1.1).sort((a, b) => a - b);
  if (g.length < 20) return { at: 0.24, clear: 0 };
  const sum = [0];
  for (const x of g) sum.push(sum[sum.length - 1]! + x);
  const n = g.length;
  const within = (a: number, b: number): number => {
    const m = (a + b) >> 1;
    return b > a ? sum[b]! - sum[b - (m - a)]! - (sum[m]! - sum[a]!) : 0;
  };
  const all = within(0, n);
  let best = 0;
  let least = Infinity;
  for (let i = Math.floor(n * 0.05); i < n * 0.97; i++) {
    const w = within(0, i) + within(i, n);
    if (w < least) [best, least] = [i, w];
  }
  // Between the two middles the emptiest place parts them best.
  const low = g[best >> 1]!, high = g[(best + n) >> 1]!;
  let at = (g[Math.max(0, best - 1)]! + g[best]!) / 2;
  let wide = 0;
  for (let i = 1; i < n; i++) if (g[i - 1]! >= low && g[i]! <= high && g[i]! - g[i - 1]! > wide) [wide, at] = [g[i]! - g[i - 1]!, (g[i]! + g[i - 1]!) / 2];
  return { at, clear: all > 0 ? 1 - least / all : 0 };
}

/** So far apart the parts of one figure may stand. */
const LOOSE = 1;

export interface Layout {
  dir: Direction;
  /** Space that parts two words. */
  space: number;
  /** How clearly words are parted by space, 0..1. */
  clear: number;
  /** Types that part words, and types that are figures. */
  dividers: Set<TypeId>;
  figures: Set<TypeId>;
  /** Signs that stand beside figures and show what is counted, as far as they have been found out (`textsOf`). */
  pictures?: Map<TypeId, PictureSign>;
}

export function layoutOf(e: Evidence, list: SignList, script: number): Layout {
  const { blocks } = list.scripts[script]!;
  const { dir } = direction(e, blocks);
  const gaps: { size: number; a: TypeId; b: TypeId }[] = [];
  const count = new Map<TypeId, number>();
  /** In rows of three or more alike, standing close together. */
  const heaped = new Map<TypeId, number>();
  const doubled = new Map<TypeId, number>();
  const edge = new Map<TypeId, number>();
  const size = new Map<TypeId, number>();
  let all = 0;
  const add = (m: Map<TypeId, number>, t: TypeId, n = 1): void => void m.set(t, (m.get(t) ?? 0) + n);
  for (const { piece, block } of blocks) {
    const b = e.pieces[piece]!.blocks[block]!;
    const { height } = linesIn(e, b);
    for (const line of readingOrder(e, b, dir)) {
      for (let i = 0; i < line.length; i++) {
        const s = e.specimens[line[i]!]!;
        const t = list.typeOf[line[i]!]!;
        if (i > 0) {
          const before = e.specimens[line[i - 1]!]!;
          if (list.typeOf[line[i - 1]!] !== t) gaps.push({ size: gap(before, s, b.upright, height), a: list.typeOf[line[i - 1]!]!, b: t });
        }
        if (t < 0) continue;
        all++;
        add(count, t);
        add(size, t, Math.max(s.box.x1 - s.box.x0, s.box.y1 - s.box.y0) / height);
        if (i === 0 || i === line.length - 1) add(edge, t);
        if (i > 0 && list.typeOf[line[i - 1]!] === t) add(doubled, t);
      }
      for (let i = 0; i < line.length; ) {
        let j = i + 1;
        while (j < line.length && list.typeOf[line[j]!] === list.typeOf[line[i]!]) j++;
        if (list.typeOf[line[i]!]! >= 0 && j - i >= 3) add(heaped, list.typeOf[line[i]!]!, j - i);
        i = j;
      }
    }
  }
  const figures = new Set<TypeId>();
  for (const [t, n] of count) if ((heaped.get(t) ?? 0) >= Math.max(6, 0.25 * n)) figures.add(t);
  const dividers = new Set<TypeId>();
  for (const [t, n] of count) {
    if (figures.has(t)) continue;
    const small = (size.get(t) ?? 0) / n < 0.5;
    if (small && n >= 0.06 * all && (edge.get(t) ?? 0) < 0.08 * n && (doubled.get(t) ?? 0) < 0.03 * n) dividers.add(t);
  }
  // The strokes of a figure keep their own distance.
  const { at, clear } = parting(gaps.filter((g) => g.a >= 0 && g.b >= 0 && !figures.has(g.a) && !figures.has(g.b)).map((g) => g.size));
  return { dir, space: at, clear, dividers, figures };
}

/** Texts of a script as words. Figures become words of their own, dividers fall away. */
export function cutTexts(e: Evidence, list: SignList, script: number, layout: Layout): Text[] {
  const { dir, space, dividers, figures } = layout;
  const cut = (): Text[] =>
    list.scripts[script]!.blocks.map(({ piece, block }) => {
      const p = e.pieces[piece]!;
      const b = p.blocks[block]!;
      const words: TextWord[] = [];
      const { height } = linesIn(e, b);
      readingOrder(e, b, dir).forEach((line, n) => {
        let word: TextWord | undefined;
        const close = (): void => {
          if (word && word.signs.length > 0) words.push(word);
          word = undefined;
        };
        // A mark that cannot be told, in the middle or at the end of a heap of strokes, is one of the heap.
        const near = (i: number, k: number): boolean => {
          const t = list.typeOf[line[k] ?? -1] ?? -1;
          return figures.has(t) && gap(e.specimens[line[Math.min(i, k)]!]!, e.specimens[line[Math.max(i, k)]!]!, b.upright, height) <= space;
        };
        for (let i = 0; i < line.length; i++) {
          const t = list.typeOf[line[i]!]!;
          if (dividers.has(t)) {
            close();
            continue;
          }
          const figure = figures.has(t) || (t < 0 && (near(i, i - 1) || near(i, i + 1)));
          // Strokes that follow each other make one figure, however loosely they are heaped.
          if (i > 0 && word && (word.figure !== figure || gap(e.specimens[line[i - 1]!]!, e.specimens[line[i]!]!, b.upright, height) > (figure ? LOOSE : space))) close();
          word ??= { signs: [], types: [], line: n, figure };
          word.signs.push(line[i]!);
          word.types.push(t);
        }
        close();
      });
      return { piece, block, mound: p.mound, words };
    });
  // Signs for ten or a hundred stand in no heap of their own, but among figures: they are found in further looks. What
  // tells them from the picture of a sheep, which stands there too, is that tens are written two and three times over.
  let whole = cut();
  for (let look = 0; look < 3; look++) {
    const uses = new Map<TypeId, { near: number; pure: number; twice: number; all: number }>();
    for (const { words } of whole)
      words.forEach((w, i) => {
        if (w.figure) return;
        const beside = words[i + 1], before = words[i - 1];
        const near = (beside?.figure && beside.line === w.line) || (before?.figure && before.line === w.line);
        const pure = w.types.every((t) => t === w.types[0]);
        w.types.forEach((t, k) => {
          const x = uses.get(t) ?? uses.set(t, { near: 0, pure: 0, twice: 0, all: 0 }).get(t)!;
          x.all++;
          if (pure) x.pure++;
          if (pure && near) x.near++;
          if (w.types[k - 1] === t || w.types[k + 1] === t) x.twice++;
        });
      });
    const more = [...uses].filter(([t, x]) => t >= 0 && x.near >= 4 && x.pure > 0.8 * x.all && x.near > 0.4 * x.all && (x.twice > 0.2 * x.all || (x.near > 0.75 * x.all && sightOf(e, list, t, 1, true).nothing > 0.7)));
    if (more.length === 0) break;
    for (const [t] of more) figures.add(t);
    whole = cut();
  }
  return whole;
}

/**
 * Texts of a script as words. So that a word is a word, the picture of what is counted stands beside it for itself
 * (`TextWord.picture`).
 */
export function textsOf(e: Evidence, list: SignList, script: number, layout: Layout = layoutOf(e, list, script)): Text[] {
  const texts = cutTexts(e, list, script, layout);
  const { signs, apart } = setApart(e, list, texts);
  layout.pictures = signs;
  return apart;
}

/** Types of a word joined to a key, for tables. */
export const keyOf = (types: readonly TypeId[]): string => types.join('-');
