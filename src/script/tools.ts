/**
 * What becomes of a drawing when it is made with a given tool.
 *
 * Two steps, because they are remembered differently. `regular` is what the tool teaches the hand: a reed cannot bend, a
 * knife will not follow the grain, a brush likes boxes. The next generation copies the result. `dress` is how that shape is
 * put down each time: slant, the swing of a tail, loops, the order and grouping of strokes. It is never copied as such.
 */
import { clamp, DEG, dexp, dlog, HALF_PI, lerp } from '../kernel/index.ts';
import { trimWidth, type Nib } from './draw.ts';
import { effort, ends, reduce, rows } from './economy.ts';
import { BASE, between, chained, evenness, meet, parts, settle, slope, tidy, TOP, touches, type Aim, type Rules } from './settle.ts';
import { chord, cloneLimbs, extent, limbLength, limbsOf, line, mapLimb, middle, ovalLimb, pieces, pointOn, refit, strokeOf, tangents, type Limb } from './skeleton.ts';
import { plainStyle, type Style } from './style.ts';
import type { Glyph, Stroke, Tool } from './types.ts';

// ---------------------------------------------------------------------------------------------------------------
// How a stroke looks
// ---------------------------------------------------------------------------------------------------------------

export interface Hint {
  mark: 'pressed' | 'scratched' | 'cut' | 'ink';
  /** For `outline`: the shape one stroke leaves, in sign heights. */
  nib: Nib;
}

const HINTS: Record<Tool, Hint> = {
  'reed-clay': { mark: 'pressed', nib: { shape: 'wedge', width: 0.046, thin: 0.014, angle: 0, head: 0.175 } },
  'point-clay': { mark: 'scratched', nib: { shape: 'round', width: 0.045, thin: 0.045, angle: 0, head: 0 } },
  chisel: { mark: 'cut', nib: { shape: 'chisel', width: 0.055, thin: 0.055, angle: 0, head: 0.095 } },
  'knife-wood': { mark: 'cut', nib: { shape: 'blade', width: 0.075, thin: 0.012, angle: 0, head: 0.16 } },
  pen: { mark: 'ink', nib: { shape: 'broad', width: 0.095, thin: 0.024, angle: -0.65, head: 0 } },
  brush: { mark: 'ink', nib: { shape: 'brush', width: 0.115, thin: 0.015, angle: 0, head: 0 } },
  'leaf-stylus': { mark: 'scratched', nib: { shape: 'round', width: 0.044, thin: 0.044, angle: 0, head: 0 } },
};

/** How strokes made with a tool look, for whoever draws them. */
export const renderHints = (tool: Tool): Hint => HINTS[tool];

/** The most work one sign can hold before its strokes run into each other. */
export const ROOM: Readonly<Record<Tool, number>> = { 'reed-clay': 13, 'point-clay': 13, chisel: 12, 'knife-wood': 8, pen: 11, brush: 13, 'leaf-stylus': 7 };

/** Radius of the dot that one touch of the tool leaves. Whatever was drawn, a dot ends up as about that. */
const SPOT: Record<Tool, number> = { 'reed-clay': 0.1, 'point-clay': 0.045, chisel: 0.05, 'knife-wood': 0.05, pen: 0.065, brush: 0.06, 'leaf-stylus': 0.05 };

// ---------------------------------------------------------------------------------------------------------------
// The box
// ---------------------------------------------------------------------------------------------------------------

/** Fill the height of the box, and come `pull` of the way from the drawing's own proportions to the usual width. */
export function fit(ls: readonly Limb[], width: number, pull: number): Limb[] {
  const e = extent(ls);
  const w = e.x1 - e.x0, h = e.y1 - e.y0;
  const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
  const room = BASE - TOP;
  if (w < 0.05 && h < 0.05) return ls.map((l) => mapLimb(l, (x, y) => [x - cx + 0.5, y - cy + 0.5]));
  let sy = Math.min(room / Math.max(h, 1e-6), 3);
  let wide = w * sy;
  if (wide > 1.25) {
    // A flat thing: as wide as a sign may be, and somewhat taller than it was.
    wide = 1.25;
    sy = Math.min(sy, (wide / w) * 1.7);
  }
  if (wide > 0.22) wide = dexp(lerp(dlog(wide), dlog(width), pull));
  // Two or three bars, or two or three posts, keep together instead of filling the box.
  const lines = ls.filter((l) => l.dot === 0);
  if (lines.length > 1 && lines.length < 4) {
    const low = Math.max(...lines.map((l) => { const b = extent([l]); return (b.y1 - b.y0) * sy; }));
    const slim = Math.max(...lines.map((l) => { const b = extent([l]); return (b.x1 - b.x0) * (wide / Math.max(w, 1e-6)); }));
    if (low < 0.2) sy = Math.min(sy, ((lines.length - 1) * 0.36 + low) / Math.max(h, 1e-6));
    else if (slim < 0.15) wide = Math.min(wide, (lines.length - 1) * 0.36 + slim);
  }
  const sx = wide / Math.max(w, 1e-6);
  return ls.map((l) => mapLimb(l, (x, y) => [(x - cx) * (w < 1e-6 ? 1 : sx) + 0.5, (y - cy) * sy + 0.5]));
}

