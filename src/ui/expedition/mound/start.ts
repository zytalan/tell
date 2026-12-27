/**
 * Where the hand lies first on a mound, and what an order says before anybody has changed it. Whoever sends a team without a word of
 * their own sends it where somebody who has dug for some years would: first over the grass with a drawing board, then into the
 * squares that promise writing, by nothing but what the player can see as well.
 */
import { promises } from '../../../game/digger.ts';
import type { How, MoundView, PitView, SquareNo, Target, View } from '../../../game/types.ts';
import type { Plan } from './state.ts';

/** Nothing is left to dig there: the whole square is down on ground that nobody has touched. */
export const spent = (p: PitView | undefined): boolean => p !== undefined && p.ground && p.whole >= p.sounding - 0.01;

const busyHere = (v: View, m: MoundView) => v.teams.filter((t) => t.mound === m.id && t.state !== 'waiting');

/** So many pieces have to be expected of a square for it to be proposed: elsewhere one begins at the top. */
const WORTH = 0.3;
const known = new WeakMap<View, Map<number, ReturnType<typeof promises>>>();
function promising(v: View, m: MoundView): ReturnType<typeof promises> {
  let by = known.get(v);
  if (!by) known.set(v, (by = new Map()));
  let list = by.get(m.id);
  if (!list) by.set(m.id, (list = m.walked > 0 || m.pits.length > 0 ? promises(v, m) : []));
  return list;
}

/** The first square of a mound for a team that has none. */
export function nextSquare(v: View, m: MoundView): SquareNo {
  const taken = new Set(busyHere(v, m).flatMap((t) => [t.square, ...(t.then ?? [])]));
  const best = promising(v, m).find((s) => s.worth >= WORTH && !taken.has(s.q));
  if (best) return best.q;
  const last = m.pits.at(-1);
  const start = last?.square ?? summit(m);
  return (last && spent(last)) || taken.has(start) ? beside(m, start, taken) : start;
}

/** Where a team digs, unless one waits for the next order: `anywhere`, or on this mound. */
export function firstSquare(v: View, m: MoundView, anywhere = false): SquareNo {
  const waits = v.season === 'summer' && v.teams.some((t) => t.state === 'waiting' && (anywhere || t.mound === m.id));
  const team = waits ? undefined : busyHere(v, m).find((t) => t.square !== undefined && t.square >= 0);
  if (team) return team.square!;
  return waits || m.pits.length === 0 ? nextSquare(v, m) : m.pits.at(-1)!.square;
}

/**
 * How a team goes as long as nobody has said it. Nobody has been on the mound: they walk over it, for one sees then where to dig, and
 * what lies on the grass is picked up. While somebody walks there, a narrow hole at the top. After that whole squares.
 */
export function howOn(v: View, m: MoundView, p: Pick<Plan, 'how'>): How {
  if (p.how) return p.how;
  if (m.walked > 0 || m.pits.length > 0) return 'square';
  return busyHere(v, m).some((t) => t.how === 'walk') ? 'sounding' : 'walk';
}

/** How deep, as long as nobody has said it: a whole square in high ground a stage at a time, everything else to the ground. */
export function toOn(v: View, m: MoundView, square: SquareNo, how: How, p: Pick<Plan, 'to'>): Target {
  if (p.to) return p.to;
  const s = how === 'square' ? promising(v, m).find((x) => x.q === square) : undefined;
  return s && !s.ground ? { t: 'metres', metres: s.metres } : { t: 'ground' };
}

/** It is looked for in the middle of the plan: at its edge a river terrace may stand higher than the whole town. */
export function summit(m: MoundView): SquareNo {
  const [cx, cy] = [(m.w - 1) / 2, (m.h - 1) / 2];
  let best = Math.floor(cy) * m.w + Math.floor(cx);
  m.relief.forEach((z, q) => {
    if (Math.abs((q % m.w) - cx) <= m.w / 4 && Math.abs(Math.floor(q / m.w) - cy) <= m.h / 4 && z > m.relief[best]! + 1e-6) best = q;
  });
  return best;
}

/** How high a mound stands above the plain, at its top. */
export const peak = (m: MoundView): number => m.relief[summit(m)]!;

/** The highest square around one, as near as there is one in which nobody has dug: a trench grows, and the tents stand there already. */
function beside(m: MoundView, q: SquareNo, taken: ReadonlySet<SquareNo | undefined>): SquareNo {
  const [x, y] = [q % m.w, Math.floor(q / m.w)];
  const dug = new Set(m.pits.map((p) => p.square));
  for (let far = 1; far < Math.max(m.w, m.h); far++) {
    let best = -1;
    for (let j = Math.max(0, y - far); j <= Math.min(m.h - 1, y + far); j++)
      for (let i = Math.max(0, x - far); i <= Math.min(m.w - 1, x + far); i++) {
        const k = j * m.w + i;
        if (Math.abs(i - x) + Math.abs(j - y) !== far || dug.has(k) || taken.has(k) || m.relief[k]! < 0.5) continue;
        if (best < 0 || m.relief[k]! > m.relief[best]!) best = k;
      }
    if (best >= 0) return best;
  }
  return q;
}
