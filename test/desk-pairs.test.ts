import { describe, expect, it } from 'vitest';
import type { Evidence, Piece, SignList, Specimen, TypeId } from '../src/desk/index.ts';
import { wholeOf } from '../src/desk/hands.ts';
import { joinHands, pairHands } from '../src/desk/pairs.ts';
import { rowsOf } from '../src/desk/rows.ts';
import { textsOf } from '../src/desk/texts.ts';
import { Rng } from '../src/kernel/index.ts';
import type { Glyph } from '../src/script/types.ts';

const SIGNS = 40;
/** What a sign looks like in a script, and in the hand of one who writes it with another tool: every point strays. */
const drawing = (script: string, sign: number): Glyph => {
  const r = Rng.of('pairs', script, sign);
  return { width: 0.8, strokes: Array.from({ length: 2 + r.int(4) }, () => ({ pts: [0.8 * r.float(), r.float(), 0.8 * r.float(), r.float()], curve: false })) };
};
const strayed = (g: Glyph, r: Rng, by: number): Glyph => ({ ...g, strokes: g.strokes.map((s) => ({ ...s, pts: s.pts.map((x) => x + by * (r.float() - 0.5)) })) });

interface Hand { drawn: (sign: number) => Glyph; words: string; texts: number; row?: boolean }

/** A desk on which every hand is a script of its own, as the sorting would have it: type = hand x SIGNS + sign. */
function desk(hands: Hand[]): { e: Evidence; list: SignList } {
  const specimens: Specimen[] = [], pieces: Piece[] = [], scripts: SignList['scripts'] = [], typeOf: number[] = [];
  hands.forEach((h, k) => {
    const vocabulary = Array.from({ length: 60 }, (_, i) => { const r = Rng.of('pairs', h.words, i); return Array.from({ length: 2 + r.int(3) }, () => Math.floor(SIGNS * r.float() ** 1.6)); });
    const blocks: { piece: number; block: number }[] = [];
    for (let n = 0; n < h.texts; n++) {
      const r = Rng.of('pairs', 'text', k, n), piece = pieces.length;
      const lines = Array.from({ length: 6 }, (_, line) => {
        const mine: number[] = [];
        let x = 0;
        const put = (sign: number): void => {
          const id = specimens.length;
          specimens.push({ id, piece, block: 0, line, place: mine.length, glyph: strayed(h.drawn(sign), r, 0.04), legibility: 1, box: { x0: x, y0: line * 1.4, x1: x + 0.8, y1: line * 1.4 + 1 } });
          typeOf.push(k * SIGNS + sign);
          mine.push(id);
          x += 0.92;
        };
        if (h.row && n < 2) for (let i = 0; i < 6; i++) put(line * 6 + i);
        else for (let i = 0; i < 4; i++) { vocabulary[Math.floor(60 * r.float() ** 1.6)]!.forEach(put); x += 0.45; }
        return mine;
      });
      pieces.push({ id: piece, mound: 0, layer: 0, support: 'tablet', blocks: [{ upright: false, lines }] });
      blocks.push({ piece, block: 0 });
    }
    scripts.push({ id: k, name: 'ABC'[k]!, blocks });
  });
  const members: number[][] = Array.from({ length: hands.length * SIGNS }, () => []);
  typeOf.forEach((t, i) => members[t]!.push(i));
  return {
    e: { pieces, specimens, mounds: [{ id: 0 }], sources: [], words: [] },
    list: { types: members.map((m, id) => ({ id, name: `${'ABC'[Math.floor(id / SIGNS)]} ${(id % SIGNS) + 1}`, script: Math.floor(id / SIGNS), members: m, best: m[0] ?? 0 })), typeOf: Int32Array.from(typeOf), scripts },
  };
}

const ink: Hand = { drawn: (s) => drawing('one', s), words: 'one', texts: 14, row: true };
const clay: Hand = { drawn: (s) => strayed(drawing('one', s), Rng.of('pairs', 'clay', s), 0.3), words: 'one', texts: 10, row: true };
const other: Hand = { drawn: (s) => drawing('two', s), words: 'two', texts: 10 };

describe('two scripts of the sorting that are one', () => {
  const { e, list } = desk([ink, clay, other]);
  const hand = (script: number): { script: number; texts: ReturnType<typeof textsOf> } => ({ script, texts: textsOf(e, list, script) });
  const twin = (t: TypeId): number => t % SIGNS;

  it('are known by their shapes and their words together', () => {
    const p = pairHands(e, list, hand(0), hand(1));
    expect(p.one).toBeGreaterThan(0.6);
    const sure = p.pairs.filter((x) => x.sure > 0.6);
    expect(sure.length).toBeGreaterThan(SIGNS * 0.6);
    expect(sure.filter((x) => twin(x.a) === twin(x.b)).length / sure.length).toBeGreaterThan(0.9);
    expect(p.why.length).toBeGreaterThan(0);
  });

  it('are told from another script', () => {
    expect(pairHands(e, list, hand(0), hand(2)).one).toBeLessThan(0.4);
    const u = joinHands(e, list, [hand(0), hand(1), hand(2)]);
    expect(u.scripts).toEqual([0, 1]);
    for (const [a, b] of u.as) expect([Math.floor(a / SIGNS), Math.floor(b / SIGNS)]).toEqual([1, 0]);
  });

  it('the rows of both say it more surely', () => {
    const row = (script: number) => rowsOf(e, textsOf(e, list, script), script)[0];
    expect(row(0)?.signs.length).toBeGreaterThan(30);
    const p = pairHands(e, list, { ...hand(0), row: row(0) }, { ...hand(1), row: row(1) });
    const right = p.pairs.filter((x) => x.sure > 0.6 && twin(x.a) === twin(x.b)).length;
    expect(right).toBeGreaterThan(SIGNS * 0.85);
  });

  it('what somebody has said is not questioned, in whichever order he said it', () => {
    const u = joinHands(e, list, [hand(0), hand(1), hand(2)], [[SIGNS + 3, 5], [7, 2 * SIGNS + 9]]);
    expect(u.as.get(SIGNS + 3)).toBe(5);
    expect(u.as.get(2 * SIGNS + 9)).toBe(7);
  });

  it('the whole has the texts of both and knows how each of them writes a word', () => {
    const w = wholeOf(e, list, 0);
    expect(w.scripts).toEqual([0, 1]);
    expect(w.texts.length).toBe(24);
    expect([...w.keys.values()].filter((x) => x.length === 2).length).toBeGreaterThan(10);
    for (const [key, own] of w.keys) for (const k of own) expect(k.split('-').length).toBe(key.split('-').length);
  });
});
