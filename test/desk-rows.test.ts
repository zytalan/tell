import { describe, expect, it } from 'vitest';
import type { Evidence, Piece, Specimen, Text, TypeId } from '../src/desk/index.ts';
import { odd, rowsOf } from '../src/desk/rows.ts';
import { Rng } from '../src/kernel/index.ts';

const SIGNS = 70;
/** The order of the school, and lines of ordinary writing in the same signs, the common ones over and over. */
const ORDER = Rng.of('rows', 'order').shuffle(Array.from({ length: SIGNS }, (_, i) => i));

type Line = (TypeId | '|')[];
/** Texts as they come to the desk: one line of signs under the other, words parted by '|', -1 for a sign that is gone. */
function desk(texts: Line[][]): { e: Evidence; texts: Text[] } {
  const specimens: Specimen[] = [], pieces: Piece[] = [], out: Text[] = [];
  texts.forEach((lines, piece) => {
    const text: Text = { piece, block: 0, mound: 0, words: [] };
    const ids = lines.map((line, n) => {
      let x = 0;
      const mine: number[] = [];
      let word: Text['words'][number] | undefined;
      for (const t of line) {
        if (t === '|') [x, word] = [x + 0.3, undefined];
        else {
          const id = specimens.length;
          specimens.push({ id, piece, block: 0, line: n, place: mine.length, glyph: { width: 0.8, strokes: [] }, legibility: t < 0 ? 0 : 1, box: { x0: x, y0: n * 1.3, x1: x + 0.8, y1: n * 1.3 + 1 } });
          mine.push(id);
          if (!word) text.words.push((word = { signs: [], types: [], line: n, figure: false }));
          word.signs.push(id);
          word.types.push(t);
          x += 0.95;
        }
      }
      return mine;
    });
    pieces.push({ id: piece, mound: 0, layer: 0, support: 'tablet', blocks: [{ upright: false, lines: ids }] });
    out.push(text);
  });
  return { e: { pieces, specimens, mounds: [{ id: 0 }], sources: [], words: [] }, texts: out };
}

/** Ordinary writing: words of a small vocabulary, whose signs are common or rare as in any language. */
function writing(rng: Rng, words = 24): Line[] {
  const vocabulary = Array.from({ length: 90 }, (_, i) => { const r = Rng.of('rows', 'word', i); return Array.from({ length: 2 + r.int(3) }, () => Math.floor(SIGNS * r.float() ** 2.2)); });
  const lines: Line[] = [];
  for (let k = 0; k < words; k++) {
    if (k % 5 === 0) lines.push([]);
    lines.at(-1)!.push(...vocabulary[Math.floor(90 * rng.float() ** 1.8)]!, '|');
  }
  return lines;
}

const inLines = (signs: readonly TypeId[], n: number): Line[] => Array.from({ length: Math.ceil(signs.length / n) }, (_, i) => signs.slice(i * n, i * n + n));

/** A child's copy of a stretch of the row. */
function pupil(rng: Rng, from: number, to: number, slips: number, line = 9): Line[] {
  const s = ORDER.slice(from, to);
  for (let k = 0; k < slips; k++) {
    const i = 1 + rng.int(s.length - 3);
    const what = rng.int(3);
    if (what === 0) s.splice(i, 1);
    else if (what === 1) [s[i], s[i + 1]] = [s[i + 1]!, s[i]!];
    else s.splice(i, 0, s[i]!);
  }
  return inLines(s, line);
}

const common = (n: number): Line[][] => Array.from({ length: n }, (_, i) => writing(Rng.of('rows', 'text', i)));

/** Share of neighbours in a row that are neighbours in the order of the school. */
const agree = (signs: readonly TypeId[]): number => {
  const known = signs.filter((x) => x >= 0);
  return known.slice(1).filter((t, i) => ORDER.indexOf(t) === ORDER.indexOf(known[i]!) + 1).length / Math.max(1, known.length - 1);
};

