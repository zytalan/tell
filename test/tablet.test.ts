import { describe, expect, it } from 'vitest';

import { between, fit, lampAt, placeOf, project, restrain, turn, unproject, unprojectOnto, withFoot, zoomAbout, type Eye, type Stage } from '../src/view/tablet/camera.ts';
import { area2, contours, simplify } from '../src/view/tablet/contour.ts';
import { handCopy, legibility } from '../src/view/tablet/copy.ts';
import { roundLength } from '../src/view/tablet/overlay.ts';
import { makeRelief } from '../src/view/tablet/relief.ts';
import { sampleSpec, type SampleOptions } from '../src/view/tablet/sample.ts';
import { plateOf, render } from '../src/view/tablet/software.ts';
import type { ObjectSpec, Relief } from '../src/view/tablet/types.ts';
import { buffersOf, finish, Workshop } from '../src/view/tablet/workshop.ts';

const SMALL = { max: 420 };
const relief = (spec: ObjectSpec): Relief => makeRelief(spec, SMALL);
const sample = (options: SampleOptions, seed = 'test'): ObjectSpec => sampleSpec(seed, options);

const FIELDS = ['height', 'mask', 'albedo', 'roughness', 'ink', 'metal', 'sky'] as const;
const same = (a: Relief, b: Relief): boolean => FIELDS.every((f) => a[f].length === b[f].length && (a[f] as Uint8Array).every((v, i) => v === b[f][i]));

/** Brightness of a photograph taken straight from above at one pixel per pixel of the relief. */
function photograph(r: Relief, azimuth: number, elevation: number, mode: 'photo' | 'infrared' = 'photo'): Float32Array {
  const mm = r.mmPerPixel;
  const { data } = render(plateOf(r), { width: r.w, height: r.h, azimuth, elevation, mode, scale: mm, centre: [r.x0 + (r.w * mm) / 2, r.y0 + (r.h * mm) / 2] });
  const out = new Float32Array(r.w * r.h);
  for (let i = 0; i < out.length; i++) out[i] = 0.3 * data[i * 4]! + 0.59 * data[i * 4 + 1]! + 0.11 * data[i * 4 + 2]!;
  return out;
}

type Seen = { signal: number; noise: number };

/** The object with its writing and without. */
const pairs = new WeakMap<ObjectSpec, [Relief, Relief]>();

/**
 * How much the writing (or that part of it) changes the picture where it stands, against the brightness of the bare surface;
 * and how uneven that surface is without any writing.
 */
function visibility(spec: ObjectSpec, azimuth: number, elevation: number, mode: 'photo' | 'infrared' = 'photo', marks = spec.marks): Seen {
  const [r, bare] = pairs.get(spec) ?? [relief(spec), relief({ ...spec, marks: [] })];
  pairs.set(spec, [r, bare]);
  const a = photograph(r, azimuth, elevation, mode);
  const b = photograph(bare, azimuth, elevation, mode);
  const mm = r.mmPerPixel;
  let sum = 0;
  let count = 0;
  let one = 0;
  let two = 0;
  for (const m of marks) {
    const x1 = m.x + m.glyph.width * m.size;
    for (let y = m.y; y < m.y + m.size; y += mm)
      for (let x = m.x; x < x1; x += mm) {
        const i = Math.floor((y - r.y0) / mm) * r.w + Math.floor((x - r.x0) / mm);
        if (!(r.mask[i]! > 250)) continue;
        const d = (a[i]! - b[i]!) / (b[i]! + 8);
        sum += d * d;
        one += b[i]!;
        two += b[i]! * b[i]!;
        count++;
      }
  }
  const mean = one / count;
  return { signal: Math.sqrt(sum / count), noise: Math.sqrt(two / count - mean * mean) / mean };
}

function inside(outline: readonly number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 2; i < outline.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [outline[i]!, outline[i + 1]!, outline[j]!, outline[j + 1]!];
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) hit = !hit;
  }
  return hit;
}

