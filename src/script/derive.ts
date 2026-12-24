/**
 * New signs from old ones. Scribes who need another sign seldom draw a picture: they add a stroke to one they have, turn
 * it, double it, cut a piece off, or put two signs together.
 *
 * All drawings go in and come out upright, without the trimmings of a tool (`SignList.shape`).
 */
import { HALF_PI, type Rng } from '../kernel/index.ts';
import { describe, distance, type Look } from './compare.ts';
import { bounds, mapPoints, normalise, rasterise, transform, trimWidth, type Box } from './draw.ts';
import type { Glyph, SignOrigin, Stroke } from './types.ts';

export type How = Extract<SignOrigin, { t: 'modified' }>['how'];

const stroke = (...pts: number[]): Stroke => ({ pts, curve: false });

/** Ink of a glyph along a line, 0..1: how much a new stroke would lie on old ones. */
function crowded(ink: Float32Array, n: number, width: number, s: Stroke): number {
  const [x0, y0, x1, y1] = s.dot === undefined ? (s.pts as [number, number, number, number]) : [s.pts[0]!, s.pts[1]!, s.pts[0]!, s.pts[1]!];
  let sum = 0;
  for (let i = 0; i <= 8; i++) {
    const u = Math.floor((x0 + ((x1 - x0) * i) / 8 + 0.5 - width / 2) * n), v = Math.floor((y0 + ((y1 - y0) * i) / 8) * n);
    if (u >= 0 && v >= 0 && u < n && v < n) sum += ink[v * n + u]!;
  }
  return sum / 9;
}

const squeeze = (g: Glyph, b: Box, to: Box): Stroke[] => {
  const w = Math.max(b.x1 - b.x0, 1e-3), h = Math.max(b.y1 - b.y0, 1e-3);
  const sx = Math.min((to.x1 - to.x0) / w, 1.5), sy = Math.min((to.y1 - to.y0) / h, 1.5);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, tx = (to.x0 + to.x1) / 2, ty = (to.y0 + to.y1) / 2;
  return mapPoints(g, (x, y) => [(x - cx) * sx + tx, (y - cy) * sy + ty], 1, Math.sqrt(Math.min(sx * sy, 1))).strokes;
};

/**
 * A sign made from another one. Of all places where the stroke or dot could go it takes one where it can be seen, does not
 * run into the old strokes and tells the new sign from the old and from `others`.
 */
export function modify(glyph: Glyph, how: How, rng: Rng, others: readonly (Glyph | Look)[] = []): Glyph {
  const old = describe(glyph);
  const b = bounds(glyph);
  const choices: { g: Glyph; bad: number }[] = [];
  const offer = (g: Glyph, bad: number): void => void choices.push({ g, bad });
  const ink = how === 'stroke' || how === 'dot' ? rasterise(glyph, 24, 0.09) : new Float32Array(0);
  const plus = (s: Stroke, bad: number): void => {
    offer(normalise({ width: glyph.width, strokes: [...glyph.strokes, s] }), bad + 1.4 * crowded(ink, 24, glyph.width, s));
  };
  const w = b.x1 - b.x0, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  if (how === 'stroke') {
    const l = Math.max(0.3, Math.min(w, 0.6));
    plus(stroke(cx - l / 2, b.y0 - 0.17, cx + l / 2, b.y0 - 0.17), 0.1);
    plus(stroke(cx - l / 2, b.y1 + 0.17, cx + l / 2, b.y1 + 0.17), 0.12);
    plus(stroke(b.x0 - 0.17, cy - 0.3, b.x0 - 0.17, cy + 0.3), 0.2);
    plus(stroke(b.x1 + 0.17, cy - 0.3, b.x1 + 0.17, cy + 0.3), 0.15);
    for (const y of [0.25, 0.5, 0.75]) plus(stroke(cx - 0.6 * w, b.y0 + (b.y1 - b.y0) * y, cx + 0.6 * w, b.y0 + (b.y1 - b.y0) * y), 0.05);
    plus(stroke(b.x1 - 0.12, b.y1 - 0.22, b.x1 + 0.2, b.y1 + 0.04), 0.2);
    plus(stroke(b.x0 - 0.1, b.y1 + 0.04, b.x1 + 0.1, b.y0 - 0.04), 0.25);
  } else if (how === 'dot') {
    const spot = (x: number, y: number, bad: number): void => plus({ pts: [x, y], curve: false, dot: 0.055 }, bad);
    spot(cx, b.y0 - 0.14, 0);
    spot(cx, b.y1 + 0.14, 0.05);
    spot(b.x1 + 0.14, cy, 0.1);
    for (const y of [0.3, 0.5, 0.7]) spot(cx, b.y0 + (b.y1 - b.y0) * y, 0.02);
  } else if (how === 'turned') {
    for (const turn of [1, 2, 3]) offer(normalise(transform(glyph, { rotate: turn * HALF_PI })), turn === 2 ? 0.1 : 0);
    offer(normalise(transform(glyph, { mirror: true })), 0.15);
  } else if (how === 'doubled') {
    const wide = w > 0.75;
    offer(trimWidth(wide ? pile(glyph, glyph) : beside(glyph, glyph)), 0);
  } else {
    const n = glyph.strokes.length;
    for (let i = 0; i < n; i++) {
      if (n > 1) offer(normalise({ width: glyph.width, strokes: glyph.strokes.filter((_, k) => k !== i) }), 0.05);
      const s = glyph.strokes[i]!;
      if (s.pts.length < 6) continue;
      const open = { ...s, closed: false };
      for (const pts of [s.pts.slice(2), s.pts.slice(0, -2)])
        offer(normalise({ width: glyph.width, strokes: glyph.strokes.map((t, k) => (k === i ? { ...open, pts } : t)) }), 0.1);
    }
  }
  if (choices.length === 0) return glyph;
  const score = choices.map(({ g, bad }) => {
    const v = describe(g);
    const far = distance(v, old);
    // Different enough to be another sign, not so different that nobody sees where it comes from.
    const changed = far < 0.22 ? (0.22 - far) * 6 : how === 'turned' ? 0 : Math.max(0, far - 0.6);
    let near = 0;
    for (const o of others) near = Math.max(near, 0.34 - distance(v, o, 0.34));
    return bad + changed + near * 6 + rng.float() * 0.12;
  });
  let best = 0;
  score.forEach((s, i) => (s < score[best]! ? (best = i) : 0));
  return choices[best]!.g;
}

