/** What the section along one line of a mound shows, taken from the view: nothing is added to it here. */
import type { PieceId } from '../../../desk/types.ts';
import type { ContextView, MoundView, SquareNo, View } from '../../../game/types.ts';
import { chance } from '../../../view/section/pen.ts';
import type { Hole, Scene, Window } from '../../../view/section/draw.ts';
import { sectionOf, SQUARE, type Dug } from '../../../view/section/geometry.ts';
import type { CutView } from '../../../worker/play/protocol.ts';
import type { Line } from '../../router.ts';
import { nth } from '../words.tsx';

/** The squares a line runs through, from the left of the drawing: a row from west to east, a column from south to north. */
export function squaresOn(m: Pick<MoundView, 'w' | 'h'>, line: Line): SquareNo[] {
  return line.along === 'row' ? Array.from({ length: m.w }, (_, x) => line.at * m.w + x) : Array.from({ length: m.h }, (_, k) => (m.h - 1 - k) * m.w + line.at);
}

export const lineLength = (m: Pick<MoundView, 'w' | 'h'>, line: Line): number => (line.along === 'row' ? m.w : m.h);
export const isOn = (m: Pick<MoundView, 'w'>, line: Line, square: SquareNo): boolean => (line.along === 'row' ? Math.floor(square / m.w) : square % m.w) === line.at;
export const lineThrough = (m: Pick<MoundView, 'w'>, square: SquareNo, along: Line['along']): Line => ({ along, at: along === 'row' ? Math.floor(square / m.w) : square % m.w });

/** Metres along the line of something that lies in a square, x metres from its western and y from its northern edge. */
const along = (line: Line, at: number, x: number, y: number): number => at * SQUARE + (line.along === 'row' ? x : SQUARE - y);

export interface Shown {
  scene: Scene;
  squares: SquareNo[];
  /** Inscribed pieces with a layer, where they were lying: place along the line and the depth in the middle of the square. */
  pieces: { id: PieceId; at: number; u: number; depth: number }[];
  contexts: ContextView[];
}

export function shownOn(v: View, cuts: readonly CutView[], m: MoundView, line: Line): Shown {
  const squares = squaresOn(m, line);
  const place = new Map(squares.map((q, i) => [q, i]));
  const contexts: ContextView[] = [];
  const dug: Dug[] = m.pits.flatMap((p) => {
    const at = place.get(p.square);
    if (at === undefined) return [];
    const mine = p.contexts.map((id) => v.contexts[id]!).sort((a, b) => a.top - b.top);
    contexts.push(...mine);
    return [{ at, whole: p.whole, sounding: Math.max(p.whole, p.sounding), ground: p.ground, beds: mine.filter((c) => c.bottom > c.top).map((c) => ({ context: c.id, layer: c.layer, top: c.top, bottom: c.bottom })) }];
  });
  const section = sectionOf(squares.map((q) => m.relief[q]!), dug);
  const holes: Hole[] = cuts.flatMap((c): Hole[] => {
    const at = c.mound === m.id ? place.get(c.square) : undefined;
    if (at === undefined) return [];
    // The plane of the section runs through the middle of the squares.
    const [across, off] = line.along === 'row' ? [c.x, c.y - SQUARE / 2] : [SQUARE - c.y, c.x - SQUARE / 2];
    const runs = c.runs && (c.runs === 'north') === (line.along === 'row') ? 'across' : c.runs && 'along';
    if (runs === 'along' || (!runs && Math.abs(off) >= c.wide / 2)) return [];
    const wide = runs ? c.wide : 2 * Math.sqrt((c.wide / 2) ** 2 - off * off);
    return wide < 0.3 ? [] : [{ at, u: at * SQUARE + across, wide, top: c.top, bottom: c.bottom, through: c.through, looks: c.looks, fill: c.fill }];
  });
  const pieces = v.pieces.flatMap((p) => {
    const at = p.mound === m.id && p.context !== undefined ? place.get(p.square) : undefined;
    return at === undefined ? [] : [{ id: p.id, at, u: along(line, at, p.x, p.y), depth: p.depth }];
  });
  return {
    scene: { section, filling: (id) => v.contexts[id]!, holes, fabric: m.built, seed: Math.floor(1e6 * chance(m.id, line.at, line.along === 'row' ? 1 : 2)) },
    squares,
    pieces,
    contexts,
  };
}

