/**
 * Invented objects for looking at the renderer: a few hand-made signs scattered in lines like writing. Not part of the
 * world: nothing here ever reaches a player.
 */
import { clamp, dcos, dsin, Rng, TAU } from '../../kernel/index.ts';
import { PICT_NAMES, pictogram } from '../../script/pictograms.ts';
import { styleFor } from '../../script/style.ts';
import type { Glyph, Stroke, Tool } from '../../script/types.ts';
import { SignList } from '../../script/wear.ts';
import type { Support } from '../../text/types.ts';
import { USUAL } from './body.ts';
import type { Fabric, Mark, ObjectSpec, Rule, Scar } from './types.ts';

const line = (...pts: number[]): Stroke => ({ pts, curve: false });
const bow = (...pts: number[]): Stroke => ({ pts, curve: true });
const loop = (...pts: number[]): Stroke => ({ pts, curve: true, closed: true });
const dot = (x: number, y: number, r: number): Stroke => ({ pts: [x, y], curve: false, dot: r });

/** Wedge signs: `h x y length`, `v x y length`, `d` falling, `u` rising, `w x y` a corner wedge. */
function wedges(width: number, code: string): Glyph {
  const strokes = code.split(',').map((part): Stroke => {
    const [kind, a, b, c] = part.trim().split(' ');
    const x = Number(a);
    const y = Number(b);
    const l = Number(c);
    switch (kind) {
      case 'h':
        return line(x, y, x + l, y);
      case 'v':
        return line(x, y, x, y + l);
      case 'd':
        return line(x, y, x + l * 0.72, y + l * 0.69);
      case 'u':
        return line(x, y, x + l * 0.76, y - l * 0.65);
      default:
        return dot(x, y, 0.12);
    }
  });
  return { width, strokes };
}

export const WEDGE_SIGNS: Glyph[] = [
  wedges(1.05, 'h 0 .5 1, v .5 0 1, d .2 .2 .7, u .22 .84 .7'),
  wedges(0.85, 'v .15 0 1, v .55 0 .5, v .55 .5 .5'),
  wedges(1.3, 'h 0 .15 1, h 0 .5 1, h 0 .85 1, v 1.1 0 1'),
  wedges(1.0, 'h 0 .3 .9, h 0 .7 .9, v .62 0 1'),
  wedges(0.7, 'w .15 .5, v .5 0 1'),
  wedges(1.25, 'v .1 .05 .9, h .15 .2 .9, h .15 .5 .9, h .15 .8 .9, v 1.1 .05 .9'),
  wedges(1.1, 'w .15 .3, w .15 .72, h .3 .5 .75, v .75 .05 .9'),
  wedges(0.95, 'd 0 .1 .8, u 0 .9 .8, v .8 0 1'),
  wedges(1.4, 'h 0 .5 .7, v .3 .1 .8, v .7 .1 .8, h .7 .25 .6, h .7 .75 .6, v 1.25 0 1'),
  wedges(0.6, 'v .12 0 1, v .45 0 1'),
  wedges(1.2, 'h 0 .2 1.1, v .25 .25 .7, v .6 .25 .7, v .95 .25 .7, h .05 .92 1.05'),
  wedges(1.0, 'h 0 .5 .95, d .1 .1 .5, d .45 .1 .5'),
  wedges(1.15, 'u 0 .55 .55, d 0 .5 .6, v .55 0 1, h .55 .3 .55, h .55 .7 .55'),
  wedges(0.9, 'w .12 .2, w .12 .5, w .12 .8, v .5 0 1, v .78 0 1'),
  wedges(1.5, 'h 0 .1 1.4, h 0 .9 1.4, v .1 .1 .8, v 1.35 .05 .95, h .4 .37 .6, h .4 .64 .6, v .72 .2 .6'),
  wedges(0.8, 'h 0 .35 .75, h 0 .65 .75'),
  wedges(1.05, 'v .1 0 1, d .2 .1 .55, d .2 .5 .55, v .8 0 1'),
  wedges(0.75, 'h 0 .15 .7, v .3 .1 .9'),
  wedges(1.25, 'd 0 0 .6, u 0 .95 .6, d .4 0 .6, u .4 .95 .6, v 1.05 0 1'),
  wedges(1.0, 'h 0 .5 .9, v .2 .05 .45, v .5 .05 .45, v .8 .05 .45, v .5 .55 .45'),
  wedges(0.55, 'w .15 .3, w .15 .7, w .42 .5'),
  wedges(1.35, 'v .1 0 1, h .2 .12 .75, h .2 .38 .75, h .2 .62 .75, h .2 .88 .75, v 1.0 0 1, w 1.22 .5'),
  wedges(0.95, 'u .05 .7 .8, h 0 .3 .85, v .7 .1 .85'),
  wedges(1.1, 'h 0 .25 1, h 0 .75 1, d .3 .2 .7, u .3 .85 .7'),
];