const GAP = 0.12;

function beside(a: Glyph, b: Glyph): Glyph {
  const p = bounds(a), q = bounds(b);
  const wa = Math.max(p.x1 - p.x0, 0.12), wb = Math.max(q.x1 - q.x0, 0.12);
  // Both keep their height and give some of their width.
  const s = Math.min(1, 1.15 / (wa + wb + GAP));
  const left = { x0: 0.05, x1: 0.05 + wa * s, y0: 0.05, y1: 0.95 };
  const right = { x0: left.x1 + GAP, x1: left.x1 + GAP + wb * s, y0: 0.05, y1: 0.95 };
  return { width: right.x1 + 0.05, strokes: [...squeeze(a, p, left), ...squeeze(b, q, right)] };
}

function pile(a: Glyph, b: Glyph): Glyph {
  const p = bounds(a), q = bounds(b);
  const ha = Math.max(p.y1 - p.y0, 0.15), hb = Math.max(q.y1 - q.y0, 0.15);
  const s = (0.9 - GAP) / (ha + hb);
  const w = Math.min(1, Math.max(p.x1 - p.x0, q.x1 - q.x0, 0.4));
  const fitTo = (r: Box): number => Math.min(w, (r.x1 - r.x0) * 1.15);
  const mid = 0.05 + w / 2;
  const top = { x0: mid - fitTo(p) / 2, x1: mid + fitTo(p) / 2, y0: 0.05, y1: 0.05 + ha * s };
  const low = { x0: mid - fitTo(q) / 2, x1: mid + fitTo(q) / 2, y0: 0.95 - hb * s, y1: 0.95 };
  return { width: w + 0.1, strokes: [...squeeze(a, p, top), ...squeeze(b, q, low)] };
}

/** The largest empty rectangle that lines shut in on all sides, whichever strokes they belong to, if it is worth using. */
function inside(g: Glyph): Box | undefined {
  const n = 32;
  const ink = rasterise(g, n, 0.07);
  // 1 = line, 2 = open ground, reached from the edge; what is left is shut in.
  const kind = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) if (ink[i]! > 0.05) kind[i] = 1;
  const open: number[] = [];
  const reach = (u: number, v: number): void => {
    if (u < 0 || v < 0 || u >= n || v >= n || kind[v * n + u] !== 0) return;
    kind[v * n + u] = 2;
    open.push(v * n + u);
  };
  for (let i = 0; i < n; i++) (reach(i, 0), reach(i, n - 1), reach(0, i), reach(n - 1, i));
  for (let i = open.pop(); i !== undefined; i = open.pop()) {
    const u = i % n, v = (i - u) / n;
    (reach(u - 1, v), reach(u + 1, v), reach(u, v - 1), reach(u, v + 1));
  }
  // Largest rectangle: for every cell the height of shut-in ground above it, then the widest run of each height.
  const shift = 0.5 - g.width / 2;
  const up = new Array<number>(n).fill(0);
  let best: Box | undefined, area = 0;
  for (let v = 0; v < n; v++) {
    for (let u = 0; u < n; u++) up[u] = kind[v * n + u] === 0 ? up[u]! + 1 : 0;
    for (let u = 0; u < n; u++)
      for (let w = u, low = up[u]!; w < n && low > 0; w++) {
        low = Math.min(low, up[w]!);
        // Long narrow gaps are no place for a sign.
        const a = low * (w - u + 1);
        if (a <= area || Math.min(low, w - u + 1) < 7) continue;
        area = a;
        best = { x0: u / n - shift, y0: (v + 1 - low) / n, x1: (w + 1) / n - shift, y1: (v + 1) / n };
      }
  }
  return best && area / (n * n) > 0.1 ? best : undefined;
}

/**
 * Two signs made into one: the second inside the first when that is a frame with room in it, one above the other when both
 * are broad, otherwise side by side.
 */
export function compose(a: Glyph, b: Glyph): Glyph {
  const p = normalise(a), q = normalise(b);
  const room = inside(p);
  if (room) {
    const pad = 0.02;
    return { width: p.width, strokes: [...p.strokes, ...squeeze(q, bounds(q), { x0: room.x0 + pad, y0: room.y0 + pad, x1: room.x1 - pad, y1: room.y1 - pad })] };
  }
  return p.width + q.width > 1.75 ? pile(p, q) : beside(p, q);
}