/** Tags closed in order, attributes quoted, no number gone wrong. Returns the names of the elements. */
function parse(svg: string): string[] {
  const open: string[] = [];
  const names: string[] = [];
  const tag = /<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"<&]*")*)\s*(\/?)>|<|&(?!amp;|lt;|gt;|quot;|#\d+;)/g;
  for (const [whole, close, name, , alone] of svg.matchAll(tag)) {
    if (!name) throw new Error(`stray ${whole}`);
    if (close) {
      const last = open.pop();
      if (last !== name) throw new Error(`</${name}> closes <${last}>`);
    } else {
      names.push(name);
      if (!alone) open.push(name);
    }
  }
  if (open.length) throw new Error(`never closed: ${open.join(' ')}`);
  if (/NaN|undefined|Infinity|e-\d/.test(svg)) throw new Error('a number has gone wrong');
  return names;
}

describe('the relief', () => {
  it('is the same every time, and another one for another object', () => {
    for (const support of ['tablet', 'potsherd', 'bronze'] as const) {
      const spec = sample({ support, wear: 0.5 });
      expect(same(relief(spec), relief(structuredClone(spec)))).toBe(true);
    }
    const spec = sample({ support: 'tablet' });
    expect(same(relief(spec), relief({ ...spec, seed: 'another' }))).toBe(false);
  });

  it('keeps to the outline of the piece', () => {
    for (const [support, broken] of [['tablet', true], ['potsherd', true], ['stela', true], ['lead', false]] as const) {
      const spec = sample({ support, broken, wear: 0.3 });
      const r = relief(spec);
      const mm = r.mmPerPixel;
      // Teeth, chips and worn edges may move the rim by so much, and a slanting break may stick out below the face.
      const far = (x: number, y: number, want: boolean): boolean => {
        const slack = Math.min(spec.width, spec.height) * (want ? 0.06 : 0.17);
        return [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].every(([dx, dy]) => inside(spec.outline, (x + dx! * slack) / spec.width, (y + dy! * slack) / spec.height) === want);
      };
      let wrong = 0;
      let checked = 0;
      let area = 0;
      for (let j = 0; j < r.h; j++)
        for (let i = 0; i < r.w; i++) {
          area += r.mask[j * r.w + i]! / 255;
          if (i % 5 || j % 5) continue;
          const x = r.x0 + (i + 0.5) * mm;
          const y = r.y0 + (j + 0.5) * mm;
          const within = inside(spec.outline, x / spec.width, y / spec.height);
          // Supports have rounded corners and arched tops; there the outline is only the box around them.
          if (within && !(Math.abs(x / spec.width - 0.5) < 0.32 && Math.abs(y / spec.height - 0.5) < 0.32)) continue;
          if (!far(x, y, within)) continue;
          checked++;
          if (r.mask[j * r.w + i]! > 127 !== within) wrong++;
        }
      let polygon = 0;
      for (let i = 0, j = spec.outline.length - 2; i < spec.outline.length; j = i, i += 2) polygon += spec.outline[j]! * spec.outline[i + 1]! - spec.outline[i]! * spec.outline[j + 1]!;
      const share = (area * mm * mm) / ((Math.abs(polygon) / 2) * spec.width * spec.height);
      expect(checked, support).toBeGreaterThan(200);
      expect(wrong / checked, support).toBeLessThan(0.006);
      expect(share, support).toBeGreaterThan(0.86);
      expect(share, support).toBeLessThan(1.1);
    }
  });

  it('gives two pieces of one object faces that fit along the break', () => {
    const whole = sample({ support: 'tablet', broken: false, wear: 0.2 });
    const cut = [0.48, 0, 0.56, 0.3, 0.45, 0.62, 0.52, 1];
    const left = { ...whole, outline: [0, 0, ...cut, 0, 1] };
    const right = { ...whole, outline: [1, 1, 0.52, 1, 0.45, 0.62, 0.56, 0.3, 0.48, 0, 1, 0] };
    const [a, b, all] = [left, right, whole].map((s) => makeRelief(s, { max: 500 })) as [Relief, Relief, Relief];
    const height = (r: Relief, x: number, y: number): number => {
      const i = Math.floor((x - r.x0) / r.mmPerPixel);
      const j = Math.floor((y - r.y0) / r.mmPerPixel);
      return i >= 0 && j >= 0 && i < r.w && j < r.h && r.mask[j * r.w + i]! > 127 ? r.height[j * r.w + i]! : -Infinity;
    };
    let wrong = 0;
    let twice = 0;
    let count = 0;
    for (let y = whole.height * 0.1; y < whole.height * 0.9; y += 0.4)
      for (let x = whole.width * 0.35; x < whole.width * 0.65; x += 0.4) {
        const [here, there, once] = [height(a, x, y), height(b, x, y), height(all, x, y)];
        // The break slants, so one piece reaches under the other, but the written face is on one of them only.
        if (Math.abs(Math.max(here, there) - once) > 0.3) wrong++;
        if (Math.min(here, there) > once - 0.15) twice++;
        count++;
      }
    expect(wrong / count).toBeLessThan(0.015);
    expect(twice / count).toBeLessThan(0.02);
  });
});

