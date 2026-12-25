/**
 * The section as a drawing in ink: first the washes, then the marks of the earths, then the lines from thin to thick. Everything
 * is laid into a few long paths, one for each pen, so that a trench of eighty layers is drawn in a moment.
 */
import type { Soil } from '../../ruin/types.ts';
import { ashes, earth, floors, ground, masonry, TONE, wallsOf, type Fabric, type Patch, type Pens, type Wall } from './fills.ts';
import type { Band, Section, Stack } from './geometry.ts';
import { HOLE, SQUARE } from './geometry.ts';
import { bend, chance, draw, tick, type Sink } from './pen.ts';

/** The window through which one looks at the section. */
export interface Window {
  w: number;
  h: number;
  /** Metres along the line at the left edge, and metres above the plain at the upper edge. */
  u: number;
  z: number;
  /** Pixels to a metre. */
  sx: number;
  sy: number;
}
export const X = (v: Window, u: number): number => (u - v.u) * v.sx;
export const Y = (v: Window, z: number): number => (v.z - z) * v.sy;

/** What a layer is made of in one square. */
export interface Filling {
  soil: Soil;
  ash: 'none' | 'a little' | 'much';
  floors: number;
  shows?: string;
}

/** A hole of former times where the plane of the section meets it. */
export interface Hole {
  at: number;
  /** Metres along the line: middle and breadth in this plane. */
  u: number;
  wide: number;
  top: number;
  bottom: number;
  through: boolean;
  looks: 'pit' | 'shaft' | 'trench' | 'grave' | 'burrow';
  fill: 'rubbish' | 'clean fill' | 'rubble' | 'silt' | 'loose earth';
}

export interface Scene {
  section: Section;
  filling: (context: number) => Filling;
  holes: readonly Hole[];
  fabric: Fabric;
  /** Belongs to mound and line: walls and wavering are the same whenever this section is drawn. */
  seed: number;
}

export interface Palette {
  ink: string;
  paper: string;
}

/** A hole on the paper. */
interface Shape {
  x: number;
  rim: number;
  foot: number;
  half(t: number): number;
  hole: Hole;
}

const FILLS: Record<Hole['fill'], Soil> = { rubbish: 'rubbish', 'clean fill': 'clean fill', rubble: 'rubble', silt: 'river silt', 'loose earth': 'house earth' };

function shapeOf(h: Hole, stack: Stack, v: Window): Shape {
  const x = X(v, h.u);
  const [rim, foot] = [Y(v, stack.z(h.u, h.top)), Y(v, stack.z(h.u, h.bottom))];
  const half = (h.wide * v.sx) / 2;
  const wall = (t: number): number => {
    // One that goes on below our floor has no end yet.
    const s = h.through ? t : t * 0.7;
    if (h.looks === 'shaft') return half * (s < 0.94 ? 1 : Math.sqrt(Math.max(0, 1 - ((s - 0.94) / 0.06) ** 2)));
    if (h.looks === 'trench') return half * (1 - 0.18 * s);
    if (h.looks === 'burrow') return half * (0.55 + 0.45 * Math.sin(3 * s + h.u)) * Math.sqrt(Math.max(0, 1 - s ** 6));
    return half * Math.sqrt(Math.max(0, 1 - s ** 3.2)) * (h.looks === 'pit' && s > 0.25 && s < 0.7 ? 1.04 : 1);
  };
  return { x, rim, foot, half: wall, hole: h };
}

const within = (s: Shape, x: number, y: number, room = 0): boolean => {
  const t = (y - s.rim) / Math.max(1, s.foot - s.rim);
  return t >= 0 && t <= 1 && Math.abs(x - s.x) < s.half(t) + room;
};

/** A curve that was measured at stations, read anywhere between them. */
function reader(v: Window, u: Float64Array, z: Float64Array): (x: number) => number {
  const n = u.length;
  const [a, step] = [X(v, u[0]!), (X(v, u[n - 1]!) - X(v, u[0]!)) / (n - 1)];
  return (x) => {
    const at = Math.max(0, Math.min(n - 1.0001, (x - a) / step));
    const i = Math.floor(at);
    return Y(v, z[i]! + (z[i + 1]! - z[i]!) * (at - i));
  };
}

/** The outline of a band on the paper, bent like the lines of the drawing. */
export function bandPath(b: Band, v: Window): string {
  const pts: string[] = [];
  const put = (x: number, y: number): void => {
    const [p, q] = bend(x, y);
    pts.push(`${p.toFixed(1)} ${q.toFixed(1)}`);
  };
  for (let i = 0; i < b.u.length; i++) put(X(v, b.u[i]!), Y(v, b.upper[i]!));
  for (let i = b.u.length - 1; i >= 0; i--) put(X(v, b.u[i]!), Y(v, b.lower[i]!));
  return `M${pts.join('L')}Z`;
}

type Layered = Record<'dots' | 'fine' | 'pen' | 'firm' | 'heavy' | 'black' | 'dashed', Path2D>;
const layered = (): Layered => ({ dots: new Path2D(), fine: new Path2D(), pen: new Path2D(), firm: new Path2D(), heavy: new Path2D(), black: new Path2D(), dashed: new Path2D() });

