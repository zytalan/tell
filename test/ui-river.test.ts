import { describe, expect, it } from 'vitest';
import { layOut, orderOf, speakers } from '../src/view/tree/layout.ts';
import { atEdge, endings, familiesOf, spread } from '../src/view/tree/margin.ts';
import { patchOf, placeNames, touches, type Patch } from '../src/view/tree/names.ts';
import { half, HAIR, X, Y, type Eye } from '../src/view/tree/painter.ts';
import { lie, room, streamsOf } from '../src/view/tree/stream.ts';
import type { TreeLect, TreeModel } from '../src/worker/queries/tree.ts';

/** Three families: one that grows broad and parts again and again, one that lives on as a hair, one that dies out early. */
const [DAWN, COUNTED, PRESENT, STEP] = [-1500, 6000, 8000, 100];
const lect = (id: number, parent: number, family: number, born: number, died: number, north: number, most: number, more: Partial<TreeLect> = {}): TreeLect => {
  const [from, to] = [Math.max(0, born), Math.min(COUNTED, died)];
  const n = Math.max(0, Math.floor((to - from) / STEP) + 1);
  return { id, parent, family, comm: id, name: `Lect${id}`, born, died, first: from, heads: Array.from({ length: n }, (_, i) => Math.round(most * Math.sin((Math.PI * (i + 1)) / (n + 1)))), north, written: [], ...more };
};
const lects: TreeLect[] = [
  lect(0, -1, 0, DAWN, 5200, 0.5, 800_000),
  lect(1, -1, 1, DAWN, 3000, -0.2, 90_000),
  lect(2, -1, 2, DAWN, 7000, 0.1, 40_000),
  ...Array.from({ length: 24 }, (_, i) => lect(3 + i, i < 3 ? 0 : 3 + ((i * 5) % i), 0, 300 + i * 190, 6100 + ((i * 7) % 11) * 150, 0.2 + ((i * 3) % 7) / 12, 100_000 + ((i * 11) % 9) * 180_000)),
  lect(27, 2, 2, 3010, PRESENT, 0.05, 30_000, { instead: 1, written: [[3300, 3900]] }),
];
// Nobody is born to a mother who is dead.
for (const l of lects) if (l.parent >= 0) l.died = Math.max(l.died, l.born + 100);
const m: TreeModel = { dawn: DAWN, present: PRESENT, counted: COUNTED, step: STEP, lects, loans: [{ from: 4, to: 2, words: 300, since: 3000, until: 4200 }], last: 27, core: [] };
const BREADTH = 760;
const laid = layOut(m, BREADTH, HAIR);
const streams = streamsOf(m, laid);
const eye = (zoom: number, year = (DAWN + PRESENT) / 2, unit = BREADTH / 2): Eye => {
  const [kx, ky] = [(zoom * 1100) / (PRESENT - DAWN), (zoom * 680) / BREADTH];
  return { kx, ky, ox: 740 - year * kx, oy: 440 - unit * ky, w: 1440, h: 800, zoom };
};
const frame: Patch = { x0: 190, y0: 92, x1: 1290, y1: 790 };
const measure = (text: string, size: number): number => text.length * size * 0.55;

describe('the river', () => {
  it('has every language once, daughters beside their mothers', () => {
    const order = orderOf(m);
    expect([...order].sort((a, b) => a - b)).toEqual(lects.map((l) => l.id));
    const families = order.map((id) => lects[id]!.family);
    expect(families.filter((f, i) => f !== families[i - 1])).toHaveLength(3);
  });

  it('never lets one stream run over another, or out of its bed', () => {
    const last = Math.max(...laid.beds.map((b) => b.b));
    for (let j = 0; j <= last; j++) {
      let floor = -1e-6;
      for (const id of laid.order) {
        const b = laid.beds[id]!;
        if (b.a > j || b.b < j) continue;
        const [y, w] = [b.y[j - b.a]!, b.w[j - b.a]!];
        expect(y - w / 2, `language ${id} at point ${j}`).toBeGreaterThanOrEqual(floor - 1e-6);
        floor = y + w / 2;
      }
      expect(floor).toBeLessThanOrEqual(BREADTH + 1e-6);
    }
  });

  it('makes every stream as broad as its speakers', () => {
    const s = streams[0]!;
    for (const y of [1000, 2500, 4000]) expect(lie(s, y).w / laid.scale).toBeCloseTo(speakers(lects[0]!, STEP, y) / 1e6, 1);
    expect(lie(s, DAWN).w).toBe(0);
    expect(lie(streams[27]!, PRESENT).w).toBe(0);
  });

  it('lets a daughter come out of the bank of her mother', () => {
    for (const l of lects) {
      if (l.parent < 0) continue;
      const [s, mother] = [streams[l.id]!, streams[l.parent]!];
      const at = lie(mother, s.x[0]!);
      expect(Math.abs(s.y[0]! - at.y)).toBeCloseTo(at.w / 2, 6);
      expect(s.w[0]).toBe(0);
    }
  });

  it('knows how much room there is beside a stream', () => {
    for (const s of streams) {
      const r = room(s, (s.x[0]! + s.x.at(-1)!) / 2);
      expect(Math.min(r.above, r.below)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('lettering on the river', () => {
  it('never lies across other lettering', () => {
    for (const zoom of [1, 4, 12]) {
      const taken: Patch[] = [];
      const names = placeNames(streams.map((s) => ({ stream: s, text: lects[s.id]!.name })), eye(zoom, 3000), frame, taken, measure);
      expect(names.length).toBeGreaterThan(3);
      const patches = names.map((n) => patchOf(n.line, n.size));
      patches.forEach((p, i) => patches.slice(i + 1).forEach((q) => expect(touches(p, q)).toBe(false)));
    }
  });

  it('spreads names in their order and as near to their places as they can lie', () => {
    expect(spread([10, 100, 200], 15, 0, 300)).toEqual([10, 100, 200]);
    const close = spread([100, 101, 102, 250], 15, 0, 300);
    close.slice(1).forEach((y, i) => expect(y - close[i]!).toBeGreaterThanOrEqual(15 - 1e-9));
    expect(close[1]).toBeCloseTo(101);
    expect(spread([290, 295, 299], 15, 0, 300).at(-1)).toBe(300);
    expect(spread([], 15, 0, 300)).toEqual([]);
  });

  it('names every family at the edge through which its streams go, and where it ended', () => {
    const families = familiesOf(m);
    expect(families.map((f) => [f.root, f.size])).toEqual([[0, 25], [1, 1], [2, 2]]);
    const e = eye(1);
    const edge = atEdge(m, streams, families, e, { ...frame, x0: X(e, DAWN) }, 700);
    expect(new Set(edge.map((x) => x.family.root))).toEqual(new Set([0, 1, 2]));
    const ends = endings(m, laid, streams, families, e, frame, 1440, [], measure);
    const early = ends.find((x) => x.text === 'Lect1 until 3000')!;
    expect(early.line[0]![0]).toBeGreaterThan(X(e, 3000));
    expect(Math.abs(early.line[0]![1] - Y(e, lie(streams[1]!, 3000).y))).toBeLessThan(16);
    // The family of the last language has not ended.
    expect(ends.some((x) => x.text.startsWith('Lect2 '))).toBe(false);
  });

  it('keeps a line visible however few spoke it', () => {
    expect(half(eye(1), 0) * 2).toBeCloseTo(HAIR);
  });
});