describe('light and wear', () => {
  it('shows worn signs in raking light that full light swallows', { timeout: 20000 }, () => {
    for (const [support, wear] of [['tablet', 0.55], ['stela', 0.6], ['lead', 0.4], ['wood', 0.5]] as const) {
      const spec = sample({ support, wear });
      const frontal = visibility(spec, 0, 90).signal;
      const raking = visibility(spec, 300, 14).signal;
      expect(raking, support).toBeGreaterThan(0.08);
      expect(raking / frontal, support).toBeGreaterThan(2.5);
    }
  });

  it('loses the signs little by little', () => {
    for (const support of ['tablet', 'stela'] as const) {
      const clear = [0, 0.35, 0.65, 0.95].map((wear) => {
        const spec = sample({ support, wear });
        const all = legibility(spec, relief(spec));
        expect(all).toHaveLength(spec.marks.length);
        for (const m of all) expect(m.clear + m.doubtful + m.lost).toBeCloseTo(1, 5);
        return all.reduce((sum, m) => sum + m.clear, 0) / all.length;
      });
      expect(clear[0], support).toBeGreaterThan(0.85);
      for (let k = 1; k < clear.length; k++) expect(clear[k]!, support).toBeLessThan(clear[k - 1]! + 0.02);
      expect(clear[3], support).toBeLessThan(0.4);
    }
  });

  it('damages what a scar touches and nothing else', () => {
    const spec = sample({ support: 'stela', wear: 0.1 });
    const struck = { ...spec, scars: [{ x: 0.5, y: 0.5, r: 0.2, severity: 1, cause: 'chisel' as const }] };
    const before = legibility(spec, relief(spec));
    const after = legibility(struck, relief(struck));
    const near: number[] = [];
    const far: number[] = [];
    spec.marks.forEach((m, k) => {
      const dx = m.x + (m.glyph.width * m.size) / 2 - spec.width / 2;
      const dy = m.y + m.size / 2 - spec.height / 2;
      const d = Math.sqrt(dx * dx + dy * dy) / Math.min(spec.width, spec.height);
      if (d < 0.1) near.push(before[k]!.clear - after[k]!.clear);
      if (d > 0.33) far.push(Math.abs(before[k]!.clear - after[k]!.clear));
    });
    const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;
    expect(mean(near)).toBeGreaterThan(0.3);
    expect(mean(far)).toBeLessThan(0.03);
  });

  it('brings back in infrared the ink that soot has swallowed', () => {
    const spec = sample({ support: 'potsherd', tool: 'brush', wear: 0.3, scars: [{ x: 0.55, y: 0.4, r: 0.3, severity: 0.9, cause: 'burn' }] });
    const burnt = spec.marks.filter((m) => Math.abs(m.x + m.size * 0.4 - spec.width * 0.55) < spec.width * 0.15 && Math.abs(m.y + m.size / 2 - spec.height * 0.4) < spec.height * 0.15);
    expect(burnt.length).toBeGreaterThan(2);
    const [seen, found] = (['photo', 'infrared'] as const).map((mode) => visibility(spec, 330, 60, mode, burnt)) as [Seen, Seen];
    expect(found.signal).toBeGreaterThan(seen.signal);
    expect(found.signal / found.noise).toBeGreaterThan((seen.signal / seen.noise) * 2);
  });

  it('gives the same picture in one go and in bands', () => {
    const plate = plateOf(relief(sample({ support: 'seal', wear: 0.3 })));
    const shot = { width: 90, height: 70, azimuth: 300, elevation: 20 };
    const whole = render(plate, shot).data;
    const bands = [[0, 23], [23, 24], [24, 70]].flatMap(([a, b]) => [...render(plate, shot, a, b).data]);
    expect(bands).toEqual([...whole]);
    expect(whole.some((v, i) => i % 4 < 3 && v > 60)).toBe(true);
  });
});