// ---------------------------------------------------------------------------------------------------------------
// Bending and breaking
// ---------------------------------------------------------------------------------------------------------------

/** Drop nodes that stray less than `slack` from the line between their neighbours, the least important first. */
function sparse(p: number[], closed: boolean, slack: number): number[] {
  const n = p.slice();
  for (;;) {
    const m = n.length >> 1;
    if (m <= (closed ? 3 : 2)) return n;
    let best = -1, least = slack;
    for (let i = closed ? 0 : 1; i < (closed ? m : m - 1); i++) {
      const a = ((i + m - 1) % m) * 2, b = ((i + 1) % m) * 2;
      const dx = n[b]! - n[a]!, dy = n[b + 1]! - n[a + 1]!;
      const l = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      const d = Math.abs((n[i * 2]! - n[a]!) * dy - (n[i * 2 + 1]! - n[a + 1]!) * dx) / l;
      if (d < least) {
        least = d;
        best = i;
      }
    }
    if (best < 0) return n;
    n.splice(best * 2, 2);
  }
}

/** A limb without bends. Arcs break at their crown, or into the two sides of a box. */
function straight(l: Limb, style: Style, slack: number): Limb {
  if (l.dot > 0) return { ...l };
  const n = l.n.length >> 1;
  const oval = l.closed && n === 4 && l.b.every((b) => Math.abs(b) > 0.14);
  const p: number[] = [];
  if (oval) {
    const e = extent([l]);
    p.push(
      ...(style.boxes
        ? [e.x0, e.y0, e.x1, e.y0, e.x1, e.y1, e.x0, e.y1]
        : [(e.x0 + e.x1) / 2, e.y0, e.x1, (e.y0 + e.y1) / 2, (e.x0 + e.x1) / 2, e.y1, e.x0, (e.y0 + e.y1) / 2]),
    );
  } else {
    for (let k = 0; k < n; k++) {
      p.push(l.n[k * 2]!, l.n[k * 2 + 1]!);
      if (k >= pieces(l)) break;
      const b = l.b[k]!;
      if (Math.abs(b) < 0.11) continue;
      const [ax, ay, bx, by] = ends(l, k);
      const dx = bx - ax, dy = by - ay;
      const leaning = Math.min(Math.abs(dx), Math.abs(dy)) > 0.4 * Math.max(Math.abs(dx), Math.abs(dy));
      if (style.boxes && leaning) {
        // Of the two right-angled corners the one on the side of the bulge.
        const [mx, my] = middle(ax, ay, bx, by, b);
        const one = (ax - mx) * (ax - mx) + (by - my) * (by - my) < (bx - mx) * (bx - mx) + (ay - my) * (ay - my);
        p.push(...(one ? [ax, by] : [bx, ay]));
      } else if (Math.abs(b) > 0.36) {
        const inset = style.boxes ? 0 : 0.16;
        p.push(ax + dx * inset - dy * b, ay + dy * inset + dx * b, bx - dx * inset - dy * b, by - dy * inset + dx * b);
      } else p.push(...middle(ax, ay, bx, by, b * 1.15));
    }
  }
  const q = sparse(p, l.closed, slack);
  return { ...l, n: q, b: new Array<number>(l.closed ? q.length >> 1 : (q.length >> 1) - 1).fill(0) };
}

/** Limbs cut at their corners: one straight movement each. */
function apart(ls: readonly Limb[]): Limb[] {
  const out: Limb[] = [];
  for (const l of ls) {
    if (l.dot > 0) out.push({ ...l });
    else for (let k = 0; k < pieces(l); k++) out.push({ n: ends(l, k), b: [l.b[k]!], closed: false, dot: 0, weight: l.weight });
  }
  return out;
}

/** Bends come in a few kinds only: nearly straight ones straighten, the others grow alike. */
function even(b: number, round: number, strict: number): number {
  const v = Math.abs(b);
  const limit = lerp(0.12, 0.05, round);
  if (v < limit) return lerp(b, 0, 0.4 + 0.6 * strict);
  const kinds = [0.16, 0.3, 0.48];
  let best = kinds[0]!;
  for (const k of kinds) if (Math.abs(k - v) < Math.abs(best - v)) best = k;
  return Math.sign(b) * lerp(v, best, 0.7 * strict);
}

// ---------------------------------------------------------------------------------------------------------------
// Regular shapes
// ---------------------------------------------------------------------------------------------------------------

function directions(tool: Tool, style: Style, strict: number): Rules['aim'] {
  const upright: Aim = { angle: HALF_PI, family: 'v' };
  const level: Aim = { angle: 0, family: 'h' };
  if (tool === 'knife-wood')
    return (a) => {
      if (Math.abs(a) > 64 * DEG) return upright;
      const way = Math.abs(a) < 7 * DEG ? style.fall : Math.sign(a);
      return { angle: way * clamp(lerp(Math.abs(a), style.oblique, 0.35 + 0.65 * strict), 28 * DEG, 58 * DEG), family: way > 0 ? 'd' : 'u' };
    };
  if (tool === 'leaf-stylus') return () => undefined;
  const v = (tool === 'brush' ? 17 : tool === 'pen' ? 10 : 12) * DEG + 9 * DEG * strict;
  const h = (tool === 'brush' ? 20 : 11) * DEG + 9 * DEG * strict;
  return (a) => {
    if (HALF_PI - Math.abs(a) < v) return upright;
    if (Math.abs(a) < h) return level;
    if (Math.abs(Math.abs(a) - style.oblique) < 12 * DEG * strict) return { angle: Math.sign(a) * style.oblique, family: a > 0 ? 'd' : 'u' };
    return undefined;
  };
}

