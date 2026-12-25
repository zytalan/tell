/** Which square one looks at first on a mound. */
import type { MoundView, SquareNo, View } from '../../../game/types.ts';

/** Where a team digs, else where somebody dug last, else the summit. */
export function firstSquare(v: View, m: MoundView): SquareNo {
  const team = v.teams.find((t) => t.mound === m.id && t.square !== undefined && t.square >= 0 && t.state !== 'waiting');
  if (team) return team.square!;
  const last = m.pits.at(-1);
  if (last) return last.square;
  // The summit is looked for in the middle of the plan: at its edge a river terrace may stand higher than the whole town.
  const [cx, cy] = [(m.w - 1) / 2, (m.h - 1) / 2];
  let best = Math.floor(cy) * m.w + Math.floor(cx);
  m.relief.forEach((z, q) => {
    if (Math.abs((q % m.w) - cx) <= m.w / 4 && Math.abs(Math.floor(q / m.w) - cy) <= m.h / 4 && z > m.relief[best]! + 1e-6) best = q;
  });
  return best;
}
