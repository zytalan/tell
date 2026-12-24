import { describe, expect, it } from 'vitest';
import { describe as see, distance, nearest } from '../src/script/compare.ts';
import { bounds, flatten, transform } from '../src/script/draw.ts';
import { PICT_NAMES, PICTOGRAMS } from '../src/script/pictograms.ts';
import { asMadeWith } from '../src/script/tools.ts';
import type { Glyph, Tool } from '../src/script/types.ts';

const TOOLS: Tool[] = ['reed-clay', 'point-clay', 'chisel', 'knife-wood', 'pen', 'brush', 'leaf-stylus'];
const picture = (name: string): Glyph => PICTOGRAMS[name]!.glyph;

/** Slopes of all straight pieces longer than `least`, in degrees from the level, -90..90. */
function slopes(g: Glyph, least = 0.08): number[] {
  const out: number[] = [];
  for (const s of g.strokes) {
    if (s.dot !== undefined) continue;
    const p = flatten(s, 0.01);
    for (let i = 2; i < p.length; i += 2) {
      const dx = p[i]! - p[i - 2]!, dy = p[i + 1]! - p[i - 1]!;
      if (Math.sqrt(dx * dx + dy * dy) > least) out.push((Math.atan(dy / (dx || 1e-9)) * 180) / Math.PI);
    }
  }
  return out;
}

describe('pictograms', () => {
  it('are all there, inside the box, with a sensible number of strokes', () => {
    expect(PICT_NAMES.length).toBeGreaterThan(260);
    for (const n of PICT_NAMES) {
      const p = PICTOGRAMS[n];
      expect(p, n).toBeDefined();
      for (const g of [p!.glyph, ...(p!.variants ?? [])]) {
        const b = bounds(g);
        expect(b.y0, n).toBeGreaterThan(-0.02);
        expect(b.y1, n).toBeLessThan(1.02);
        expect(b.x0, n).toBeGreaterThan(-0.02);
        expect(b.x1, n).toBeLessThan(g.width + 0.02);
        expect(g.strokes.length, n).toBeLessThanOrEqual(24);
      }
    }
  });

  it('can be told apart', () => {
    const looks = PICT_NAMES.map((n) => see(picture(n)));
    for (let i = 0; i < looks.length; i++)
      for (let j = 0; j < i; j++) expect(distance(looks[i]!, looks[j]!), `${PICT_NAMES[i]} and ${PICT_NAMES[j]}`).toBeGreaterThan(0.12);
  });
});

describe('distance', () => {
  it('is nothing for the same sign, small for a slanted or stretched one, large for another', () => {
    for (const n of ['ox', 'house', 'hand', 'fish', 'tree']) {
      const g = picture(n);
      expect(distance(g, g)).toBeLessThan(0.01);
      expect(distance(g, transform(g, { skew: 0.12 }))).toBeLessThan(0.2);
      expect(distance(g, transform(g, { scale: [1.2, 1] }))).toBeLessThan(0.2);
      expect(distance(g, picture('water'))).toBeGreaterThan(0.4);
    }
    expect(distance(picture('ox'), picture('house'))).toBeCloseTo(distance(picture('house'), picture('ox')), 6);
  });

  it('finds a sign that was drawn badly', () => {
    const all = PICT_NAMES.map((n) => see(picture(n)));
    for (const n of ['ox', 'boat', 'spear', 'star', 'jar']) {
      const query = transform(picture(n), { skew: -0.1, scale: [0.85, 1], rotate: 0.06 });
      expect(nearest(query, all, 3).map((h) => PICT_NAMES[h.index])).toContain(n);
    }
  });
});

describe('tools', () => {
  const names = ['ox', 'house', 'sun', 'water', 'fish', 'man', 'jar', 'horse', 'eye', 'net', 'wheel', 'snake'];

  it('give the same shape every time', () => {
    for (const t of TOOLS) for (const n of names) expect(asMadeWith(picture(n), t)).toEqual(asMadeWith(picture(n), t));
  });

  it.each(TOOLS)('keep every sign in its box: %s', (t) => {
    for (const n of PICT_NAMES) {
      const g = asMadeWith(picture(n), t);
      const b = bounds(g);
      expect(g.strokes.length, n).toBeGreaterThan(0);
      expect(b.y0, n).toBeGreaterThan(-0.08);
      expect(b.y1, n).toBeLessThan(1.08);
      expect(g.width, n).toBeLessThan(1.6);
      for (const s of g.strokes) for (const v of s.pts) expect(Number.isFinite(v), n).toBe(true);
    }
  });

  it('knows no strokes along the grain and no curves with the knife', () => {
    for (const n of PICT_NAMES) {
      const g = asMadeWith(picture(n), 'knife-wood');
      for (const s of g.strokes) expect(s.curve, n).toBe(false);
      for (const a of slopes(g)) expect(Math.abs(a), n).toBeGreaterThan(18);
    }
  });

  it('presses the reed in four directions only', () => {
    for (const n of PICT_NAMES)
      for (const s of asMadeWith(picture(n), 'reed-clay').strokes) {
        if (s.dot !== undefined) continue;
        expect(s.pts.length, n).toBe(4);
        const a = slopes({ width: 1, strokes: [s] }, 0)[0]!;
        const off = Math.min(Math.abs(a), Math.abs(Math.abs(a) - 45), Math.abs(Math.abs(a) - 90));
        expect(off, `${n} ${a}`).toBeLessThan(2);
        // Heads are at the left or on top, except where the reed is pushed upwards.
        expect(s.pts[2]! - s.pts[0]!, n).toBeGreaterThan(-0.01);
      }
  });

  it('are gentle with a shape they have already made', () => {
    for (const t of ['chisel', 'knife-wood', 'reed-clay'] as Tool[])
      for (const n of names) {
        const once = asMadeWith(picture(n), t);
        expect(distance(once, asMadeWith(once, t)), `${n} ${t}`).toBeLessThan(0.36);
      }
  });
});