/** Everything that lies inside the trenches. */
export function paint(ctx: CanvasRenderingContext2D, scene: Scene, v: Window, colours: Palette): void {
  const { section } = scene;
  const pens = layered();
  const washes: { path: Path2D; tone: number }[] = [];
  const cut = new Path2D();
  const stacks = new Map(section.stacks.map((s) => [s.dug.at, s]));
  const visible = (b: Band): boolean => X(v, b.u.at(-1)!) > -4 && X(v, b.u[0]!) < v.w + 4 && Y(v, Math.max(b.upper[0]!, b.upper.at(-1)!, b.upper[HALFWAY]!)) < v.h + 4 && Y(v, Math.min(b.lower[0]!, b.lower.at(-1)!, b.lower[HALFWAY]!)) > -4;

  for (const t of section.trenches) draw(cut, t.outline.map(([u, z]): [number, number] => [X(v, u), Y(v, z)]), 1, true);

  const shapes = new Map<number, Shape[]>();
  for (const h of scene.holes) {
    const s = stacks.get(h.at);
    if (s) shapes.set(h.at, [...(shapes.get(h.at) ?? []), shapeOf(h, s, v)]);
  }

  for (const b of section.bands) {
    if (!visible(b)) continue;
    const f = scene.filling(b.context);
    const holes = shapes.get(b.at) ?? [];
    const [top, bottom] = [reader(v, b.u, b.upper), reader(v, b.u, b.lower)];
    const [x0, x1] = [X(v, b.u[0]!), X(v, b.u.at(-1)!)];
    let walls: Wall[] = [];
    const patch: Patch = {
      x0, x1, top, bottom, sx: v.sx, sy: v.sy, origin: X(v, b.at * SQUARE), seed: Math.imul(b.layer + 1, 7919) ^ (b.context << 3), place: scene.seed * 131 + b.at,
      free: (x, y) => !holes.some((s) => within(s, x, y, 1.2)) && !walls.some((w) => x > w.a - 0.6 && x < w.b + 0.6 && y > bottom(x) - (bottom(x) - top(x)) * w.high - 0.6),
    };
    walls = wallsOf(patch, f.shows, f.soil);
    const path = new Path2D();
    for (let i = 0; i < b.u.length; i++) path.lineTo(...bend(X(v, b.u[i]!), Y(v, b.upper[i]!)));
    for (let i = b.u.length - 1; i >= 0; i--) path.lineTo(...bend(X(v, b.u[i]!), Y(v, b.lower[i]!)));
    washes.push({ path, tone: TONE[f.soil] * (0.75 + 0.5 * chance(b.layer, 3)) });

    // Between the walls lie the rooms: floors and ash end at them.
    const rooms: [number, number][] = [];
    let from = x0;
    for (const w of [...walls].sort((p, q) => p.a - q.a)) {
      if (w.a > from) rooms.push([from, w.a]);
      from = Math.max(from, w.b);
    }
    if (from < x1) rooms.push([from, x1]);

    const wavering: Pens = { dots: bent(pens.dots), fine: bent(pens.fine), pen: bent(pens.pen), firm: bent(pens.firm), black: bent(pens.black) };
    earth(patch, f.soil, wavering);
    floors(patch, f.floors, wavering, rooms);
    if (f.ash !== 'none') ashes(patch, f.ash, wavering.black, rooms);
    // The stump of a wall belongs to its layer, but a pit may have taken it.
    for (const w of walls) if (!holes.some((s) => within(s, (w.a + w.b) / 2, (top((w.a + w.b) / 2) + bottom((w.a + w.b) / 2)) / 2))) masonry(patch, w, scene.fabric, wavering);

    // The lower edge of a layer, where it is one and no pit has gone through it.
    if (!b.open) {
      const strong = f.soil === 'burnt debris' || f.ash === 'much' || f.soil === 'virgin soil' || f.soil === 'topsoil';
      const pts: [number, number][] = [];
      const flush = (): void => {
        if (pts.length > 1) draw(strong ? pens.firm : pens.pen, pts);
        pts.length = 0;
      };
      for (let x = x0; ; x = Math.min(x1, x + 6)) {
        const y = bottom(x);
        if (holes.some((s) => within(s, x, y))) flush();
        else pts.push([x, y]);
        if (x >= x1) break;
      }
      flush();
    }
  }

  // Pits, cut through everything that was there before them.
  const pits: { path: Path2D; tone: number }[] = [];
  for (const list of shapes.values())
    for (const s of list) {
      const n = 14;
      const [l, r]: [number, number][][] = [[], []];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const y = s.rim + (s.foot - s.rim) * t;
        l!.push([s.x - s.half(t), y]);
        r!.push([s.x + s.half(t), y]);
      }
      const round = [...l!, ...r!.reverse()];
      const path = new Path2D();
      draw(path, round, 1, true);
      pits.push({ path, tone: TONE[FILLS[s.hole.fill]] });
      draw(pens.firm, s.hole.through ? round : [...l!].reverse());
      if (!s.hole.through) draw(pens.firm, r!);
      const half = s.half(0.3);
      if (half < 3 || s.foot - s.rim < 6) continue;
      // The filling is a patch of its own, as wide as the hole at every height.
      const inside: Patch = {
        x0: s.x - half * 1.05, x1: s.x + half * 1.05, top: () => s.rim + 1, bottom: () => s.foot - 1, sx: v.sx, sy: v.sy, origin: s.x, seed: Math.round(s.hole.u * 977) ^ 0x5a5a, place: 0,
        free: (x, y) => within(s, x, y, -2),
      };
      earth(inside, FILLS[s.hole.fill], { dots: bent(pens.dots), fine: bent(pens.fine), pen: bent(pens.pen), firm: bent(pens.firm), black: bent(pens.black) });
    }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.clip(cut, 'evenodd');
  ctx.fillStyle = colours.ink;
  for (const { path, tone } of washes) {
    if (tone <= 0) continue;
    ctx.globalAlpha = tone;
    ctx.fill(path);
  }
  for (const { path, tone } of pits) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = colours.paper;
    ctx.fill(path);
    ctx.fillStyle = colours.ink;
    ctx.globalAlpha = tone;
    ctx.fill(path);
  }
  strokes(ctx, pens, colours);
  ctx.restore();
}

