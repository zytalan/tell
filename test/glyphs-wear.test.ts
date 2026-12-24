import { describe, expect, it } from 'vitest';
import { Rng } from '../src/kernel/index.ts';
import { describe as see, distance, nearest, type Look } from '../src/script/compare.ts';
import { bounds } from '../src/script/draw.ts';
import { PICT_NAMES, PICTOGRAMS } from '../src/script/pictograms.ts';
import { styleFor } from '../src/script/style.ts';
import { asMadeWith } from '../src/script/tools.ts';
import type { Glyph, SignOrigin, Tool } from '../src/script/types.ts';
import { APART, compose, evolve, hand, modify, SignList } from '../src/script/wear.ts';

const TOOLS: Tool[] = ['reed-clay', 'point-clay', 'chisel', 'knife-wood', 'pen', 'brush', 'leaf-stylus'];
const HOWS: Extract<SignOrigin, { t: 'modified' }>['how'][] = ['stroke', 'dot', 'turned', 'doubled', 'cut'];
const picture = (name: string): Glyph => PICTOGRAMS[name]!.glyph;

/** A list of `size` signs taken from all over the pictograms. */
function list(tool: Tool, size: number, seed = 'wear'): SignList {
  const rng = Rng.of(seed, tool);
  const l = new SignList({ tool, style: styleFor(tool, rng.fork('style')), year: 0 }, rng.fork('list'));
  const names = rng.fork('names').shuffle([...PICT_NAMES]).slice(0, size);
  names.forEach((n, i) => l.add(i, picture(n), 0, 1 / (1 + i * 0.06)));
  return l;
}

const all = (l: SignList, year: number): Glyph[] => l.ids(year).map((id) => l.glyph(id, year));
const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

function sound(g: Glyph, what: string): void {
  const b = bounds(g);
  expect(g.strokes.length, what).toBeGreaterThan(0);
  for (const s of g.strokes) for (const v of s.pts) expect(Number.isFinite(v), what).toBe(true);
  expect(Math.min(b.x0, b.y0), what).toBeGreaterThan(-0.12);
  expect(b.y1, what).toBeLessThan(1.12);
  expect(b.x1, what).toBeLessThan(g.width + 0.12);
}

/** How far the nearest other sign is, for each. */
function room(looks: Look[]): number[] {
  return looks.map((a, i) => Math.min(...looks.map((b, j) => (i === j ? 1 : distance(a, b)))));
}