describe('the hand copy', () => {
  it('is a sound drawing that names every sign still there', () => {
    for (const [support, tool] of [['tablet', 'reed-clay'], ['stela', 'chisel'], ['potsherd', 'brush'], ['papyrus', 'pen']] as const) {
      const spec = sample({ support, tool, wear: 0.4, broken: support !== 'papyrus' });
      const r = relief(spec);
      const svg = handCopy(spec, { relief: r, scale: true });
      const names = parse(svg);
      expect(names[0]).toBe('svg');
      expect(svg).toMatch(/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
      const box = /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number);
      expect(box).toHaveLength(4);
      expect(box[2]).toBeGreaterThan(r.w * r.mmPerPixel * 0.9);
      const drawn = new Set([...svg.matchAll(/data-mark="(\d+)"/g)].map((m) => Number(m[1])));
      for (const { mark, clear } of legibility(spec, r)) if (clear > 0.5) expect(drawn.has(mark), `${support} ${mark}`).toBe(true);
      expect(svg.length).toBeLessThan(400_000);
      expect(handCopy(spec, { relief: r, scale: true })).toBe(svg);
      expect(parse(`<svg>${handCopy(spec, { relief: r, bare: true })}</svg>`)[1]).toBe('g');
    }
  });

  it('is measured from the object, not copied from the text', () => {
    const spec = sample({ support: 'tablet', wear: 0.1, broken: false });
    // The same text on a tablet whose skin is gone, and on a piece that has lost its right half.
    const ruined = relief({ ...spec, wear: 1 });
    const half = { ...spec, outline: [0, 0, 0.5, 0, 0.5, 1, 0, 1] };
    const clear = (r: Relief): number => legibility(spec, r).reduce((s, m) => s + m.clear, 0) / spec.marks.length;
    expect(clear(relief(spec))).toBeGreaterThan(0.85);
    expect(clear(ruined)).toBeLessThan(0.35);
    const there = legibility(half, relief(half));
    const beyond = spec.marks.flatMap((m, k) => (m.x > spec.width * 0.56 ? [there[k]!] : []));
    expect(beyond.length).toBeGreaterThan(10);
    // Not even where the break reaches out under the lost half and is rough enough to look like anything.
    expect(beyond.reduce((most, m) => Math.max(most, m.clear), 0)).toBeLessThan(0.05);
  });
});

describe('outlines', () => {
  it('go round what is high, leaving holes', () => {
    const w = 40;
    const h = 30;
    const field = new Float32Array(w * h);
    let area = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const d = Math.sqrt((i - 20) ** 2 + (j - 15) ** 2);
        field[j * w + i] = d < 11 && d > 4 ? 1 : 0;
        area += field[j * w + i]!;
      }
    const loops = contours(field, w, h, 0.5);
    expect(loops).toHaveLength(2);
    const areas = loops.map(area2);
    expect(areas.filter((a) => a < 0)).toHaveLength(1);
    expect(Math.abs(Math.abs(areas[0]! + areas[1]!) / 2 - area)).toBeLessThan(area * 0.03);
    const round = loops.find((l) => area2(l) < 0)!;
    const simple = simplify(round, 0.4);
    expect(simple.length).toBeLessThan(round.length / 2);
    expect(Math.abs(area2(simple) / area2(round))).toBeGreaterThan(0.95);
  });
});

