/** The plan of a mound, small: its outline, the squares that were dug, and the one in which it lay. */
import { useMemo } from 'preact/hooks';
import type { MoundView } from '../../../game/types.ts';
import { planOf } from './truth.ts';

const SIZE = 84;

export function Where({ m, lies }: { m: MoundView; lies: number }) {
  const { box, rows } = useMemo(() => planOf(m), [m.id]);
  const [x0, y0, w, h] = box;
  const one = SIZE / Math.max(w, h, 1);
  const at = (square: number): [number, number] => [(square % m.w) - x0, Math.floor(square / m.w) - y0];
  const [lx, ly] = at(lies);
  // A square of twenty metres is a point at this size: what was dug is drawn no smaller than one can see.
  const least = Math.max(1, 2.2 / one);
  return (
    <svg class="where-it-lay" width={Math.max(w * one, 20)} height={Math.max(h * one, 20)} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path class="whole" d={rows.map(([x, y, n]) => `M${x - x0} ${y - y0}h${n}v1h${-n}z`).join('')} />
      <path
        class="dug"
        d={m.pits
          .map((p) => at(p.square))
          .map(([x, y]) => `M${x + 0.5 - least / 2} ${y + 0.5 - least / 2}h${least}v${least}h${-least}z`)
          .join('')}
      />
      <circle class="it" cx={lx + 0.5} cy={ly + 0.5} r={Math.max(1.2, 4.2 / one)} />
    </svg>
  );
}
