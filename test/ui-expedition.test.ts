/**
 * The interface of the expedition as far as it can be tried without a browser: addresses, the view sent in pieces, and the
 * drawing of sections, in which layers must never cross and nothing may be drawn that nobody has dug.
 */
import { describe, expect, it } from 'vitest';
import { Rng as Kernel } from '../src/kernel/index.ts';
import { nameCase } from '../src/tongue/phon/ipa.ts';
import type { ContextView, LayerView, MoundView, PitView, Season, View } from '../src/game/types.ts';
import { SLIM, STRETCH, UPRIGHT, fit, squaresOn, titleOf } from '../src/ui/expedition/mound/line.ts';
import { marksOf, spread } from '../src/ui/expedition/mound/marks.ts';
import { strataOf } from '../src/ui/expedition/mound/strata.ts';
import { turning } from '../src/ui/expedition/turning.ts';
import { format, parse, type Digging } from '../src/ui/router.ts';
import { contour, hachures, heightAt, hillSign, interval } from '../src/view/section/hill.ts';
import { HOLE, sectionOf, SQUARE, surfaceOf, type Bed, type Dug, type Section } from '../src/view/section/geometry.ts';
import { apply, Sent } from '../src/worker/play/changes.ts';
import { standing } from '../src/worker/play/standing.ts';

type Rng = () => number;
const fork = (name: string): Rng => {
  const r = Kernel.of('ui-expedition', name);
  return () => r.u32() / 2 ** 32;
};

// ---------------------------------------------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------------------------------------------