describe('a sign list', () => {
  it('has one past, however it is asked', () => {
    const a = list('pen', 24), b = list('pen', 24);
    const late = all(a, 900), early = all(a, 300);
    for (let y = 0; y <= 900; y += 60) b.advance(y);
    expect(all(b, 300)).toEqual(early);
    expect(all(b, 900)).toEqual(late);
  });

  it('refuses changes to its past', () => {
    const l = list('chisel', 5);
    l.advance(400);
    expect(() => l.add(9, picture('ox'), 200)).toThrow();
    expect(() => l.retire(1, 200)).toThrow();
    l.add(9, picture('ox'), 410);
    expect(l.ids(405)).not.toContain(9);
    expect(l.ids(410)).toContain(9);
  });

  it('stays legible in every tradition while it loses strokes', () => {
    for (const t of TOOLS) {
      const large = t === 'chisel' || t === 'reed-clay';
      const l = list(t, large ? 120 : 60);
      const first = all(l, 0), last = all(l, large ? 1600 : 1000);
      first.concat(last).forEach((g) => sound(g, t));
      const near = room(last.map((g) => see(g)));
      expect(Math.min(...near), t).toBeGreaterThan(0.14);
      // Hardly any sign may look like another one, and fewer than when everybody drew pictures.
      expect(near.filter((d) => d < 0.82 * APART[t]).length, t).toBeLessThan(large ? 12 : 6);
      expect(mean(last.map((g) => g.strokes.length)), t).toBeLessThan(0.8 * mean(first.map((g) => g.strokes.length)));
      expect(new Set(last.map((g) => g.strokes.length)).size, t).toBeGreaterThan(3);
    }
  }, 60_000);

  it('wears signs that are often written faster', () => {
    const rng = Rng.of('often');
    const names = rng.shuffle([...PICT_NAMES]).slice(0, 40);
    const strokes = (frequency: number): number => {
      const l = new SignList({ tool: 'chisel', year: 0 }, rng.fork('list'));
      names.forEach((n, i) => l.add(i, picture(n), 0, frequency));
      return mean(all(l, 400).map((g) => g.strokes.length));
    };
    expect(strokes(1)).toBeLessThan(strokes(0));
  });

  it('can be closed, sent as plain data and read again', () => {
    const l = list('brush', 12);
    l.setTool('pen', 300);
    const data = structuredClone(l.close(700));
    const copy = SignList.load(data);
    for (const y of [0, 299, 300, 650, 700, 900]) expect(all(copy, y), `${y}`).toEqual(all(l, y));
    expect(copy.glyph(3, 500, 'chisel')).toEqual(l.glyph(3, 500, 'chisel'));
    expect(l.glyph(3, 5000)).toEqual(l.glyph(3, 700));
    expect(() => copy.add(99, picture('ox'), 600)).toThrow();
    expect(() => l.add(99, picture('ox'), 800)).toThrow();
  });

  it('knows which of its signs are mistaken for each other', () => {
    const l = new SignList({ tool: 'pen', year: 0 }, Rng.of('alike'));
    ['rope', 'chain', 'house', 'water', 'ox', 'sun'].forEach((n, i) => l.add(i, picture(n), 0));
    const near = l.alike(0, 10);
    expect(near[0]!.id).toBe(1);
    expect(near.map((h) => h.id)).not.toContain(0);
    expect(near[0]!.distance).toBeCloseTo(distance(l.glyph(0, 10), l.glyph(1, 10)), 6);
    l.retire(1, 30);
    expect(l.alike(0, 60).map((h) => h.id)).not.toContain(1);
  });

  it('can be read on any material', () => {
    const l = list('chisel', 40);
    const looks = all(l, 600).map((g) => see(g));
    const found = (t: Tool, most: number): number =>
      l.ids(600).filter((id, i) => nearest(l.glyph(id, 600, t), looks, most).some((h) => h.index === i)).length;
    for (const t of ['point-clay', 'pen', 'brush'] as Tool[]) expect(found(t, 1), t).toBeGreaterThan(34);
    expect(found('reed-clay', 5)).toBeGreaterThan(30);
    // The knife tilts every level line. The eye still knows an F by its branches, the measure, which counts directions, not always.
    expect(found('knife-wood', 5)).toBeGreaterThan(24);
  });

  it('turns with its tablets once, and looks the other way when the writing does', () => {
    const style = { ...styleFor('point-clay', Rng.of('turn')), turn: -1 as const, turnAfter: 100, slant: 0, symmetry: 0 };
    const l = new SignList({ tool: 'point-clay', style, year: 0 }, Rng.of('turn', 1));
    l.add(0, picture('mountain'), 0, 0);
    const before = bounds(l.shape(0, 99)), after = bounds(l.shape(0, 130));
    expect(before.x1 - before.x0).toBeGreaterThan(before.y1 - before.y0 - 0.05);
    expect(after.x1 - after.x0).toBeLessThan(1);
    expect(distance(l.shape(0, 99), l.shape(0, 130))).toBeGreaterThan(0.3);

    const m = new SignList({ tool: 'chisel', year: 0 }, Rng.of('mirror'));
    m.add(0, picture('sickle'), 0, 0);
    const there = m.shape(0, 9);
    m.mirror(10);
    expect(distance(there, m.shape(0, 10))).toBeGreaterThan(0.2);
    m.mirror(20);
    expect(distance(there, m.shape(0, 20))).toBeLessThan(0.2);
  });

  it('is borrowed looking like its model and goes its own way', () => {
    const l = list('chisel', 20);
    const year = 600;
    const heir = l.heir('pen', year, Rng.of('heir'));
    for (const id of l.ids(year)) heir.add(id, l.shape(id, year), year, 0.5);
    const apart = (y: number): number => mean(l.ids(year).map((id) => distance(heir.glyph(id, y), l.glyph(id, y, 'pen'))));
    expect(apart(year)).toBeLessThan(0.3);
    expect(apart(year + 700)).toBeGreaterThan(apart(year) + 0.08);
  });
});