const HALFWAY = 10;

function strokes(ctx: CanvasRenderingContext2D, p: Layered, colours: Palette): void {
  ctx.strokeStyle = ctx.fillStyle = colours.ink;
  const stroke = (path: Path2D, width: number, alpha: number, cap: CanvasLineCap = 'round'): void => {
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.lineCap = cap;
    ctx.stroke(path);
  };
  stroke(p.dots, 1.05, 0.72);
  stroke(p.fine, 0.55, 0.78, 'butt');
  stroke(p.pen, 0.75, 0.9);
  ctx.globalAlpha = 0.93;
  ctx.fill(p.black);
  stroke(p.firm, 1.1, 1);
  stroke(p.heavy, 1.8, 1);
  ctx.setLineDash([5, 4]);
  stroke(p.dashed, 0.8, 0.75, 'butt');
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

/** Marks go with the bend of the sheet, like the lines. */
function bent(to: Path2D): Sink {
  return {
    moveTo: (x, y) => to.moveTo(...bend(x, y)),
    lineTo: (x, y) => to.lineTo(...bend(x, y)),
    closePath: () => to.closePath(),
  };
}

/** What lies outside the trenches or closes them: the surface, the walls of the digging, its floors, the level of the plain. */
export function frame(ctx: CanvasRenderingContext2D, scene: Scene, v: Window, colours: Palette): void {
  const { section } = scene;
  const p = layered();
  const [from, to] = [Math.max(0, v.u), Math.min(section.n * SQUARE, v.u + v.w / v.sx)];
  if (to <= from) return;
  const turf: [number, number][] = [];
  const step = Math.max(0.5, 6 / v.sx);
  for (let u = from; u < to; u += step) turf.push([X(v, u), Y(v, section.surface(u))]);
  turf.push([X(v, to), Y(v, section.surface(to))]);
  draw(p.heavy, turf);
  // The level of the plain, where it lies under the mound and has not been dug.
  const base = Y(v, 0);
  if (base < v.h) {
    const dug = section.stacks.filter((s) => Math.max(s.dug.whole, s.dug.sounding) > 0).map((s) => trenchAt(s, 0)).filter((x): x is [number, number] => x !== undefined);
    let u = from;
    for (const [a, b] of [...dug, [to, to] as [number, number]]) {
      if (a > u) draw(p.dashed, [[X(v, u), base], [X(v, a), base]]);
      u = Math.max(u, b);
    }
  }
  for (const t of section.trenches) {
    for (const w of t.walls) draw(p.firm, [[X(v, w.u), Y(v, w.from)], [X(v, w.u), Y(v, w.to)]]);
    for (const f of t.floors) {
      const pts = Array.from(f.u, (u, i): [number, number] => [X(v, u), Y(v, f.z[i]!)]);
      draw(p.heavy, pts);
      if (!f.ground) {
        // It goes on below: nobody has seen how.
        for (const [x, y] of [pts[0]!, pts.at(-1)!]) draw(p.dashed, [[x, y + 3], [x, Math.max(y + 16, Math.min(base, y + 60))]]);
      }
    }
  }
  for (const j of section.joints) draw(p.fine, [[X(v, j.u), Y(v, j.from)], [X(v, j.u), Y(v, j.to)]]);
  strokes(ctx, p, colours);
}

/** From where to where a trench is open at a height, if it goes down that far. */
function trenchAt(s: Stack, z: number): [number, number] | undefined {
  const c = s.from + SQUARE / 2;
  const top = s.z(c, 0);
  if (top - s.dug.whole <= z) return [s.from, s.to];
  if (top - s.dug.sounding <= z) return [c - HOLE / 2, c + HOLE / 2];
  return undefined;
}