describe('the view', () => {
  const stage: Stage = { width: 800, height: 600, level: 7 };
  const eye: Eye = { x: 60, y: 45, scale: 0.21, pitch: 17, yaw: -24 };

  it('finds the way back from the picture to the object', () => {
    for (const [x, y, z] of [[60, 45, 7], [10, 80, 3], [95, 12, 9]] as const) {
      const [px, py] = project(eye, stage, x, y, z);
      const [bx, by] = unproject(eye, stage, px, py, z);
      expect(bx).toBeCloseTo(x, 6);
      expect(by).toBeCloseTo(y, 6);
      const hill = (u: number, v: number): number => 6 + u * 0.02 + v * 0.01;
      const seen = project(eye, stage, x, y, hill(x, y));
      const [hx, hy] = unprojectOnto(eye, stage, ...seen, hill);
      expect(hx).toBeCloseTo(x, 1);
      expect(hy).toBeCloseTo(y, 1);
    }
    const m = turn(eye);
    for (const [a, b] of [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]] as const) {
      const dot = m[a * 3]! * m[b * 3]! + m[a * 3 + 1]! * m[b * 3 + 1]! + m[a * 3 + 2]! * m[b * 3 + 2]!;
      expect(dot).toBeCloseTo(a === b ? 1 : 0, 9);
    }
  });

  it('comes closer to what is under the pointer', () => {
    const before = unproject(eye, stage, 610, 130, stage.level);
    const closer = zoomAbout(eye, stage, 610, 130, 0.5);
    const after = unproject(closer, stage, 610, 130, stage.level);
    expect(closer.scale).toBeCloseTo(eye.scale / 2, 9);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
  });

  it('stays with the object', () => {
    const whole = { x: 0, y: 0, w: 120, h: 90 };
    const home = fit(whole, stage.width, stage.height);
    expect(restrain(home, whole, stage, 0.01)).toEqual(home);
    const lost = restrain({ x: 900, y: -900, scale: 9, pitch: 80, yaw: 80 }, whole, stage, 0.01);
    expect(Math.sqrt(lost.pitch ** 2 + lost.yaw ** 2)).toBeCloseTo(40, 6);
    expect([lost.x, lost.y]).toEqual([60, 45]);
    const close = restrain({ x: 900, y: -900, scale: 0, pitch: 0, yaw: 0 }, whole, stage, 0.01);
    expect(close.scale).toBe(0.01);
    expect(close.x).toBeLessThan(150);
    expect(close.y).toBeGreaterThan(-30);
    const footed = fit(withFoot(whole, 800, 600, 40), 800, 600);
    const [, lower] = project(footed, stage, 60, 90, stage.level);
    expect(600 - lower).toBeGreaterThan(40);
    expect(between(home, close, 0)).toBe(home);
    expect(between(home, close, 1)).toBe(close);
  });

  it('puts the lamp where it is asked for', () => {
    for (const [azimuth, elevation] of [[300, 12], [45, 60], [180, 30]] as const) {
      const lamp = lampAt(placeOf(azimuth, elevation));
      expect(lamp.azimuth).toBeCloseTo(azimuth, 4);
      expect(lamp.elevation).toBeCloseTo(elevation, 4);
    }
    expect(lampAt(placeOf(0, 90)).elevation).toBeCloseTo(90, 3);
  });

  it('measures in round lengths', () => {
    expect([0.7, 3.4, 9.9, 23, 480, 2600].map(roundLength)).toEqual([0.5, 2, 5, 20, 200, 2000]);
  });
});

describe('the workshop', () => {
  it('makes plates that can be handed to another thread', async () => {
    const spec = sample({ support: 'bone', wear: 0.3 });
    const plate = finish(spec, 200);
    const shot = { width: 60, height: 60, azimuth: 300, elevation: 20 };
    const before = render(plate, shot).data;
    const buffers = buffersOf(plate);
    expect(new Set(buffers).size).toBe(buffers.length);
    const moved = structuredClone(plate, { transfer: buffers });
    expect(plate.relief.height.length).toBe(0);
    expect([...render(moved, shot).data]).toEqual([...before]);
    // Without workers, as here, it does the work itself.
    const shop = new Workshop();
    const own = await shop.make(spec, 200);
    expect([...render(own, shot).data]).toEqual([...before]);
    shop.dispose();
  });
});