/** The shape a tool can make of these limbs, and how far a tradition of this age has put it in order (0..1). */
export function regular(input: readonly Limb[], tool: Tool, style: Style, strict: number): Limb[] {
  if (tool === 'reed-clay') return pressed(input, style, strict);
  const slack = tool === 'knife-wood' ? 0.055 : tool === 'brush' ? 0.05 : 0.04;
  let ls = input.map((l): Limb => {
    if (l.dot > 0) return { ...l, dot: lerp(clamp(l.dot, 0.6 * SPOT[tool], 1.6 * SPOT[tool]), SPOT[tool], 0.4 + 0.6 * strict) };
    if (tool === 'knife-wood' || tool === 'brush') return straight(l, style, slack);
    if (tool !== 'chisel') return { ...l, n: l.n.slice(), b: l.b.map((b) => even(b, style.round, strict)) };
    const circle = l.closed && l.n.length === 8 && l.b.every((b) => Math.abs(b) > 0.14);
    return circle || style.round > 0.5 ? { ...l, n: l.n.slice(), b: l.b.map((b) => even(b, circle ? 1 : 0.2, strict)) } : straight(l, style, slack);
  });
  // A stylus on a leaf has no use for small corners.
  if (tool === 'leaf-stylus') ls = ls.map((l) => refit(l, 0.03 + 0.04 * strict));
  ls = fit(tidy(ls), style.width, 0.6 * strict);
  if (tool === 'knife-wood') ls = roofs(ls, style);
  ls = gathered(ls, 0.08 + 0.32 * strict);
  ls = settle(ls, {
    strict: 0.35 + 0.65 * strict,
    reach: 0.06 + 0.09 * strict,
    gap: tool === 'knife-wood' ? 0.19 : tool === 'pen' ? 0.17 + 0.06 * strict : 0.13 + 0.07 * strict,
    symmetry: style.symmetry * (0.4 + 0.6 * strict),
    stems: style.stems * strict,
    waist: style.waist,
    aim: directions(tool, style, strict),
    hard: tool === 'knife-wood',
  });
  if (tool === 'knife-wood') ls = grainless(chipless(ls, 0.17), style);
  return fit(tidy(ls, tool === 'knife-wood' ? 0.17 : 0.08), style.width, 0);
}

/**
 * Loose parts move up to the rest until they touch it. Rows of equal strokes may stand by themselves; dots stay loose but
 * near.
 */
function gathered(input: readonly Limb[], reach: number): Limb[] {
  const ls = input.slice();
  if (ls.length < 2) return ls;
  const { of, count } = parts((i, j) => i !== j && meet(ls[i]!, ls[j]!, 0.05), ls.length);
  if (count < 2) return ls;
  const free = new Set(rows(ls, 2).flat());
  const size = new Array<number>(count).fill(0);
  ls.forEach((l, i) => (size[of[i]!] = size[of[i]!]! + (l.dot > 0 ? 0.01 : limbLength(l))));
  const main = size.indexOf(Math.max(...size));
  for (let p = 0; p < count; p++) {
    if (p === main) continue;
    const mine = ls.map((_, i) => i).filter((i) => of[i] === p);
    const dots = mine.every((i) => ls[i]!.dot > 0);
    if (mine.some((i) => free.has(i)) && (!dots || mine.length > 1)) continue;
    let best: ReturnType<typeof between> | undefined;
    for (const i of mine)
      ls.forEach((l, j) => {
        if (of[j] === p || l.dot > 0) return;
        const g = between(ls[i]!, l);
        if (g.gap < (best?.gap ?? Infinity)) best = g;
      });
    if (!best || (dots ? best.gap < 0.17 : best.gap > reach)) continue;
    // A dot is left standing off by about its own width.
    const k = dots ? 1 - 0.11 / best.gap : 1;
    const dx = (best.bx - best.ax) * k, dy = (best.by - best.ay) * k;
    for (const i of mine) ls[i] = mapLimb(ls[i]!, (x, y) => [x + dx, y + dy]);
  }
  return ls;
}

/**
 * With the knife a level line across an even sign breaks into a gable, and level lines on its two sides droop to the
 * outside; low down in the sign it is the other way round. In any other sign level lines just tilt.
 */
