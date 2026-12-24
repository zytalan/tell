/** From specification to height field. Pure and deterministic; runs in a worker. */
import { clamp01, Rng } from '../../kernel/index.ts';
import { bodyOf, skinOf } from './body.ts';
import { boundsOf, fracture, pieceOf } from './breaks.ts';
import { applyMark, applyRule, type Surface } from './cut.ts';
import { field, seedOf, type Frame } from './field.ts';
import type { Ground } from './ground.ts';
import { paint } from './matter.ts';
import { skyOf } from './sky.ts';
import { behave } from './substance.ts';
import type { ObjectSpec, Relief } from './types.ts';
import { unitOf, wearInk, weather } from './weather.ts';

export interface ReliefOptions {
  /** Longest side of the raster in pixels. */
  max?: number;
  /** Called after each stage, for whoever wants to time them. */
  lap?: (stage: string) => void;
}

export function makeRelief(spec: ObjectSpec, options: ReliefOptions = {}): Relief {
  const lap = options.lap ?? (() => {});
  const body = bodyOf(spec);
  const piece = pieceOf(spec, body);
  const [ax, ay, bx, by] = boundsOf(spec, piece);
  const margin = Math.max(bx - ax, by - ay) * 0.02;
  const wide = bx - ax + 2 * margin;
  const high = by - ay + 2 * margin;
  const mm = Math.max(0.055, Math.max(wide, high) / (options.max ?? 1400));
  const f: Frame = { w: Math.ceil(wide / mm), h: Math.ceil(high / mm), mm, x0: ax - margin, y0: ay - margin };
  const rng = Rng.of('object', spec.seed);

  const { skin, edge } = skinOf(body, f);
  lap('body');

  const surface: Surface = { f, r: field(f), ink: field(f), seed: seedOf(rng, 'cut') };
  (spec.rules ?? []).forEach((r, i) => applyRule(surface, r, true, i));
  spec.marks.forEach((m, i) => applyMark(surface, m, i));
  lap('cut');

  const g: Ground = {
    spec,
    body,
    piece,
    f,
    rng,
    edge,
    r: surface.r,
    tex: field(f),
    wear: field(f),
    bare: field(f),
    core: field(f),
    dirt: field(f),
    crust: field(f),
    fire: field(f),
    first: field(f),
    second: field(f),
    metal: field(f),
    ink: surface.ink,
    cracks: [],
  };
  weather(g);
  lap('weather');
  behave(g, unitOf(spec));
  const written = spec.marks.some((m) => m.tool === 'pen' || m.tool === 'brush' || m.tool === 'leaf-stylus');
  if (written) wearInk(g);
  lap('behave');

  const n = f.w * f.h;
  const height = new Float32Array(n);
  const mask = new Uint8Array(n);
  const ink = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const cover = clamp01(edge[p]! / mm + 0.5);
    mask[p] = cover * 255;
    if (cover === 0) continue;
    height[p] = skin[p]! + g.r[p]! + g.tex[p]!;
  }
  if (!piece.whole) fracture(g, piece, height, mask, unitOf(spec));
  for (let p = 0; p < n; p++) if (mask[p] === 0) height[p] = 0;
  lap('height');
  const { albedo, roughness, metal } = paint(g);
  if (written) for (let p = 0; p < n; p++) ink[p] = 255 * clamp01(g.ink[p]!);
  lap('paint');
  const sky = skyOf(height, mask, f.w, f.h, mm);
  lap('sky');
  return { support: spec.support, fabric: body.fabric, w: f.w, h: f.h, mmPerPixel: mm, x0: f.x0, y0: f.y0, height, mask, albedo, roughness, ink, metal, sky, cracks: g.cracks };
}