/** Tallies: small verticals for ones, corner wedges for tens. */
const WEDGE_NUMBERS: Glyph[] = [1, 2, 3, 4, 5, 6, 8].map((n) => {
  const rows = n > 3 ? 2 : 1;
  const per = Math.ceil(n / rows);
  const strokes: Stroke[] = [];
  for (let k = 0; k < n; k++) {
    const r = Math.floor(k / per);
    strokes.push(line(0.14 + (k % per) * 0.27, r * 0.5 + 0.02, 0.14 + (k % per) * 0.27, r * 0.5 + (rows === 1 ? 0.9 : 0.46)));
  }
  return { width: per * 0.27 + 0.05, strokes };
});

export const LINE_SIGNS: Glyph[] = [
  { width: 0.7, strokes: [line(0.35, 0, 0.35, 1), line(0.05, 0.3, 0.65, 0.3), line(0.12, 0.62, 0.58, 0.62)] },
  { width: 0.8, strokes: [line(0.08, 1, 0.4, 0, 0.72, 1), line(0.2, 0.62, 0.6, 0.62)] },
  { width: 0.8, strokes: [loop(0.4, 0.06, 0.74, 0.36, 0.4, 0.68, 0.06, 0.36), line(0.4, 0.68, 0.4, 1)] },
  { width: 0.75, strokes: [line(0.1, 0, 0.1, 1), bow(0.1, 0.05, 0.62, 0.12, 0.62, 0.42, 0.1, 0.5)] },
  { width: 0.9, strokes: [line(0.05, 0.15, 0.05, 0.95), line(0.05, 0.15, 0.45, 0.55, 0.85, 0.15), line(0.85, 0.15, 0.85, 0.95)] },
  { width: 0.8, strokes: [line(0.06, 0.06, 0.74, 0.94), line(0.74, 0.06, 0.06, 0.94)] },
  { width: 0.65, strokes: [line(0.55, 0.02, 0.1, 0.32, 0.55, 0.62, 0.1, 0.98)] },
  { width: 0.8, strokes: [bow(0.06, 0.3, 0.2, 0.04, 0.4, 0.3, 0.6, 0.04, 0.74, 0.3), line(0.4, 0.3, 0.4, 1)] },
  { width: 0.85, strokes: [loop(0.42, 0.08, 0.78, 0.5, 0.42, 0.92, 0.07, 0.5), dot(0.42, 0.5, 0.07)] },
  { width: 0.7, strokes: [line(0.12, 0, 0.12, 1), line(0.12, 0.18, 0.62, 0.05), line(0.12, 0.46, 0.62, 0.33), line(0.12, 0.74, 0.62, 0.61)] },
  { width: 0.8, strokes: [line(0.05, 0.1, 0.75, 0.1), line(0.4, 0.1, 0.4, 1), line(0.15, 1, 0.65, 1)] },
  { width: 0.75, strokes: [bow(0.65, 0.12, 0.3, 0.05, 0.1, 0.5, 0.3, 0.95, 0.65, 0.86)] },
  { width: 0.8, strokes: [line(0.1, 0, 0.1, 1), line(0.7, 0, 0.7, 1), line(0.1, 0.5, 0.7, 0.5)] },
  { width: 0.6, strokes: [line(0.1, 0.02, 0.1, 0.98, 0.52, 0.98)] },
  { width: 0.85, strokes: [line(0.42, 0, 0.42, 1), bow(0.06, 0.25, 0.1, 0.62, 0.42, 0.7, 0.74, 0.62, 0.8, 0.25)] },
  { width: 0.9, strokes: [line(0.05, 0.9, 0.3, 0.1, 0.45, 0.65, 0.6, 0.1, 0.85, 0.9)] },
  { width: 0.7, strokes: [line(0.1, 0.02, 0.6, 0.02, 0.1, 0.98, 0.6, 0.98)] },
  { width: 0.75, strokes: [loop(0.38, 0.05, 0.66, 0.28, 0.38, 0.5, 0.1, 0.28), line(0.38, 0.5, 0.1, 1), line(0.38, 0.5, 0.66, 1)] },
  { width: 0.8, strokes: [line(0.4, 0, 0.08, 0.5, 0.4, 1, 0.72, 0.5, 0.4, 0), line(0.08, 0.5, 0.72, 0.5)] },
  { width: 0.5, strokes: [line(0.25, 0.02, 0.25, 0.98), line(0.05, 0.5, 0.45, 0.5)] },
  { width: 0.75, strokes: [bow(0.1, 0.05, 0.1, 0.7, 0.38, 0.96, 0.66, 0.7, 0.66, 0.05)] },
  { width: 0.8, strokes: [line(0.08, 0.02, 0.4, 0.45, 0.72, 0.02), line(0.4, 0.45, 0.4, 1)] },
];

