/**
 * Where a school was in its town. That there was one, for how long, and when a new floor was laid, the history knows and the
 * texts plan by it (`schoolsOf`); here it gets a square, benches along the walls and a box beside the door. What its pupils
 * wrote is followed in `fate.ts`, and because both ask this file for the square, sherds and benches lie together.
 */
import type { Rng } from '../kernel/index.ts';
import type { SchoolHouse } from '../text/schoolhouse.ts';
import type { Mound } from './mound.ts';
import type { QuarterKind, Square } from './types.ts';

/** A school on one level of the town. Over a long time the same house may have stood on two. */
export interface Schoolroom {
  house: SchoolHouse;
  stratum: number;
  square: Square;
  /** Floors of that level on which somebody was taught, the lowest first: the years in which the next one was laid over them. */
  floors: number[];
}

/** The level people lived on in a year. `before` asks for the one that ended in that year. */
export function atYear(m: Mound, year: number, before = false): number {
  const { strata } = m.site;
  let best = -1;
  strata.forEach((s, k) => {
    if (s.kind === 'occupation' && (before ? s.from < year : s.from <= year)) if (best < 0 || s.from > strata[best]!.from) best = k;
  });
  return best >= 0 ? best : strata.findLastIndex((s) => s.kind === 'occupation');
}

/** The level on which a class sat that left its things in a year. Whatever struck the town in that year struck the floor it knew. */
export const levelOf = (m: Mound, year: number): number => atYear(m, year, m.site.strata.some((x) => x.from === year && (x.kind === 'destruction' || x.kind === 'flood' || x.kind === 'ashfall')));

/** Beside the temple, whose clerks teach, or in the house of a man who lives by it. */
export function schoolSquare(m: Mound, key: string, s: number): Square | undefined {
  const r = m.rngOf('room', key);
  const holy: QuarterKind[] = ['temple', 'archive'];
  const order: QuarterKind[][] = r.fork('whose').chance(0.6) ? [holy, ['houses']] : [['houses'], holy];
  for (const kinds of order) {
    const list = m.squaresOf(s, ...kinds);
    if (list.length > 0) return list[r.int(list.length)];
  }
  return undefined;
}

export function schoolrooms(m: Mound, houses: readonly SchoolHouse[]): Schoolroom[] {
  const out: Schoolroom[] = [];
  for (const house of houses)
    for (const year of house.floors) {
      const stratum = levelOf(m, year);
      const had = out.find((x) => x.house === house && x.stratum === stratum);
      if (had) had.floors.push(year);
      else {
        const square = stratum < 0 ? undefined : schoolSquare(m, house.key, stratum);
        if (square !== undefined) out.push({ house, stratum, square, floors: [year] });
      }
    }
  return out;
}

/** The room in its square, in metres from the north-west corner: half as large as a farmhouse, with the box in one of its corners. */
interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  box: readonly [number, number];
}

function room(m: Mound, key: string): Room {
  const r = m.rngOf('walls', key);
  const [w, h] = [r.range(4.5, 7), r.range(3.5, 5)];
  const [x, y] = [r.range(1.5, 18.5 - w), r.range(1.5, 18.5 - h)];
  return { x, y, w, h, box: [x + (r.chance(0.5) ? 0.4 : w - 0.4), y + (r.chance(0.5) ? 0.4 : h - 0.4)] };
}

/** Where in the square a piece came to rest: in the box, packed into a bench along one of the walls, or anywhere on the floor. */
export function restsIn(m: Mound, key: string, where: 'box' | 'bench' | 'floor', r: Rng): { x: number; y: number } {
  const { x, y, w, h, box } = room(m, key);
  if (where === 'box') return { x: box[0] + r.range(-0.3, 0.3), y: box[1] + r.range(-0.3, 0.3) };
  if (where === 'floor') return { x: x + r.float() * w, y: y + r.float() * h };
  const [deep, far] = [r.range(0.05, 0.35), r.chance(0.5)];
  return r.float() * (w + h) < w ? { x: x + r.float() * w, y: far ? y + h - deep : y + deep } : { x: far ? x + w - deep : x + deep, y: y + r.float() * h };
}