describe('rows of signs', () => {
  it('are not seen where nobody learnt to write', () => {
    const { e, texts } = desk(common(40));
    expect(rowsOf(e, texts, 0)).toEqual([]);
  });

  it('come out of one tablet', () => {
    const { e, texts } = desk([...common(12), inLines(ORDER, 9), ...common(6)]);
    const [row, ...more] = rowsOf(e, texts, 0);
    expect(more).toEqual([]);
    expect(row!.signs).toEqual(ORDER);
    expect(row!.breaks).toEqual([0, 9, 18, 27, 36, 45, 54, 63]);
    expect(row!.from).toEqual([{ piece: 12, block: 0, at: 0 }]);
  });

  it('are put together from the work of children', () => {
    const rng = Rng.of('rows', 'pupils');
    const pieces = [[0, 40], [0, 30], [25, 60], [0, 22], [48, 70], [30, 70], [0, 14], [18, 45]].map(([a, b], i) => pupil(rng.fork(i), a!, b!, 1 + (i % 3), 6 + (i % 4)));
    const { e, texts } = desk([...common(20), ...pieces]);
    const [row, ...more] = rowsOf(e, texts, 0);
    expect(more).toEqual([]);
    expect(row!.signs.filter((x) => x >= 0).length).toBeGreaterThanOrEqual(SIGNS - 1);
    expect(agree(row!.signs)).toBeGreaterThan(0.93);
    expect(row!.from.length).toBe(8);
  });

  it('let a sherd in that has only the first line, over and over', () => {
    const first = ORDER.slice(0, 8);
    const { e, texts } = desk([...common(15), pupil(Rng.of('rows', 'x'), 0, 50, 2), [first, first, first.slice(0, 5)]]);
    const [row] = rowsOf(e, texts, 0);
    expect(row!.from.map((f) => f.piece)).toEqual([15, 16]);
    expect(row!.from[1]!.at).toBe(0);
    expect(row!.met[2]).toBeGreaterThan(2);
  });

  it('have a gap where all pieces have lost the same signs', () => {
    const lost = ORDER.map((t, i) => (i >= 20 && i < 23 ? -1 : t));
    const { e, texts } = desk([...common(15), inLines(lost.slice(0, 45), 9), inLines(lost.slice(12, 60), 11)]);
    const [row] = rowsOf(e, texts, 0);
    expect(row!.signs).toEqual(lost.slice(0, 60));
  });

  it('that share nothing stay apart', () => {
    const { e, texts } = desk([...common(15), pupil(Rng.of('rows', 'y'), 0, 30, 0), pupil(Rng.of('rows', 'z'), 40, 68, 0)]);
    const rows = rowsOf(e, texts, 0);
    expect(rows.map((r) => r.signs)).toEqual([ORDER.slice(0, 30), ORDER.slice(40, 68)]);
  });

  it('find a sign that the sorting has taken for two', () => {
    const other = ORDER.map((t) => (t === ORDER[17] ? 99 : t));
    const { e, texts } = desk([...common(15), inLines(ORDER, 9), inLines(other.slice(0, 50), 8), inLines(ORDER.slice(0, 40), 7)]);
    const [row] = rowsOf(e, texts, 0);
    expect(row!.same).toEqual([[ORDER[17], 99]]);
    expect(row!.signs).toEqual(ORDER);
  });

  it('are found while one looks', () => {
    const rng = Rng.of('rows', 'many');
    const { e, texts } = desk([...common(150), ...Array.from({ length: 40 }, (_, i) => pupil(rng.fork(i), rng.fork(i, 'a').int(40), 45 + rng.fork(i, 'b').int(25), 2))]);
    const at = performance.now();
    const [row] = rowsOf(e, texts, 0);
    expect(performance.now() - at).toBeLessThan(1500);
    expect(agree(row!.signs)).toBeGreaterThan(0.95);
  });
});

describe('what is odd about a text', () => {
  const others = desk(common(30)).texts;
  const of = (lines: Line[]): ReturnType<typeof odd> => odd(desk([...common(30), lines]).texts[30]!, others);

  it('is nothing in ordinary ones', () => {
    for (const t of others) expect(odd(t, others)).toEqual([]);
  });
  it('is that no sign stands twice', () => {
    expect(of(inLines(ORDER, 9)).map((x) => x.what)).toEqual(['No sign stands twice in this text.']);
    // Six signs that differ are nothing odd.
    expect(of([ORDER.slice(0, 6)])).toEqual([]);
  });
  it('is one line written over and over', () => {
    expect(of([ORDER.slice(0, 7), ORDER.slice(0, 7), ORDER.slice(0, 6)]).map((x) => x.what)).toEqual(['It is one line, three times over.']);
  });
  it('is that two texts run alike', () => {
    const { texts } = desk([inLines(ORDER.slice(0, 40), 9), inLines(ORDER.slice(0, 25), 6), ...common(10)]);
    const found = odd(texts[1]!, texts).find((x) => x.with);
    expect(found).toEqual({ what: 'These two texts have the same signs in the same order.', with: [{ piece: 0, block: 0 }] });
  });
  it('is a list of words with figures that go up', () => {
    const { texts } = desk(Array.from({ length: 1 }, () => Array.from({ length: 6 }, (_, k) => [3 * k, 3 * k + 1, '|', ...Array<number>(k + 1).fill(60)] as Line)));
    for (const w of texts[0]!.words) if (w.types[0] === 60) w.figure = true;
    expect(odd(texts[0]!).map((x) => x.what)).toContain('Each line has one word and one figure, and the figures go up.');
  });
});