/**
 * A small script of its own: pictures taken up at random and written with one tool for `age` years. Takes about a third of
 * a second for a thousand years.
 */
export function signsOf(seed: string, tool: Tool, age: number, count = 32): Glyph[] {
  const rng = Rng.of('sample signs', seed, tool);
  const list = new SignList({ tool, style: styleFor(tool, rng.fork('style')), year: 0 }, rng.fork('signs'));
  const names = rng.fork('names').shuffle([...PICT_NAMES]).slice(0, count);
  names.forEach((name, id) => list.add(id, pictogram(name)!.glyph, 0, 1 / (1 + id)));
  return names.map((_, id) => list.glyph(id, age));
}

/** An outline like that of a broken piece: `sides` corners around the middle, kept inside the box. */
export function shard(rng: Rng, sides: number, spreadOut = 0.16): number[] {
  const out: number[] = [];
  const turn = rng.float();
  for (let k = 0; k < sides; k++) {
    const a = ((k + turn + rng.range(-0.28, 0.28)) / sides) * TAU;
    const c = dcos(a);
    const s = dsin(a);
    const m = Math.max(Math.abs(c), Math.abs(s));
    const r = (0.5 / (0.35 * m + 0.65)) * (1 - rng.float() * spreadOut * 2);
    out.push(clamp(0.5 + c * r, 0.015, 0.985), clamp(0.5 + s * r, 0.015, 0.985));
  }
  return out;
}

const WHOLE = [0, 0, 1, 0, 1, 1, 0, 1];

interface Field {
  /** Margins of the written area as shares of the width and height. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Line spacing and gap between signs, as shares of the sign size. */
  leading: number;
  gap: number;
  ruled: number;
}

const FIELDS: Partial<Record<Support, Partial<Field>>> = {
  tablet: { left: 0.085, right: 0.05, top: 0.055, bottom: 0.07, leading: 1.2, gap: 0.05, ruled: 0.16 },
  cylinder: { left: 0.06, right: 0.05, top: 0.14, bottom: 0.14, leading: 1.18, gap: 0.05, ruled: 0.12 },
  potsherd: { left: 0.17, right: 0.17, top: 0.18, bottom: 0.2, leading: 1.45, gap: 0.22 },
  vessel: { left: 0.24, right: 0.24, top: 0.4, bottom: 0.42, leading: 1.4, gap: 0.2 },
  stela: { left: 0.09, right: 0.09, top: 0.2, bottom: 0.12, leading: 1.3, gap: 0.2, ruled: 0.7 },
  wall: { left: 0.08, right: 0.08, top: 0.13, bottom: 0.12, leading: 1.35, gap: 0.22 },
  rock: { left: 0.2, right: 0.18, top: 0.22, bottom: 0.2, leading: 1.4, gap: 0.24 },
  statue: { left: 0.27, right: 0.27, top: 0.14, bottom: 0.14, leading: 1.28, gap: 0.18, ruled: 0.5 },
  seal: { left: 0.17, right: 0.14, top: 0.16, bottom: 0.14, leading: 1.25, gap: 0.16 },
  bronze: { left: 0.09, right: 0.09, top: 0.12, bottom: 0.12, leading: 1.35, gap: 0.2 },
  lead: { left: 0.07, right: 0.07, top: 0.09, bottom: 0.1, leading: 1.4, gap: 0.18 },
  bone: { left: 0.3, right: 0.12, top: 0.24, bottom: 0.24, leading: 1.4, gap: 0.2 },
  wood: { left: 0.06, right: 0.06, top: 0.16, bottom: 0.14, leading: 1.45, gap: 0.2 },
  papyrus: { left: 0.09, right: 0.08, top: 0.1, bottom: 0.1, leading: 1.6, gap: 0.16 },
  skin: { left: 0.1, right: 0.1, top: 0.11, bottom: 0.11, leading: 1.6, gap: 0.16 },
  leaf: { left: 0.035, right: 0.035, top: 0.14, bottom: 0.1, leading: 1.45, gap: 0.2 },
};

export interface SampleOptions {
  support?: Support;
  wear?: number;
  /** Break a piece off. */
  broken?: boolean;
  scars?: Scar[];
  tool?: Tool;
  /** Signs to write with, the common ones first. By default a few made by hand. */
  signs?: Glyph[];
  fabric?: Fabric;
}