describe('evolve', () => {
  it('wears one sign and keeps clear of its neighbours', () => {
    const neighbours = ['cow', 'goat', 'sheep'].map((n) => asMadeWith(picture(n), 'chisel'));
    const wear = { years: 1200, tool: 'chisel' as const, frequency: 0.8, neighbours };
    const a = evolve(picture('ox'), { ...wear, rng: Rng.of('one') });
    expect(evolve(picture('ox'), { ...wear, rng: Rng.of('one') })).toEqual(a);
    expect(a.strokes.length).toBeLessThan(asMadeWith(picture('ox'), 'chisel').strokes.length + 1);
    for (const n of neighbours) expect(distance(a, n)).toBeGreaterThan(0.3);
  });
});

describe('derived signs', () => {
  const names = ['ox', 'house', 'sun', 'mouth', 'hand', 'water', 'jar', 'arrow'];

  it('are close to their model but not the same', () => {
    for (const n of names)
      for (const t of ['chisel', 'pen'] as Tool[])
        for (const how of HOWS) {
          const l = new SignList({ tool: t, year: 0 }, Rng.of('derived', n));
          l.add(0, picture(n), 0);
          const base = l.shape(0, 500);
          const g = modify(base, how, Rng.of('modify', n, how));
          sound(g, `${n} ${how}`);
          expect(modify(base, how, Rng.of('modify', n, how))).toEqual(g);
          // A sign that is alike all round cannot be told from its turned self.
          if (how !== 'turned') expect(distance(base, g), `${n} ${t} ${how}`).toBeGreaterThan(0.12);
        }
  });

  it('put two signs together so that both can be seen', () => {
    for (const a of names)
      for (const b of names) {
        const g = compose(asMadeWith(picture(a), 'chisel'), asMadeWith(picture(b), 'chisel'));
        sound(g, `${a} + ${b}`);
        expect(g.width, `${a} + ${b}`).toBeLessThan(1.5);
        expect(g.strokes.length).toBe(asMadeWith(picture(a), 'chisel').strokes.length + asMadeWith(picture(b), 'chisel').strokes.length);
      }
  });
});

describe('hands', () => {
  const g = asMadeWith(picture('ox'), 'pen');
  const by = (name: string, care: number, training = 0.9) => ({ hand: name, care, training });

  it('are the same every day and differ from each other', () => {
    expect(hand(g, by('a', 0.5))).toEqual(hand(g, by('a', 0.5)));
    const tries = [0, 1, 2, 3].map((i) => hand(g, by('a', 0.4), Rng.of('try', i)));
    const own = mean(tries.map((t) => distance(t, hand(g, by('a', 0.4)))));
    const others = mean(['b', 'c', 'd', 'e', 'f', 'g'].map((n) => distance(hand(g, by(n, 0.4)), hand(g, by('a', 0.4)))));
    expect(own).toBeLessThan(others);
  });

  it('stray less the more careful they are', () => {
    const off = (care: number, training: number): number =>
      mean(Array.from({ length: 20 }, (_, i) => distance(hand(g, by(`scribe ${i}`, care, training), Rng.of('try', i)), g)));
    expect(off(1, 1)).toBeLessThan(off(0.5, 0.8));
    expect(off(0.5, 0.8)).toBeLessThan(off(0, 0.2));
    // Even a scrawl can be read.
    expect(off(0, 0.2)).toBeLessThan(0.34);
  });
});
