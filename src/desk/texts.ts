/**
 * From sorted signs to texts: which way they run, where a word ends, which signs are figures. Everything is taken from
 * where the ink lies and from how signs repeat.
 */
import { dlog, quantile } from '../kernel/index.ts';
import { bounds } from '../script/draw.ts';
import { setApart, sightOf, type PictureSign } from './pictures.ts';
import type { Seat } from './shape.ts';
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

/** In heights of a line: signs as high as this show where a line is; a drawing as large as this does so where no such sign is near. */
const LETTER = 0.6;
const SMALL = 0.45;

/** How far from the middle of a line its own marks lie, a stroke of a figure or a dot, in heights of a line. */
const BAND = 0.55;

/** How far over or under a sign a mark is that belongs to it, and how far beside it, in heights of a line. */
const RIDES = 0.4;
const ASIDE = 0.25;

/** Where fewer of the drawings of a text than this sit on others, it was no habit of the scribe but an accident. */
const RIDERS = 0.08;

interface Lines {
  /** Rows of a text from top to bottom, or columns from left to right, each from its near end to its far end. */
  lines: SpecimenId[][];
  /** Height of a line, in the measure of the boxes. */
  height: number;
  /** Marks that sit over or under a sign, and on which one. In `lines` they follow it. */
  on: ReadonlyMap<SpecimenId, SpecimenId>;
  /** Room along the line of a sign with what sits on it. */
  room: ReadonlyMap<SpecimenId, [number, number]>;
}

const measured = new WeakMap<Block, Lines>();

/**
 * Lines of a text, from where its ink lies. The large signs show where a line is; the strokes of a figure, heaped in rows of
 * their own, belong to the line in whose height they stand. What is over a line or under it sits on one of its signs: some
 * scripts write their vowels so. The height of a line is what most of the ink is as high as: where a text is full of
 * strokes, the middle one of its marks is a stroke.
 */
export function linesIn(e: Evidence, b: Block): Lines {
  const known = measured.get(b);
  if (known) return known;
  const marks = b.lines.flat().map((id) => {
    const { x0, y0, x1, y1 } = e.specimens[id]!.box;
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    return { id, across: b.upright ? (x0 + x1) / 2 : (y0 + y1) / 2, along: b.upright ? y0 + y1 : x0 + x1, size: Math.max(w, h), long: b.upright ? h : w, thick: b.upright ? w : h };
  });
  type Mark = (typeof marks)[number];
  type Row = { at: number; marks: Mark[] };
  const by = marks.slice().sort((x, y) => x.size - y.size);
  const ink = by.reduce((n, x) => n + x.size * x.size, 0);
  let sum = 0;
  const height = by.find((x) => (sum += x.size * x.size) >= 0.5 * ink)?.size || 1;
  const rowsOf = (some: readonly Mark[]): Row[] => {
    const rows: Row[] = [];
    for (const x of some.slice().sort((x, y) => x.across - y.across)) {
      const row = rows.at(-1);
      if (row && x.across - row.marks.at(-1)!.across < 0.4 * height && x.across - row.at < 0.6 * height) {
        row.marks.push(x);
        row.at += (x.across - row.at) / row.marks.length;
      } else rows.push({ at: x.across, marks: [x] });
    }
    return rows;
  };
  const nearest = (rows: readonly Row[], x: Mark): Row => rows.reduce((a, r) => (Math.abs(r.at - x.across) < Math.abs(a.at - x.across) ? r : a));
  const letters = marks.filter((x) => x.thick >= LETTER * height);
  // Nothing but points, where a stylus has touched the clay and no more: one line.
  const rows = rowsOf(letters.length > 0 ? letters : marks.slice(0, 1));
  const placed = new Set(rows.flatMap((r) => r.marks));
  const off = marks.filter((x) => {
    if (placed.has(x)) return false;
    const row = nearest(rows, x);
    if (Math.abs(row.at - x.across) > BAND * height) return true;
    row.marks.push(x);
    return false;
  });
  const on = new Map<SpecimenId, SpecimenId>();
  const seats = off.length > 0 ? rows.flatMap((r) => r.marks).filter((x) => x.size >= SMALL * height) : [];
  const loose = off.filter((x) => {
    let least = Infinity, seat: Mark | undefined;
    for (const y of seats) {
      const over = Math.abs(x.across - y.across) - (x.thick + y.thick) / 2, aside = Math.abs(x.along - y.along) / 2;
      const d = Math.max(0, over) + aside;
      if (d < least && over < RIDES * height && aside < y.long / 2 + ASIDE * height) [least, seat] = [d, y];
    }
    if (seat) on.set(x.id, seat.id);
    return !seat;
  });
  if (on.size < RIDERS * marks.length) {
    loose.push(...off.filter((x) => on.has(x.id)));
    on.clear();
  }
  rows.push(...rowsOf(loose.filter((x) => x.size >= SMALL * height)));
  rows.sort((a, z) => a.at - z.at);
  for (const x of loose) if (x.size < SMALL * height) nearest(rows, x).marks.push(x);
  const lines = rows.map((r) => seated(r.marks.sort((x, y) => x.along - y.along || x.across - y.across || x.id - y.id).map((x) => x.id), on));
  const room = new Map<SpecimenId, [number, number]>();
  for (const [id, seat] of on) {
    const [a0, a1] = room.get(seat) ?? ends(e.specimens[seat]!, b.upright), [b0, b1] = ends(e.specimens[id]!, b.upright);
    room.set(seat, [Math.min(a0, b0), Math.max(a1, b1)]);
  }
  const found = { lines, height, on, room };
  measured.set(b, found);
  return found;
}