/** "Mound 6. Section along the ninth row, looking north." */
export const titleOf = (m: Pick<MoundView, 'no'>, line: Line): string => `Mound ${m.no}. Section along ${line.along === 'row' ? `${nth(line.at + 1, 'row')}, looking north` : `${nth(line.at + 1, 'column')}, looking west`}.`;

export interface Margins {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The stretch of the line on which the mound stands, in metres. */
export function extent(relief: readonly number[]): [number, number] {
  const most = Math.max(...relief);
  const high = relief.map((z) => z > most * 0.12);
  const [a, b] = [high.indexOf(true), high.lastIndexOf(true)];
  return a < 0 ? [0, relief.length * SQUARE] : [Math.max(0, a - 0.5) * SQUARE, Math.min(relief.length, b + 1.5) * SQUARE];
}

/**
 * Lengths may be drawn smaller than heights, but not more than this many times. On the upright sheet of a phone two trenches side by
 * side are three hundred pixels wide: at six times a layer of thirty centimetres would be as thin as the pen, at nine it can be told
 * from the next, and most of the sheet is used.
 */
export const STRETCH = 6;
export const UPRIGHT = 9;
/** Below this breadth a sheet is that of a phone. */
export const SLIM = 560;

/**
 * The window one begins with: the dug squares and a little of what lies beside them, in true proportion if the paper allows; for a
 * flat mound the heights are drawn larger, as is usual. Where nothing is dug, the whole profile.
 */
export function fit(s: Shown, w: number, h: number, margins: Margins, focus?: number): Window {
  const { section } = s.scene;
  const [mw, mh] = [Math.max(60, w - margins.left - margins.right), Math.max(60, h - margins.top - margins.bottom)];
  const stacks = section.stacks;
  let [a, b] = extent(section.relief);
  if (stacks.length > 0) {
    // Squares far apart do not come into one window: then it is the one that is meant, with its neighbours.
    const all = stacks.map((x) => x.dug.at);
    const near = focus === undefined ? all : [focus, ...all.filter((x) => Math.abs(x - focus) <= 4)];
    let [i, j] = [Math.min(...near), Math.max(...near)];
    if (j - i > 5) [i, j] = focus === undefined ? [i, i] : [focus, focus];
    // On a slim sheet the margins alone are the room beside the trench.
    const beside = w < SLIM ? (j - i < 2 ? 0.25 : 0.1) : j - i < 2 ? 0.7 : 0.4;
    [a, b] = [(i - beside) * SQUARE, (j + 1 + beside) * SQUARE];
  }
  let top = 0;
  for (let u = a; u <= b; u += 4) top = Math.max(top, section.surface(u));
  let low = Math.min(0, ...stacks.filter((x) => x.to > a && x.from < b).map((x) => x.z(x.from + SQUARE / 2, Math.max(x.dug.whole, x.dug.sounding))));
  if (stacks.length === 0) low = 0;
  const high = Math.max(1.5, top - low);
  let sx = mw / (b - a);
  let sy = Math.min(mh / high, stacks.length > 0 ? 96 : 1e9);
  sy = Math.min(sy, sx * (w < SLIM ? UPRIGHT : STRETCH));
  if (sx > sy) sx = sy;
  const middle = (a + b) / 2;
  return { w, h, sx, sy, u: middle - (margins.left + mw / 2) / sx, z: top + (margins.top + Math.max(0, (mh - high * sy) * 0.35)) / sy };
}