function roofs(ls: readonly Limb[], style: Style): Limb[] {
  const e = extent(ls);
  const at = (e.x0 + e.x1) / 2;
  if (evenness(ls, at) < 0.85) return ls.slice();
  return ls.map((l) => {
    if (l.dot > 0) return l;
    const n: number[] = [];
    const moved = l.n.slice();
    for (let k = 0; k < pieces(l); k++) {
      const a = k * 2, b = (a + 2) % l.n.length;
      const dx = l.n[b]! - l.n[a]!, dy = l.n[b + 1]! - l.n[a + 1]!;
      if (Math.abs(dy) > 0.12 * Math.abs(dx) || (l.n[a]! - at) * (l.n[b]! - at) < 0) continue;
      const outer = Math.abs(l.n[a]! - at) > Math.abs(l.n[b]! - at) ? a : b;
      moved[outer + 1] = moved[outer + 1]! + 0.5 * Math.abs(dx) * (l.n[a + 1]! < style.waist + 0.12 ? 1 : -1);
    }
    for (let k = 0; k < l.n.length >> 1; k++) {
      n.push(moved[k * 2]!, moved[k * 2 + 1]!);
      if (k >= pieces(l)) break;
      const [ax, ay, bx, by] = ends(l, k);
      const wide = Math.abs(bx - ax);
      if (Math.abs((ax + bx) / 2 - at) > 0.06 || wide < 0.34 || Math.abs(by - ay) > 0.2 * wide) continue;
      const y = (ay + by) / 2;
      n.push((ax + bx) / 2, y + Math.min(0.24, wide * 0.4) * (y < style.waist + 0.12 ? -1 : 1));
    }
    return { ...l, n, b: new Array<number>(l.closed ? n.length >> 1 : (n.length >> 1) - 1).fill(0) };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The reed
// ---------------------------------------------------------------------------------------------------------------

interface Wedge {
  kind: 'h' | 'v' | 'd' | 'u' | 'k';
  /** Column and row of the head, and how many steps the tail runs. */
  c: number;
  r: number;
  n: number;
}

/**
 * Wedges on a grid. The corner of the reed makes level, upright and slanting strokes and, barely tilted, a corner wedge;
 * heads must not run into each other, so everything keeps the distance of a head. Old signs are finer than late ones.
 */
function pressed(input: readonly Limb[], style: Style, strict: number): Limb[] {
  const ls = fit(gathered(input, 0.08 + 0.32 * strict), style.width, 0.5 * strict);
  const box = extent(ls);
  const room = BASE - TOP;
  const rows = Math.max(1, Math.round(room / lerp(0.125, 0.165, strict)));
  const step = room / rows;
  const wide = box.x1 - box.x0;
  const cols = Math.max(0, Math.round(wide / step));
  const left = (box.x0 + box.x1) / 2 - (cols * step) / 2;
  const squeeze = wide > 1e-6 ? (cols * step) / wide : 1;
  const col = (x: number): number => ((x - box.x0) * squeeze) / step;
  const row = (y: number): number => (y - TOP) / step;
  const inC = (c: number): number => clamp(Math.round(c), 0, cols), inR = (r: number): number => clamp(Math.round(r), 0, rows);

  const limit = (26 + 7 * strict) * DEG;
  const list: Wedge[] = [];
  for (const l of ls) {
    if (l.dot > 0) {
      list.push({ kind: 'k', c: inC(col(l.n[0]!)), r: inR(row(l.n[1]!)), n: 0 });
      continue;
    }
    for (const s of apart([straight(l, style, 0.07)])) {
      const [ax, ay, bx, by] = ends(s, 0);
      const dx = (bx - ax) * squeeze, dy = by - ay;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len < 0.8 * step) continue;
      const a = slope(dx, dy);
      const x0 = col(Math.min(ax, bx)), x1 = col(Math.max(ax, bx)), y0 = row(Math.min(ay, by)), y1 = row(Math.max(ay, by));
      if (Math.abs(a) < limit) {
        const n = Math.max(2, inC(x1) - inC(x0));
        list.push({ kind: 'h', c: Math.max(0, Math.min(inC(x0), cols - n)), r: inR((y0 + y1) / 2), n });
      } else if (Math.abs(a) > HALF_PI - limit) {
        const n = Math.max(2, inR(y1) - inR(y0));
        list.push({ kind: 'v', c: inC((x0 + x1) / 2), r: Math.max(0, Math.min(inR(y0), rows - n)), n });
      } else {
        const n = clamp(Math.round((x1 - x0 + y1 - y0) / 2), 2, Math.max(2, rows));
        const c = Math.max(0, Math.round((x0 + x1 - n) / 2)), r = clamp(Math.round((y0 + y1 - n) / 2), 0, Math.max(0, rows - n));
        list.push(a > 0 ? { kind: 'd', c, r, n } : { kind: 'u', c, r: r + n, n });
      }
    }
  }
  // Wedges that fall into the same line are one wedge.
  const kept: Wedge[] = [];
  for (const w of list.sort((a, b) => b.n - a.n)) {
    const over = kept.find((o) => {
      if (o.kind !== w.kind) return false;
      if (w.kind === 'h') return o.r === w.r && w.c <= o.c + o.n && w.c + w.n >= o.c;
      if (w.kind === 'v') return o.c === w.c && w.r <= o.r + o.n && w.r + w.n >= o.r;
      return Math.abs(o.c - w.c) + Math.abs(o.r - w.r) < 2;
    });
    if (!over) kept.push(w);
    else if (w.kind === 'h') {
      const end = Math.max(over.c + over.n, w.c + w.n);
      over.c = Math.min(over.c, w.c);
      over.n = end - over.c;
    } else if (w.kind === 'v') {
      const end = Math.max(over.r + over.n, w.r + w.n);
      over.r = Math.min(over.r, w.r);
      over.n = end - over.r;
    }
  }
  // A corner wedge needs room of its own.
  const clear = kept.filter((w) => w.kind !== 'k' || !kept.some((o) => {
    if (o === w || o.kind === 'k') return false;
    if (o.kind === 'h') return o.r === w.r && w.c >= o.c && w.c <= o.c + o.n;
    if (o.kind === 'v') return o.c === w.c && w.r >= o.r && w.r <= o.r + o.n;
    return false;
  }));
  const X = (c: number): number => left + c * step, Y = (r: number): number => TOP + r * step;
  const order = { v: 1, h: 0, d: 2, u: 2, k: 3 };
  clear.sort((a, b) => a.c + a.r * 0.5 - b.c - b.r * 0.5 || order[a.kind] - order[b.kind] || a.c - b.c || a.r - b.r);
  return clear.map((w) => {
    const x = X(w.c), y = Y(w.r), n = w.n * step;
    if (w.kind === 'k') return { n: [x, y], b: [], closed: false, dot: 0.1, weight: 1 };
    return line(x, y, w.kind === 'v' ? x : x + n, w.kind === 'h' ? y : w.kind === 'u' ? y - n : y + n);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Putting it down
// ---------------------------------------------------------------------------------------------------------------

/** Heads that would fall on one spot stand off a little, tails run past the line they meet. */
function impressions(ls: readonly Limb[]): Stroke[] {
  const off = 0.06;
  const heads = new Set(ls.filter((l) => l.dot === 0).map((l) => `${l.n[0]!.toFixed(2)},${l.n[1]!.toFixed(2)}`));
  const busy = (l: Limb): boolean => ls.some((o) => o !== l && o.dot === 0 && Math.abs(o.n[0]! - l.n[0]!) + Math.abs(o.n[1]! - l.n[1]!) < 0.03);
  return ls.map((l) => {
    if (l.dot > 0) return { pts: l.n.slice(0, 2), curve: false, dot: 0.1 };
    const [ax, ay, bx, by] = ends(l, 0);
    const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
    const ux = (bx - ax) / len, uy = (by - ay) / len;
    const back = heads.size > 1 && busy(l) ? off : 0;
    const s: Stroke = { pts: [ax - ux * back, ay - uy * back, bx + ux * 0.03, by + uy * 0.03], curve: false };
    if (len < 0.3) s.weight = 0.88;
    return s;
  });
}

/** A knife cannot take out a chip that is as short as it is wide: such pieces of a line are left away. */
function chipless(ls: readonly Limb[], least: number): Limb[] {
  return ls.map((l) => {
    const n = l.n.slice();
    for (let k = 0; l.dot === 0 && n.length > (l.closed ? 6 : 4); ) {
      const count = l.closed ? n.length >> 1 : (n.length >> 1) - 1;
      if (k >= count) break;
      const a = k * 2, b = (a + 2) % n.length;
      const dx = n[b]! - n[a]!, dy = n[b + 1]! - n[a + 1]!;
      if (dx * dx + dy * dy >= least * least) {
        k++;
        continue;
      }
      if (!l.closed && k === 0) n.splice(0, 2);
      else if (!l.closed && k === count - 1) n.splice(b, 2);
      else {
        n[a] = (n[a]! + n[b]!) / 2;
        n[a + 1] = (n[a + 1]! + n[b + 1]!) / 2;
        n.splice(b, 2);
      }
      k = Math.max(0, k - 1);
    }
    return { ...l, n, b: new Array<number>(l.closed ? n.length >> 1 : (n.length >> 1) - 1).fill(0) };
  });
}

/** Wishes that contradict each other may leave a line lying along the grain after all: its far node gives way. */
function grainless(ls: readonly Limb[], style: Style): Limb[] {
  return ls.map((l) => {
    if (l.dot > 0) return l;
    const n = l.n.slice();
    for (let k = 0; k < pieces(l); k++) {
      const a = k * 2, b = (a + 2) % n.length;
      const dx = n[b]! - n[a]!, dy = n[b + 1]! - n[a + 1]!;
      if (Math.abs(dy) >= 0.49 * Math.abs(dx)) continue;
      const way = Math.abs(dy) < 0.12 * Math.abs(dx) ? style.fall * Math.sign(dx || 1) : Math.sign(dy);
      const lift = (way * 0.52 * Math.abs(dx) - dy) / 2;
      n[a + 1] = n[a + 1]! - lift;
      n[b + 1] = n[b + 1]! + lift;
    }
    return { ...l, n };
  });
}

/** One cut of the knife: never along the grain, and a little longer than the line it stands for, so that cuts cross. */
function acrossTheGrain(l: Limb, style: Style): Limb {
  if (l.dot > 0) return line(l.n[0]! - 0.05, l.n[1]! - 0.06, l.n[0]! + 0.05, l.n[1]! + 0.06);
  const [ax, ay, bx, by] = ends(l, 0);
  const dx = bx - ax, dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  let ux = dx / len, uy = dy / len;
  if (Math.abs(uy) < 0.44) {
    uy = 0.44 * (Math.abs(uy) < 0.12 ? style.fall * Math.sign(ux || 1) : Math.sign(uy));
    ux = 0.898 * Math.sign(ux || 1);
  }
  const half = len / 2 + 0.02;
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  return line(mx - ux * half, my - uy * half, mx + ux * half, my + uy * half);
}

/** Brush strokes as schoolmasters count them: a bar that turns down is one, everything else is made by itself. */
function brushed(ls: readonly Limb[]): Stroke[] {
  const rest = apart(ls).map((l): Limb => {
    if (l.dot > 0) return line(l.n[0]! - 0.05, l.n[1]! - 0.06, l.n[0]! + 0.05, l.n[1]! + 0.06);
    const [ax, ay, bx, by] = ends(l, 0);
    const down = Math.abs(by - ay) > 0.35 * Math.abs(bx - ax);
    // Down before up, and level strokes from left to right.
    const [x0, y0, x1, y1] = (down ? ay <= by : ax <= bx) ? [ax, ay, bx, by] : [bx, by, ax, ay];
    const lean = slope(x1 - x0, y1 - y0);
    const out = line(x0, y0, x1, y1);
    if (Math.abs(lean) > 24 * DEG && Math.abs(lean) < 74 * DEG) out.b[0] = lean > 0 ? 0.07 : -0.07;
    return out;
  });
  const out: Limb[] = [];
  const done = new Set<number>();
  const at = (a: Limb, b: Limb): boolean => Math.abs(a.n[2]! - b.n[0]!) + Math.abs(a.n[3]! - b.n[1]!) < 0.05;
  const level = (l: Limb): boolean => Math.abs(l.n[3]! - l.n[1]!) < 0.2 * Math.abs(l.n[2]! - l.n[0]!);
  rest.forEach((l, i) => {
    if (done.has(i)) return;
    const j = level(l) ? rest.findIndex((o, k) => k !== i && !done.has(k) && at(l, o) && Math.abs(o.n[2]! - o.n[0]!) < 0.2 * Math.abs(o.n[3]! - o.n[1]!)) : -1;
    if (j < 0) return void out.push(l);
    done.add(j);
    out.push({ ...l, n: [...l.n, rest[j]!.n[2]!, rest[j]!.n[3]!], b: [0, 0] });
  });
  // From the top down, from left to right.
  const key = (l: Limb): number => Math.min(l.n[1]!, l.n[3]!) + 0.35 * Math.min(l.n[0]!, l.n[2]!);
  out.sort((a, b) => key(a) - key(b));
  return out.map((l) => {
    const s = strokeOf(l);
    if (limbLength(l) < 0.2) s.weight = 0.9;
    return s;
  });
}

/** With pen and ink corners round off, uprights give a little and the last movement swings out. */
function penned(ls: readonly Limb[], style: Style): Stroke[] {
  const soft = 0.02 + 0.1 * style.cursive * style.round;
  const bow = 0.05 * style.round * (style.tail || 0.4);
  const out = cloneLimbs(ls);
  const met = touches(ls, 0.05);
  // The lowest loose end of the sign gets the tail.
  let tail = -1, low = 0.72;
  out.forEach((l, i) => {
    if (l.dot > 0 || l.closed) return;
    const e = l.n.length;
    if (l.n[1]! > l.n[e - 1]!) {
      const back: number[] = [];
      for (let k = e - 2; k >= 0; k -= 2) back.push(l.n[k]!, l.n[k + 1]!);
      l.n = back;
      l.b = l.b.map((b) => -b).reverse();
    }
    for (let k = 0; k < pieces(l); k++) {
      const [ax, ay, bx, by] = ends(l, k);
      if (Math.abs(l.b[k]!) < 0.03 && Math.abs(by - ay) > 2 * Math.abs(bx - ax) && Math.abs(by - ay) > 0.35) l.b[k] = by > ay ? -bow : bow;
    }
    const y = l.n[e - 1]!;
    const loose = !met.some((t) => t.limb === i && (t.node === 0 || t.node === (e >> 1) - 1) && Math.abs(ls[i]!.n[t.node * 2 + 1]! - y) < 0.02);
    const falling = y - l.n[e - 3]! > 0.25;
    if (loose && falling && y > low) {
      low = y;
      tail = i;
    }
  });
  if (tail >= 0 && Math.abs(style.tail) > 0.2) {
    const l = out[tail]!;
    const e = l.n.length;
    l.n.push(l.n[e - 2]! + 0.17 * style.tail, l.n[e - 1]! + 0.035);
    l.b.push(-0.12 * Math.sign(style.tail));
  }
  return out.map((l) => strokeOf(l, soft));
}

/** Quarter of a circle, as a bulge. */
const QUARTER = 0.2071;

/**
 * On a palm leaf nothing runs straight for long, or the leaf splits along the vein: lines arch away from the middle, the
 * stylus runs through a sharp corner and comes round in a loop, and it begins with a curl.
 */
function looped(ls: readonly Limb[], style: Style): Stroke[] {
  const e = extent(ls);
  const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
  const met = touches(ls, 0.06);
  const bent = ls.map((l): Limb => {
    if (l.dot > 0) return ovalLimb(l.n[0]!, l.n[1]!, 0.06, 0.06, 'poles');
    const b = l.b.map((v, k) => {
      const [ax, ay, bx, by] = ends(l, k);
      const long = clamp(chord(l, k) / 0.5, 0.4, 1);
      if (Math.abs(v) > 0.05) return Math.sign(v) * clamp(Math.abs(v) * 1.3, 0.3 * long, 0.5);
      const side = -(by - ay) * ((ax + bx) / 2 - cx) + (bx - ax) * ((ay + by) / 2 - cy);
      return (side < 0 ? -1 : 1) * long * (Math.abs(bx - ax) > Math.abs(by - ay) ? 0.36 : 0.2);
    });
    return { ...l, n: l.n.slice(), b };
  });
  // Ends that touched a line follow it where it has bent.
  for (const t of met) {
    if (t.limb === t.on || ls[t.on]!.dot > 0 || t.t === 0 || t.t === 1) continue;
    const [x, y] = pointOn(bent[t.on]!, t.piece, t.t);
    bent[t.limb]!.n[t.node * 2] = x;
    bent[t.limb]!.n[t.node * 2 + 1] = y;
  }
  let loops = 0, curls = 0;
  const free = (i: number, node: number): boolean => !met.some((t) => (t.limb === i && t.node === node) || (t.on === i && (t.t === 0 || t.t === 1) && t.piece + t.t === node));
  const r = 0.07 + 0.02 * style.cursive;
  const out = bent.map((l, i): Limb => {
    if (ls[i]!.dot > 0) return l;
    const nodes = l.n.length >> 1;
    const n: number[] = [], b: number[] = [];
    for (let k = 0; k < nodes; k++) {
      const x = l.n[k * 2]!, y = l.n[k * 2 + 1]!;
      n.push(x, y);
      if (l.closed || (k > 0 && k < nodes - 1)) {
        const p = (k + nodes - 1) % nodes;
        const a = tangents(l.n[p * 2]!, l.n[p * 2 + 1]!, x, y, l.b[p]!);
        const c = tangents(...ends(l, k), l.b[k]!);
        const turn = a[2] * c[0] + a[3] * c[1];
        if (turn < 0.1 && Math.min(chord(l, p), chord(l, k)) > 0.24 && loops < 2) {
          loops++;
          // Through the corner, round, and back through it: a cubic that begins and ends in the same point.
          const ox = a[2] - c[0], oy = a[3] - c[1];
          const o = Math.sqrt(ox * ox + oy * oy) || 1;
          const ux = ox / o, uy = oy / o;
          const way = a[2] * -uy + a[3] * ux > 0 ? 1 : -1;
          // Narrow corners still get a round loop.
          const across = Math.max(0.62, Math.abs(a[2] * -uy + a[3] * ux));
          const ahead = Math.sqrt(1 - across * across);
          const h = (r * 2.5) / (0.75 * ahead);
          const steps = 10;
          for (let q = 1; q <= steps; q++) {
            const t = q / steps, u = 1 - t;
            const out = 3 * h * ahead * (u * u * t + u * t * t), side = 3 * h * across * way * (u * u * t - u * t * t);
            n.push(x + ux * out - uy * side, y + uy * out + ux * side);
            b.push(0);
          }
        }
      }
      if (k < l.b.length) b.push(l.b[k]!);
    }
    const res: Limb = { ...l, n, b };
    for (const node of [0, nodes - 1]) {
      if (l.closed || !free(i, node) || curls >= 1 + Math.round(style.cursive) || Math.abs(style.tail) < 0.2) continue;
      // Scripts differ in where their curls sit: at the left or the right ends.
      const x = l.n[node * 2]!, y = l.n[node * 2 + 1]!;
      if ((x - cx) * style.tail > 0.05) continue;
      curls++;
      const k = node === 0 ? 0 : l.b.length - 1;
      const t = tangents(...ends(l, k), l.b[k]!);
      const tx = node === 0 ? -t[0] : t[2], ty = node === 0 ? -t[1] : t[3];
      const way = (node === 0 ? -1 : 1) * (l.b[k]! > 0 ? -1 : 1);
      const px = -ty * way * r, py = tx * way * r;
      const curl = [x + px + tx * r, y + py + ty * r, x + 2 * px, y + 2 * py, x + px - tx * r, y + py - ty * r];
      if (node === 0) {
        res.n.unshift(curl[4]!, curl[5]!, curl[2]!, curl[3]!, curl[0]!, curl[1]!);
        res.b.unshift(way * QUARTER, way * QUARTER, way * QUARTER);
      } else {
        res.n.push(...curl);
        res.b.push(-way * QUARTER, -way * QUARTER, -way * QUARTER);
      }
    }
    return res;
  });
  return fit(out, 1, 0).map((l) => strokeOf(l, 0.07));
}

/** Small strokes set across the head of free uprights. */
function flagged(ls: readonly Limb[], style: Style): Limb[] {
  if (style.flags < 0.2) return cloneLimbs(ls);
  const met = touches(ls, 0.05);
  const out: Limb[] = [];
  ls.forEach((l, i) => {
    out.push({ ...l, n: l.n.slice(), b: l.b.slice() });
    if (l.dot > 0 || l.closed) return;
    const n = l.n.length >> 1;
    for (const node of [0, n - 1]) {
      const m = node === 0 ? 1 : n - 2;
      const dx = l.n[node * 2]! - l.n[m * 2]!, dy = l.n[node * 2 + 1]! - l.n[m * 2 + 1]!;
      if (dy > -0.35 || Math.abs(dx) > 0.35 * -dy || l.n[node * 2 + 1]! > 0.2) continue;
      if (met.some((t) => (t.limb === i && t.node === node) || (t.on === i && ((t.t === 0 && t.piece === node) || (t.t === 1 && t.piece + 1 === node))))) continue;
      out.push(line(l.n[node * 2]! - 0.11 * style.flags, l.n[node * 2 + 1]! + 0.02, l.n[node * 2]! + 0.02, l.n[node * 2 + 1]!));
    }
  });
  return out;
}

const lean = (s: Stroke, slant: number): Stroke => (slant === 0 ? s : { ...s, pts: s.pts.map((v, i) => (i % 2 === 0 ? v - (s.pts[i + 1]! - 0.5) * slant : v)) });

/**
 * The strokes of a regular shape as the tool puts them down. The trimmings come with practice: the first who write stand
 * their signs upright and stiff, an old school (`strict` = 1) leans, swings and curls as its style has it.
 */
export function dress(ls: readonly Limb[], tool: Tool, habits: Style, strict = 1): Glyph {
  const grown = 0.25 + 0.75 * strict;
  const style = { ...habits, slant: habits.slant * grown, tail: habits.tail * grown, cursive: habits.cursive * grown, flags: habits.flags * grown };
  let strokes: Stroke[];
  if (tool === 'reed-clay') strokes = impressions(ls);
  else if (tool === 'brush') strokes = brushed(ls);
  else if (tool === 'pen') strokes = penned(ls, style);
  else if (tool === 'leaf-stylus') strokes = looped(ls, style);
  else if (tool === 'chisel') strokes = flagged(ls, style).map((l) => strokeOf(l));
  else if (tool === 'knife-wood') strokes = apart(ls).map((l) => strokeOf(acrossTheGrain(l, style)));
  else strokes = ls.map((l) => strokeOf(l, 0.01 + 0.03 * style.round));
  const slant = tool === 'reed-clay' || tool === 'knife-wood' ? 0 : style.slant;
  return trimWidth({ width: 1, strokes: strokes.map((s) => lean(s, slant)) });
}

/** How closely a tool follows a drawing. */
const TOLERANCE: Record<Tool, number> = {
  'reed-clay': 0.05, 'point-clay': 0.022, chisel: 0.03, 'knife-wood': 0.05, pen: 0.024, brush: 0.035, 'leaf-stylus': 0.03,
};

/** A drawing as limbs, read the way this tool will need them. */
export const readFor = (glyph: Glyph, tool: Tool, style: Style): Limb[] =>
  chained(limbsOf(glyph, { tolerance: TOLERANCE[tool], ovals: style.boxes ? 'corners' : 'poles' }));

/** Regular shape of a drawing, simplified until the tool has room for it. Whoever draws slowly gets more into the same space. */
export function shaped(ls: readonly Limb[], tool: Tool, style: Style, strict: number, room = ROOM[tool]): Limb[] {
  // What belongs together is seen before it is broken up into wedges, not after.
  const first = tool === 'reed-clay' ? tidy(ls.map((l) => straight(l, style, 0.05))) : regular(ls, tool, style, strict);
  if (tool !== 'reed-clay' && effort(first, tool) <= room) return first;
  const out = regular(reduce(first, tool, style, room), tool, style, strict);
  // Two strokes along each other are one line there and back, of which no wedge would be left. It is one stroke.
  return out.length > 0 || ls.length === 0 ? out : regular([across(ls)], tool, style, strict);
}

/** The line between the two corners that lie farthest apart. */
function across(ls: readonly Limb[]): Limb {
  const at = ls.flatMap((l) => Array.from({ length: l.n.length / 2 }, (_, i) => [l.n[2 * i]!, l.n[2 * i + 1]!] as const));
  let best = [at[0]!, at[0]!], far = -1;
  for (const a of at) for (const b of at) { const d = (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]); if (d > far) [best, far] = [[a, b], d]; }
  return line(...best[0]!, ...best[1]!);
}

/**
 * What a drawing becomes when it is made with a tool. `strict` says how orderly the scribes are, from the first who tried (0)
 * to an old school (1). Expects an upright drawing: the slant of the style is put in here.
 */
export function asMadeWith(glyph: Glyph, tool: Tool, style: Style = plainStyle(tool), strict = 0.4, room = ROOM[tool]): Glyph {
  return dress(shaped(readFor(glyph, tool, style), tool, style, strict, room), tool, style, strict);
}

/** So much more than into a sign goes into a picture that has to show its thing. */
export const SLOWLY = 1.8;

/** A thing as a clerk draws it beside a figure, with what he has in his hand. */
export const pictureWith = (glyph: Glyph, tool: Tool, style?: Style, strict?: number): Glyph => asMadeWith(glyph, tool, style, strict, SLOWLY * ROOM[tool]);