/** What stands beside a letter as its mark is made smaller than letters are, by this share. */
const LITTLE = 0.7;

const sitting = new WeakMap<Block, ReadonlyMap<SpecimenId, Seat>>();

/**
 * What sits on a sign, and where: over it, under it, or small beside it. A dot over a letter is not the dot under it, nor the
 * one between two words, and a short stroke behind a letter is not the long one that counts sheep. Small strokes that stand
 * together are a figure.
 */
export function seatsIn(e: Evidence, b: Block): ReadonlyMap<SpecimenId, Seat> {
  const known = sitting.get(b);
  if (known) return known;
  const { lines, on, height } = linesIn(e, b);
  const middle = (id: SpecimenId): number => { const { x0, y0, x1, y1 } = e.specimens[id]!.box; return b.upright ? x0 + x1 : y0 + y1; };
  const out = new Map<SpecimenId, Seat>();
  sitting.set(b, out);
  for (const [id, seat] of on) out.set(id, middle(id) > middle(seat) ? 'under' : 'over');
  /** How large a sign was made, whatever its form. */
  const scale = new Map<SpecimenId, number>();
  const letters: number[] = [];
  for (const id of lines.flat()) {
    const { box, glyph, legibility } = e.specimens[id]!, g = bounds(glyph);
    const size = Math.max(g.x1 - g.x0, g.y1 - g.y0), high = b.upright ? box.x1 - box.x0 : box.y1 - box.y0;
    if (glyph.strokes.length === 0 || size <= 0) continue;
    scale.set(id, Math.max(box.x1 - box.x0, box.y1 - box.y0) / size);
    if (legibility >= 0.95 && high >= LETTER * height) letters.push(scale.get(id)!);
  }
  if (letters.length === 0) return out;
  const usual = quantile(letters, 0.5), little = (id: SpecimenId | undefined): boolean => id !== undefined && (scale.get(id) ?? usual) < LITTLE * usual;
  const beside: SpecimenId[] = [];
  for (const line of lines) {
    const free = line.filter((id) => !on.has(id));
    free.forEach((id, i) => { if (free.length > 1 && little(id) && !little(free[i - 1]) && !little(free[i + 1])) beside.push(id); });
  }
  if (beside.length + on.size >= RIDERS * lines.flat().length) for (const id of beside) out.set(id, 'beside');
  return out;
}

/** A line with every mark behind the sign on which it sits. */
function seated(line: readonly SpecimenId[], on: ReadonlyMap<SpecimenId, SpecimenId>): SpecimenId[] {
  if (on.size === 0) return line.slice();
  const riders = new Map<SpecimenId, SpecimenId[]>();
  for (const [x, seat] of on) riders.set(seat, [...(riders.get(seat) ?? []), x]);
  return line.flatMap((x) => (on.has(x) ? [] : [x, ...(riders.get(x) ?? [])]));
}

/** The signs of a block in reading order. */
export function readingOrder(e: Evidence, b: Block, dir: Direction): SpecimenId[][] {
  const { lines, on } = linesIn(e, b);
  if (b.upright) return dir === 'columns-ltr' ? lines : lines.slice().reverse();
  return dir === 'rtl' ? lines.map((l) => seated(l.slice().reverse(), on)) : lines;
}