describe('addresses of an expedition', () => {
  const dig = (more: Partial<Digging>): Digging => ({ page: 'dig', seed: 'a', place: 'country', ...more });

  it('come back as they were', () => {
    const all: Digging[] = [
      dig({}),
      dig({ place: 'mound', mound: 6 }),
      dig({ place: 'mound', mound: 6, game: 2, line: { along: 'row', at: 34 }, square: 2311 }),
      dig({ place: 'mound', mound: 12, line: { along: 'column', at: 0 } }),
      dig({ thing: ['3'] }),
      dig({ place: 'desk', thing: ['piece', '12'] }),
      dig({ place: 'desk', thing: ['word', '3.4.5'] }),
      dig({ seed: 'a word/with ? and #', place: 'house' }),
    ];
    for (const a of all) expect(parse(format(a))).toEqual(a);
  });

  it('that lead nowhere lead to the map', () => {
    for (const hash of ['#/dig/a', '#/dig/a/nowhere', '#/dig/a/mound', '#/dig/a/mound/x', '#/dig/a/mound/0']) expect(parse(hash)).toEqual(dig({}));
    expect(parse('#/dig')).toEqual({ page: 'title' });
    expect(parse('#/dig/a/mound/3?line=q9&square=-4&game=x')).toEqual(dig({ place: 'mound', mound: 3 }));
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The view in pieces
// ---------------------------------------------------------------------------------------------------------------

describe('a view sent in pieces', () => {
  const view = (over: object): View => ({ seed: 'a', year: 1, season: 'summer', week: 0, money: 32, teams: [], mounds: [{ id: 0 }], layers: [], contexts: [], wares: [], pieces: [], sources: [], questions: [], letters: [], published: [], ...over }) as unknown as View;

  it('is put together to the same view, also when lists grow, change and shrink', () => {
    const rng = fork('changes');
    const sent = new Sent();
    let page: View | undefined;
    let layers = [{ id: 0, name: 'x' }];
    for (let week = 0; week < 60; week++) {
      if (rng() < 0.5) layers = [...layers, { id: week, name: `n${Math.floor(rng() * 3)}` }];
      // A layer is struck off in the middle, and everything after it moves up.
      if (rng() < 0.35) layers = layers.filter((_, i) => i !== Math.floor(rng() * layers.length));
      const now = view({ week, layers, contexts: Array.from({ length: week }, (_, id) => ({ id, bottom: id === week - 1 ? 1 : 2 })) });
      page = apply(page, structuredClone(sent.changes(now)));
      expect(page).toEqual(now);
    }
  });

  it('sends nothing twice, and leaves alone what has not changed', () => {
    const sent = new Sent();
    const a = apply(undefined, sent.changes(view({ contexts: [{ id: 0 }, { id: 1 }] })));
    const change = sent.changes(view({ week: 1, contexts: [{ id: 0 }, { id: 1, through: true }] }));
    expect(Object.keys(change.whole)).toEqual(['week']);
    expect(change.lists).toEqual({ contexts: { length: 2, items: [[1, { id: 1, through: true }]] } });
    const b = apply(a, change);
    expect(b.contexts[0]).toBe(a.contexts[0]);
    expect(b.mounds).toBe(a.mounds);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------------------------------------------

/** A row of squares, some dug whole, some sounded, some not at all, with layers that are missing here and there. */
function row(rng: Rng, n: number, height: number, layers: number): { relief: number[]; dug: Dug[] } {
  const relief = Array.from({ length: n }, (_, i) => height * Math.max(0.02, Math.sin((Math.PI * (i + 0.5)) / n)) * (0.85 + 0.3 * rng()));
  const thick = Array.from({ length: layers }, () => (0.15 + rng() ** 2 * 1.7) * (height / layers));
  const dug: Dug[] = [];
  for (let at = 0; at < n; at++) {
    const kind = rng();
    if (kind < 0.35) continue;
    const beds: Bed[] = [];
    let top = 0;
    for (let layer = 0; layer < layers; layer++) {
      if (rng() < 0.18) continue;
      // Here and there the foreman has not recognised it, and it got a number of its own.
      const bottom = top + thick[layer]! * (0.5 + rng());
      beds.push({ context: at * 1000 + layer, layer: rng() < 0.12 ? 500 + at * 100 + layer : layer, top, bottom });
      top = bottom;
    }
    const deep = top * (0.2 + 0.8 * rng());
    const whole = kind < 0.6 ? 0 : deep * (rng() < 0.5 ? 1 : rng());
    const kept = beds.filter((b) => b.top < deep).map((b) => ({ ...b, bottom: Math.min(b.bottom, deep) }));
    if (kept.length > 0) dug.push({ at, whole, sounding: deep, ground: rng() < 0.3, beds: kept });
  }
  return { relief, dug };
}

const cases = (): { name: string; relief: number[]; dug: Dug[] }[] => {
  const rng = fork('sections');
  return [
    ...Array.from({ length: 24 }, (_, i) => ({ name: `row ${i}`, ...row(rng, 5 + (i % 9), 6 + i, 6 + i) })),
    ...Array.from({ length: 4 }, (_, i) => ({ name: `high ${i}`, ...row(rng, 11, 38, 80) })),
    ...Array.from({ length: 4 }, (_, i) => ({ name: `flat ${i}`, ...row(rng, 40, 1.4, 5) })),
  ];
};

const bandsOf = (s: Section, at: number, narrow: boolean) => s.bands.filter((b) => b.at === at && b.narrow === narrow);

describe('a section', () => {
  it('has layers that never cross', () => {
    for (const { name, relief, dug } of cases()) {
      const s = sectionOf(relief, dug);
      for (const d of dug)
        for (const narrow of [false, true]) {
          const bands = bandsOf(s, d.at, narrow);
          bands.forEach((b, i) => {
            for (let k = 0; k < b.u.length; k++) {
              expect(b.upper[k]!, name).toBeGreaterThanOrEqual(b.lower[k]! - 1e-9);
              // One begins where the last one ends.
              if (i > 0) expect(b.upper[k]!, name).toBeCloseTo(bands[i - 1]!.lower[k]!, 9);
            }
          });
        }
    }
  });

  it('shows nothing that nobody has dug', () => {
    for (const { name, relief, dug } of cases()) {
      const s = sectionOf(relief, dug);
      const surface = surfaceOf(relief);
      const at = new Map(dug.map((d) => [d.at, d]));
      for (const b of s.bands) {
        const d = at.get(b.at)!;
        expect(d, name).toBeDefined();
        const c = (b.at + 0.5) * SQUARE;
        const half = (b.narrow ? HOLE : SQUARE) / 2;
        expect(b.u[0]!, name).toBeGreaterThanOrEqual(c - half - 1e-9);
        expect(b.u.at(-1)!, name).toBeLessThanOrEqual(c + half + 1e-9);
        // In the middle of the square, where it was measured, to the centimetre.
        const m = (b.u.length - 1) / 2;
        const depth = surface(c) - b.lower[m]!;
        expect(depth, name).toBeLessThanOrEqual((b.narrow ? d.sounding : d.whole) + 1e-6);
        const bed = d.beds.find((x) => x.context === b.context)!;
        expect(surface(c) - b.upper[m]!, name).toBeCloseTo(b.narrow ? Math.max(bed.top, d.whole) : bed.top, 6);
        // And never above the grass.
        b.u.forEach((u, k) => expect(b.upper[k]!, name).toBeLessThanOrEqual(surface(u) + 1e-9));
      }
      // The outline that is cut out of the paper goes no deeper than the floors.
      for (const t of s.trenches) {
        const d = at.get(t.at)!;
        const c = (t.at + 0.5) * SQUARE;
        const low = Math.min(...t.outline.filter(([u]) => Math.abs(u - c) < 0.6).map(([, z]) => z));
        expect(surface(c) - low, name).toBeLessThanOrEqual(Math.max(d.whole, d.sounding) + 0.3);
      }
    }
  });

  it('lets a layer run through where the foreman has linked it, and ends it where it is missing', () => {
    const bed = (layer: number, top: number, bottom: number): Bed => ({ context: layer, layer, top, bottom });
    const s = sectionOf([10, 10], [
      { at: 0, whole: 3, sounding: 3, ground: false, beds: [bed(0, 0, 1), bed(1, 1, 2), bed(2, 2, 3)] },
      { at: 1, whole: 4, sounding: 4, ground: false, beds: [bed(0, 0, 2), bed(2, 2, 4)] },
    ]);
    const [left, right] = [0, 1].map((at) => new Map(bandsOf(s, at, false).map((b) => [b.layer, b])));
    for (const layer of [0, 2]) {
      expect(left!.get(layer)!.upper.at(-1)!).toBeCloseTo(right!.get(layer)!.upper[0]!, 6);
      expect(left!.get(layer)!.lower.at(-1)!).toBeCloseTo(right!.get(layer)!.lower[0]!, 6);
    }
    const wedge = left!.get(1)!;
    expect(wedge.upper.at(-1)! - wedge.lower.at(-1)!).toBeCloseTo(0, 6);
    expect(wedge.upper[10]! - wedge.lower[10]!).toBeCloseTo(1, 6);
    expect(s.joints).toHaveLength(0);
  });

  it('draws two soundings side by side without saying anything about the ground between them', () => {
    const beds: Bed[] = [{ context: 0, layer: 0, top: 0, bottom: 5 }];
    const s = sectionOf([10, 9], [0, 1].map((at) => ({ at, whole: 0, sounding: 5, ground: false, beds })));
    expect(s.joints).toHaveLength(0);
    for (const b of s.bands) expect(b.u.at(-1)! - b.u[0]!).toBeCloseTo(HOLE, 9);
  });
});

describe('the sheet of a section', () => {
  const MARGINS = { left: 74, right: 64, top: 58, bottom: 78 };
  const sheet = (relief: number[], dug: Dug[]) => ({ scene: { section: sectionOf(relief, dug), filling: () => ({ soil: 'house earth' as const, ash: 'none' as const, floors: 0 }), holes: [], fabric: 'brick' as const, seed: 1 }, squares: relief.map((_, i) => i), pieces: [], contexts: [] });

  it('holds a mound of thirty-six metres and one of three', () => {
    for (const { name, relief, dug } of cases())
      for (const [w, h] of [[750, 850], [510, 600], [390, 520]] as const) {
        const s = sheet(relief, dug);
        const win = fit(s, w, h, MARGINS);
        expect(win.sx > 0 && win.sy > 0 && Number.isFinite(win.u + win.z), name).toBe(true);
        // Heights may be drawn larger than lengths, never smaller, and not beyond measure.
        expect(win.sy / win.sx, name).toBeGreaterThan(0.999);
        expect(win.sy / win.sx, name).toBeLessThan((w < SLIM ? UPRIGHT : STRETCH) + 0.001);
        const first = s.scene.section.stacks[0];
        if (!first) continue;
        const c = first.from + SQUARE / 2;
        const deep = Math.max(first.dug.whole, first.dug.sounding);
        for (const d of [0, deep]) {
          const y = (win.z - first.z(c, d)) * win.sy;
          expect(y, name).toBeGreaterThan(MARGINS.top - 1);
          expect(y, name).toBeLessThan(h - MARGINS.bottom + 1);
        }
        expect((c - win.u) * win.sx, name).toBeGreaterThan(0);
        expect((c - win.u) * win.sx, name).toBeLessThan(w);
      }
  });

  it('has room for its numerals', () => {
    for (const { name, relief, dug } of cases()) {
      const s = sheet(relief, dug);
      const win = fit(s, 750, 850, MARGINS);
      const marks = marksOf(s.scene.section, (l) => `L${l}`, win);
      const margin = new Map<string, number[]>();
      for (const k of marks) if (k.side) margin.set(`${k.side} ${k.x.toFixed(0)}`, [...(margin.get(`${k.side} ${k.x.toFixed(0)}`) ?? []), k.y]);
      for (const ys of margin.values()) ys.sort((a, b) => a - b).forEach((y, i) => i > 0 && expect(y - ys[i - 1]!, name).toBeGreaterThan(12));
    }
  });

  it('moves lines apart as little as it can', () => {
    expect(spread([10, 40, 80], 12, 0, 100)).toEqual([10, 40, 80]);
    expect(spread([50, 50, 50], 12, 0, 100)).toEqual([38, 50, 62]);
    expect(spread([2, 3], 12, 6, 100)).toEqual([6, 18]);
    expect(spread([99, 99], 12, 0, 100)).toEqual([88, 100]);
  });

  it('is called as on a published plate', () => {
    expect(titleOf({ no: 6 }, { along: 'row', at: 8 })).toBe('Mound 6. Section along the ninth row, looking north.');
    expect(titleOf({ no: 6 }, { along: 'column', at: 33 })).toBe('Mound 6. Section along column 34, looking west.');
    expect(squaresOn({ w: 4, h: 3 }, { along: 'row', at: 1 })).toEqual([4, 5, 6, 7]);
    // Looking west one has the south at the left hand.
    expect(squaresOn({ w: 4, h: 3 }, { along: 'column', at: 1 })).toEqual([9, 5, 1]);
  });
});

describe('the layers of a mound', () => {
  const from = (squares: number[][]): { v: Pick<View, 'contexts'>; m: Pick<MoundView, 'pits'> } => {
    const contexts: ContextView[] = [];
    const pits = squares.map((layers, square) => ({ square, contexts: layers.map((layer, i) => contexts.push({ id: contexts.length, layer, top: i, bottom: i + 1 } as ContextView) - 1) }) as PitView);
    return { v: { contexts }, m: { pits } };
  };

  it('stand in the order of every square', () => {
    const { v, m } = from([[0, 1, 2, 5, 6], [0, 3, 2, 4, 6], [3, 4, 5]]);
    const out = strataOf(v, m);
    expect([...out].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const p of m.pits) {
      const at = p.contexts.map((c) => out.indexOf(v.contexts[c]!.layer));
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
  });

  it('are all there also when two squares contradict each other', () => {
    const { v, m } = from([[0, 1, 2], [2, 1, 3]]);
    expect([...strataOf(v, m)].sort()).toEqual([0, 1, 2, 3]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Hills
// ---------------------------------------------------------------------------------------------------------------

describe('a hill in strokes', () => {
  const hill = (n: number, height: number) => ({ w: n, h: n, area: 8, relief: Array.from({ length: n * n }, (_, q) => height * Math.exp(-(((q % n) + 0.5 - n / 2) ** 2 + (Math.floor(q / n) + 0.5 - n / 2) ** 2) / (n * n * 0.03))) });

  it('has strokes that run downhill', () => {
    const m = hill(41, 30);
    const { strokes } = hachures(m, 8);
    const all = strokes.flat();
    expect(all.length).toBeGreaterThan(400);
    for (let i = 0; i < all.length; i += 4) expect(heightAt(m, all[i + 2]!, all[i + 3]!)).toBeLessThan(heightAt(m, all[i]!, all[i + 1]!));
  });

  it('has closed lines of one height around its summit', () => {
    const m = hill(41, 30);
    const [line] = contour(m, 12);
    expect(line![0]).toEqual(line!.at(-1));
    for (const [x, y] of line!) expect(heightAt(m, x, y)).toBeCloseTo(12, 0);
    expect(30 / interval(30)).toBeLessThanOrEqual(9.5);
  });

  it('is a sign on the map also where the river has buried it', () => {
    const size = (s: { left: number; right: number }): number => s.left + s.right;
    expect(size(hillSign(hill(41, 30), 1.4))).toBeGreaterThan(size(hillSign(hill(21, 5), 1.4)));
    const flat = hillSign({ w: 21, h: 21, area: 1, relief: new Array<number>(441).fill(0) }, 1.4);
    expect(flat.d.startsWith('M')).toBe(true);
    expect(size(flat)).toBeGreaterThan(8);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// What is said between the seasons
// ---------------------------------------------------------------------------------------------------------------

describe('the page between two seasons', () => {
  const base = {
    year: 2, season: 'autumn', week: 4, weeks: 12, evening: 0, evenings: 6, money: 40, teams: [1, 2, 3], letters: [{ year: 1 }],
    speaker: { here: true, who: { called: 'Chira' }, evenings: [] },
    mounds: [{ id: 0, no: 1, name: 'tata', pits: [{ square: 0, sounding: 12.4, whole: 3, contexts: [0], ground: false }] }],
    contexts: [{ id: 0, layer: 0, ash: 'much', shows: 'small rooms' }],
    layers: [{ id: 0, label: '1/I' }] as LayerView[],
    pieces: Array.from({ length: 31 }, (_, id) => ({ id, year: 2, mound: 0, context: 0 })),
  };
  const view = (over: object): View => ({ ...base, ...over }) as unknown as View;
  const SEASONS: Season[] = ['autumn', 'winter', 'spring', 'summer', 'answers', 'over'];

  it('says what happened, plainly', () => {
    const { head, text } = turning(view({}), 'autumn');
    expect(head).toBe('Autumn');
    expect(text[0]).toBe(`31 pieces are on the desk, all of them from the burnt rooms at ${nameCase('tata')}.`);
    // A number and its unit are never parted at the end of a line.
    expect(text[1]).toContain('12.4\u00a0m down');
    expect(turning(view({ pieces: [] }), 'autumn').text[0]).toBe('Nothing with writing on it came up this summer.');
  });

  it('has a whole sentence for every season, and never raises its voice', () => {
    for (const speaker of [base.speaker, { ...base.speaker, here: false }])
      for (const pieces of [[], base.pieces.slice(0, 1), base.pieces])
        for (const s of SEASONS) {
          const t = turning(view({ speaker, pieces }), s);
          for (const x of [t.head, t.on, ...t.text]) {
            expect(x).toMatch(/^[A-Z0-9]/);
            expect(x).not.toMatch(/undefined|NaN|!|\{/);
          }
          for (const x of t.text) expect(x).toMatch(/\.$/);
        }
  });

  it('knows where a game stands', () => {
    expect(standing(view({ year: 3, season: 'summer', week: 3 }))).toBe('Third summer, week 4 of 12');
    expect(standing(view({ year: 1, season: 'winter', evening: 6 }))).toBe('First winter');
  });
});