export function sampleSpec(seed: string, options: SampleOptions = {}): ObjectSpec {
  const support = options.support ?? 'tablet';
  const usual = USUAL[support];
  const rng = Rng.of('sample', seed, support);
  const size = rng.fork('size');
  const k = size.range(0.9, 1.1);
  const width = usual.width * k * size.range(0.95, 1.05);
  const height = usual.height * k * size.range(0.95, 1.05);
  const tool = options.tool ?? usual.tool;
  const text = rng.fork('text');
  const own = options.signs;
  const signs = own ?? (tool === 'reed-clay' ? WEDGE_SIGNS : LINE_SIGNS);
  const marks: Mark[] = [];
  const rules: Rule[] = [];

  if (support === 'coin') {
    const count = 15;
    const radius = Math.min(width, height) * 0.36;
    for (let q = 0; q < count; q++) {
      const a = ((q + 0.5) / count) * TAU * 0.92 + 0.12 * TAU + Math.PI / 2;
      const glyph = text.pick(signs);
      marks.push({
        glyph,
        size: usual.sign * 0.94,
        x: width / 2 + radius * dcos(a) - (glyph.width * usual.sign * 0.94) / 2,
        y: height / 2 + radius * dsin(a) - (usual.sign * 0.94) / 2,
        angle: (a * 360) / TAU + 90,
        tool,
        depth: usual.depth,
      });
    }
    const big = text.pick(signs);
    marks.push({ glyph: big, size: 8.4, x: width / 2 - big.width * 4.2, y: height / 2 - 4.2, angle: 0, tool, depth: usual.depth * 1.6 });
  } else if (support === 'ring') {
    const chosen = [text.pick(signs), text.pick(signs), text.pick(signs)];
    let x = width / 2 - (chosen.reduce((s, g) => s + g.width, 0) * usual.sign) / 2 - usual.sign * 0.16;
    for (const glyph of chosen) {
      marks.push({ glyph, x, y: height / 2 - usual.sign / 2, size: usual.sign, angle: 0, tool, depth: usual.depth });
      x += glyph.width * usual.sign + usual.sign * 0.16;
    }
  } else {
    const F: Field = { left: 0.08, right: 0.08, top: 0.1, bottom: 0.1, leading: 1.3, gap: 0.12, ruled: 0, ...FIELDS[support] };
    const S = usual.sign * k;
    const x0 = width * F.left;
    const x1 = width * (1 - F.right);
    const step = S * F.leading;
    const lines = Math.max(1, Math.floor((height * (1 - F.top - F.bottom) + step - S) / step));
    for (let l = 0; l < lines; l++) {
      const y = height * F.top + l * step;
      if (F.ruled && l > 0) rules.push({ x0: width * 0.03, y0: y - (step - S) / 2, x1: width * 0.97, y1: y - (step - S) / 2, depth: F.ruled });
      let x = x0 + text.range(0, S * 0.2);
      const stop = l === lines - 1 ? x0 + (x1 - x0) * text.range(0.35, 0.8) : x1 - text.range(0, (x1 - x0) * 0.12);
      for (;;) {
        const glyph = !own && tool === 'reed-clay' && text.chance(0.12) ? text.pick(WEDGE_NUMBERS) : text.pick(signs);
        const size = S * text.range(0.92, 1.04);
        if (x + glyph.width * size > stop) break;
        marks.push({ glyph, x, y: y + text.range(-0.03, 0.03) * S, size, angle: text.gauss(0, 1.1), tool, depth: usual.depth * k * text.range(0.85, 1.12) });
        x += (glyph.width + F.gap + (text.chance(0.25) ? 0.16 : 0)) * S;
      }
    }
  }
  const cut = rng.fork('outline');
  const broken = options.broken ?? (support === 'potsherd' || support === 'rock');
  const outline = !broken ? WHOLE : support === 'potsherd' || support === 'rock' ? shard(cut, 9) : corner(cut);
  return { support, seed: `${seed}/${support}`, width, height, outline, marks, wear: options.wear ?? 0.15, scars: options.scars ?? [], rules, ...(options.fabric ? { fabric: options.fabric } : {}) };
}

/** A whole object that has lost one corner and part of a side. */
function corner(rng: Rng): number[] {
  const a = rng.range(0.35, 0.7);
  const b = rng.range(0.3, 0.6);
  return [0, 0, 1, 0, 1, b, 0.86, b + 0.1, 0.74, b + 0.22, a + 0.05, 0.82, a, 1, 0, 1];
}
