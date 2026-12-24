/**
 * The hand of one scribe. What makes a hand recognisable is not that it shakes but that it errs the same way every time: it
 * leans, it is broad or narrow, its upper halves are too big, its bars climb, its strokes run past each other. Care decides
 * how much of that shows, training how far the shapes have been learned.
 */
import { clamp01, dsin, Rng, TAU } from '../kernel/index.ts';
import { bounds, mapPoints, trimWidth } from './draw.ts';
import type { Glyph, Scribe, Stroke } from './types.ts';

/** Habits of a hand, drawn once from its name. */
interface Habits {
  slant: number;
  wide: number;
  size: number;
  /** Where the middle of a sign ends up: > 0 pushes it down, so that the upper half is large. */
  middle: number;
  /** Rise of level strokes to the right. */
  climb: number;
  /** How far strokes run past their ends, or stop short. */
  past: number;
  /** Waves of its own in both directions. */
  px: number;
  py: number;
  sway: number;
  heavy: number;
}

function habitsOf(name: string): Habits {
  const r = Rng.of('hand', name);
  return {
    slant: r.gauss(0, 0.13), wide: r.gauss(0, 0.12), size: r.gauss(0, 0.05), middle: r.gauss(0, 0.09), climb: r.gauss(0, 0.06),
    past: r.gauss(0.01, 0.035), px: r.float() * TAU, py: r.float() * TAU, sway: r.range(0.5, 1.2), heavy: r.gauss(0, 0.16),
  };
}

/** A name for a shape, so that a hand can have its own way with each sign. */
function shapeKey(g: Glyph): number {
  let h = g.strokes.length;
  for (const s of g.strokes) for (const v of s.pts) h = (Math.imul(h, 31) + Math.round(v * 200)) | 0;
  return h;
}

/**
 * The sign as this scribe makes it. Without `rng` the form he always comes back to; with it one single instance, which strays
 * from that form by a little, or by more when he scrawls.
 */
export function hand(glyph: Glyph, scribe: Scribe, rng?: Rng): Glyph {
  const h = habitsOf(scribe.hand);
  const loose = 1 - clamp01(scribe.care), green = 1 - clamp01(scribe.training);
  // A calligrapher still has a hand; a beginner has little else.
  const own = 0.35 + 0.65 * loose + 0.3 * green;
  const b = bounds(glyph);
  const cx = (b.x0 + b.x1) / 2;
  const way = Rng.of('hand', scribe.hand, shapeKey(glyph));
  const quirk = 0.022 * own + 0.03 * green;
  const shake = rng ? 0.007 + 0.022 * loose + 0.012 * green : 0;
  const wide = 1 + h.wide * own, size = 1 + h.size * own;
  const warped = mapPoints(
    glyph,
    (x, y) => {
      const v = y - 0.5;
      // Bends the scale of heights while top and bottom stay in place.
      const yy = v + h.middle * own * (1 - 4 * v * v);
      const u = (x - cx) * wide;
      return [
        cx + (u - yy * h.slant * own + 0.018 * own * h.sway * dsin(h.px + 5 * y)) * size,
        0.5 + (yy - u * h.climb * own + 0.014 * own * h.sway * dsin(h.py + 5 * x)) * size,
      ];
    },
    glyph.width,
  );
  const strokes = warped.strokes.map((s): Stroke => {
    const pts = s.pts.slice();
    const n = pts.length >> 1;
    // Whole strokes are misplaced more than their points: the hand moves, then the fingers draw.
    const ox = way.gauss(0, quirk) + (rng ? rng.gauss(0, shake) : 0), oy = way.gauss(0, quirk) + (rng ? rng.gauss(0, shake) : 0);
    // Curves are given by many points; they must not turn into saws.
    const fine = (n > 6 ? 0.25 : 0.7) * (s.curve ? 0.7 : 1);
    for (let i = 0; i < n; i++) {
      pts[i * 2] = pts[i * 2]! + ox + (way.gauss(0, quirk) + (rng ? rng.gauss(0, shake) : 0)) * fine;
      pts[i * 2 + 1] = pts[i * 2 + 1]! + oy + (way.gauss(0, quirk) + (rng ? rng.gauss(0, shake) : 0)) * fine;
    }
    if (!s.closed && s.dot === undefined && n >= 2) {
      const past = (h.past + way.gauss(0, 0.015)) * own;
      for (const [e, m] of [[0, 1], [n - 1, n - 2]] as const) {
        const dx = pts[e * 2]! - pts[m * 2]!, dy = pts[e * 2 + 1]! - pts[m * 2 + 1]!;
        const l = Math.sqrt(dx * dx + dy * dy);
        if (l < 0.12) continue;
        pts[e * 2] = pts[e * 2]! + (dx / l) * past;
        pts[e * 2 + 1] = pts[e * 2 + 1]! + (dy / l) * past;
      }
    }
    return { ...s, pts, weight: (s.weight ?? 1) * (1 + h.heavy * own + (rng ? rng.gauss(0, 0.04 * (1 + loose)) : 0)) };
  });
  return trimWidth({ width: warped.width, strokes });
}