/** Space between two neighbours in a line, in heights of a line. A sign and what sits on it are one, and nothing parts them. */
function gap(e: Evidence, b: Block, x: SpecimenId, y: SpecimenId): number {
  const { height, on, room } = linesIn(e, b), [p, q] = [on.get(x) ?? x, on.get(y) ?? y];
  if (p === q) return -Infinity;
  const [a0, a1] = room.get(p) ?? ends(e.specimens[p]!, b.upright);
  const [b0, b1] = room.get(q) ?? ends(e.specimens[q]!, b.upright);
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
    const { height, on } = linesIn(e, b), seats = seatsIn(e, b);
    for (const line of readingOrder(e, b, dir)) {
      for (let i = 0; i < line.length; i++) {
        const s = e.specimens[line[i]!]!;
        const t = list.typeOf[line[i]!]!;
        if (t >= 0) all++;
        // What sits on a sign parts nothing, and is no neighbour of the next one: its sign is.
        if (on.has(line[i]!)) continue;
        const last = i > 0 ? list.typeOf[on.get(line[i - 1]!) ?? line[i - 1]!]! : undefined;
        if (last !== undefined && last !== t) gaps.push({ size: gap(e, b, line[i - 1]!, line[i]!), a: last, b: t });
        if (t < 0 || seats.has(line[i]!)) continue;
        add(count, t);
        add(size, t, Math.max(s.box.x1 - s.box.x0, s.box.y1 - s.box.y0) / height);
        if (i === 0 || i === line.length - 1) add(edge, t);
        if (last === t) add(doubled, t);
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
  // The strokes of a figure keep their own distance.
  const plain = gaps.filter((g) => g.a >= 0 && g.b >= 0 && !figures.has(g.a) && !figures.has(g.b));
  const first = parting(plain.map((g) => g.size));
  const signs = new Map([...count].map(([t, n]) => [t, { n, small: size.get(t)! / n < 0.5, edge: (edge.get(t) ?? 0) / n, doubled: (doubled.get(t) ?? 0) / n }]));
  const dividers = partersOf(plain, first, signs, all);
  const { at, clear } = dividers.size === 0 ? first : parting(plain.filter((g) => !dividers.has(g.a) && !dividers.has(g.b)).map((g) => g.size));
  // Where strokes part the words and the gaps are of all sizes, only a hole parts them as well.
  return { dir, space: dividers.size > 0 && clear < 0.5 ? LOOSE : at, clear, dividers, figures };
}

/** What is known of a sign: how often it is met, whether it is small, in what share of its places it stands at the end of a line, and beside itself. */
interface Habit {
  n: number;
  small: boolean;
  edge: number;
  doubled: number;
}

/** Where space parts nothing clearly, a sign that does it must have more kinds of neighbours than any other, by so many bits. */
const RICHER = 0.3;

/**
 * The signs that scribes put between words, if there are any. A dot is known by its size. A stroke looks like a letter, but it
 * may stand after everything with which a word can end and before everything with which one can begin: no letter has so many
 * different neighbours on both sides. It is not written twice, and as it parts the words, there is no need for space beside it.
 */
function partersOf(gaps: readonly { size: number; a: TypeId; b: TypeId }[], space: { at: number; clear: number }, signs: ReadonlyMap<TypeId, Habit>, all: number): Set<TypeId> {
  const sides = new Map<TypeId, { before: Map<TypeId, number>; after: Map<TypeId, number>; wide: number; n: number }>();
  const beside = (t: TypeId) => sides.get(t) ?? sides.set(t, { before: new Map(), after: new Map(), wide: 0, n: 0 }).get(t)!;
  for (const { size, a, b } of gaps) {
    const x = beside(a), y = beside(b);
    x.after.set(b, (x.after.get(b) ?? 0) + 1);
    y.before.set(a, (y.before.get(a) ?? 0) + 1);
    for (const z of [x, y]) { z.n++; if (size > space.at) z.wide++; }
  }
  const spaced = space.clear >= 0.5, wide = (t: TypeId): number => beside(t).wide / Math.max(1, beside(t).n);
  const out = new Set<TypeId>();
  for (const [t, { n, small, edge, doubled }] of signs) if (small && ((n >= 0.06 * all && edge < 0.08 && doubled < 0.03) || (spaced && n >= 0.03 * all && doubled < 0.02 && wide(t) <= 0.03))) out.add(t);

  const bits = (m: ReadonlyMap<TypeId, number>): number => {
    let n = 0, sum = 0;
    for (const x of m.values()) n += x;
    for (const x of m.values()) sum -= (x / n) * dlog(x / n);
    return sum / dlog(2);
  };
  const rich = [...signs].filter(([t, x]) => beside(t).n > 0 && x.n >= Math.max(20, 0.01 * all)).map(([t, x]) => ({ t, ...x, bits: bits(beside(t).before) + bits(beside(t).after) })).sort((a, b) => b.bits - a.bits || a.t - b.t);
  const [best, second] = rich;
  if (best && second && (spaced ? best.n >= 0.02 * all && best.doubled <= 0.01 && wide(best.t) <= 0.05 : best.n >= 0.05 * all && best.bits > second.bits + RICHER)) out.add(best.t);
  return out;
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
          return figures.has(t) && gap(e, b, line[Math.min(i, k)]!, line[Math.max(i, k)]!) <= space;
        };
        for (let i = 0; i < line.length; i++) {
          const t = list.typeOf[line[i]!]!;
          if (dividers.has(t)) {
            close();
            continue;
          }
          const figure = figures.has(t) || (t < 0 && (near(i, i - 1) || near(i, i + 1)));
          // Strokes that follow each other make one figure, however loosely they are heaped.
          if (i > 0 && word && (word.figure !== figure || gap(e, b, line[i - 1]!, line[i]!) > (figure ? LOOSE : space))) close();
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
